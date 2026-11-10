// Local server: serves the static site and proxies LLM + TTS calls so API keys never reach the browser.
// Zero dependencies (Node 20.12+ for fetch and process.loadEnvFile). Keys come from .env, see .env.example.
const Decider = require('./src/decider.js');
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
try { process.loadEnvFile(path.join(__dirname, '.env')) } catch (e) { /* .env is optional */ }
const env = process.env, ROOT = __dirname, PORT = +env.PORT || 5173, HOST = env.HOST || '127.0.0.1';
const TIERS = ['quick', 'default', 'complex'];

/* ---------- LLM providers. kind picks the wire format; every OpenAI-compatible API shares one path. ---------- */
const LLM = {
  anthropic:  {label: 'Claude (Anthropic)', key: 'ANTHROPIC_API_KEY', kind: 'anthropic', models: ['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5']},
  openai:     {label: 'OpenAI', key: 'OPENAI_API_KEY', kind: 'openai', base: env.OPENAI_BASE_URL || 'https://api.openai.com/v1', models: ['gpt-5-mini', 'gpt-5', 'gpt-5']},
  gemini:     {label: 'Gemini', key: 'GEMINI_API_KEY', kind: 'gemini', models: ['gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.5-pro']},
  groq:       {label: 'Groq', key: 'GROQ_API_KEY', kind: 'openai', base: 'https://api.groq.com/openai/v1', models: ['llama-3.1-8b-instant', 'openai/gpt-oss-120b', 'openai/gpt-oss-120b']},
  openrouter: {label: 'OpenRouter', key: 'OPENROUTER_API_KEY', kind: 'openai', base: 'https://openrouter.ai/api/v1', models: ['openrouter/auto', 'openrouter/auto', 'openrouter/auto']},
  ollama:     {label: 'Ollama (local)', key: null, kind: 'openai', base: env.OLLAMA_URL || 'http://localhost:11434/v1', models: []},
};
// <ID>_MODEL in .env overrides every tier (and is what enables Ollama).
const modelFor = (id, p, tier) => env[id.toUpperCase() + '_MODEL'] || p.models[Math.max(0, TIERS.indexOf(tier))] || p.models[1];
// <KEY>_2 is a spare key for the same provider: used when the first one answers 429 (quota), so a free tier's per-key limit does not stop a lesson
const keysFor = p => p.key ? [env[p.key], env[p.key + '_2']].filter(Boolean) : [undefined], keyIx = {};
const llmOn = (id, p) => p.key ? !!env[p.key] : !!env[id.toUpperCase() + '_MODEL'];

function llmRequest(p, model, prompt, tier, k = env[p.key]) {
  const user = [{role: 'user', content: prompt}];
  if (p.kind === 'anthropic') {
    const body = {model, max_tokens: 16000, stream: true, messages: user,
      output_config: {effort: tier === 'complex' ? 'medium' : 'low'}};   // ponytail: low effort keeps time-to-first-scene short
    const headers = {'x-api-key': k, 'anthropic-version': '2023-06-01'};
    if (!/haiku/.test(model)) { body.fallbacks = 'default'; headers['anthropic-beta'] = 'server-side-fallback-2026-07-01' }  // reroute on safety refusals
    return {url: 'https://api.anthropic.com/v1/messages', headers, body,
      pick: e => e.type === 'content_block_delta' && e.delta && e.delta.type === 'text_delta' ? e.delta.text : ''};
  }
  if (p.kind === 'gemini') return {
    url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
    headers: {'x-goog-api-key': k}, body: {contents: [{role: 'user', parts: [{text: prompt}]}], generationConfig: {thinkingConfig: {thinkingLevel: 'low'}}},
    pick: e => ((e.candidates && e.candidates[0] && e.candidates[0].content && e.candidates[0].content.parts) || []).filter(x => !x.thought).map(x => x.text || '').join('')};
  return {url: p.base + '/chat/completions', headers: p.key ? {authorization: 'Bearer ' + k} : {},
    body: {model, stream: true, messages: user, ...(tier === 'quick' && /openrouter/.test(p.base) ? {reasoning: {enabled: false}} : {})},
    pick: e => (e.choices && e.choices[0] && e.choices[0].delta && e.choices[0].delta.content) || ''};
}

async function* sse(stream) {
  const dec = new TextDecoder(); let buf = '';
  for await (const chunk of stream) {
    buf += dec.decode(chunk, {stream: true}); let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith('data:')) continue;
      const d = line.slice(5).trim(); if (!d || d === '[DONE]') continue;
      try { yield JSON.parse(d) } catch (e) {}
    }
  }
  const last = buf.trim();   // final event may arrive without a trailing newline
  if (last.startsWith('data:')) { try { yield JSON.parse(last.slice(5).trim()) } catch (e) {} }
}

async function llm(req, res) {
  const {provider, tier, prompt} = await readJson(req), p = LLM[provider];
  if (!p || !llmOn(provider, p)) return fail(res, 400, 'not_granted', 'LLM provider not configured: ' + provider);
  if (typeof prompt !== 'string' || !prompt || prompt.length > 40000) return fail(res, 400, 'bad_request', 'Bad prompt');
  const ctl = new AbortController(), tried = [provider]; let cur = provider, pv = p;
  res.on('close', () => ctl.abort());   // browser pressed Stop: stop paying for tokens
  // Providers sometimes drop a stream mid-lesson ("high demand"). Only whole lines go to the browser, and on a failure we
  // ask the model to continue after the lines already delivered. ponytail: 4 tries, fixed backoff.
  let sent = '', buf = '', started = false, swaps = 0;
  for (let attempt = 0; attempt < 4; attempt++) {
    const q = sent ? prompt + '\n\nYou were interrupted. Scene lines already delivered:\n' + sent.slice(-6000) + '\nContinue with ONLY the next scene lines, same format. No title line. Do not repeat anything.' : prompt;
    const ks = keysFor(pv), r = llmRequest(pv, modelFor(cur, pv, tier), q, tier, ks[(keyIx[cur] || 0) % ks.length]);
    try {
      const up = await upstream(r.url, r.headers, r.body, ctl.signal);
      if (!started) { res.writeHead(200, {'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store'}); started = true }
      for await (const ev of sse(up.body)) {
        if (ev.error) throw ev.error;
        const t = r.pick(ev); if (!t) continue;
        buf += t; let i;
        while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i + 1); buf = buf.slice(i + 1); sent += line; res.write(line) }
      }
      break;
    } catch (e) {
      if (ctl.signal.aborted) return;
      buf = '';   // drop the half-written line
      const code = e.status || e.code;
      if (code === 429 && keysFor(pv).length > 1 && swaps++ < keysFor(pv).length) { keyIx[cur] = ((keyIx[cur] || 0) + 1) % keysFor(pv).length; continue }   // the other key, no waiting
      // a student is waiting (quick = mid-lesson question): do not sit out a quota, ask the next configured provider now
      const other = code === 429 && tier === 'quick' && Object.keys(LLM).find(id => !tried.includes(id) && llmOn(id, LLM[id]));
      if (other) { tried.push(other); cur = other; pv = LLM[other]; continue }
      if (attempt === 3 || (code >= 400 && code < 500 && code !== 429)) {
        if (!started) throw e;
        return res.destroy();   // the client must distinguish a partial lesson from a completed one
      }
      // 429 = per-minute quota (common on free OpenRouter models): wait 4s/8s/16s, not 1s, or every retry is wasted
      await new Promise(ok => setTimeout(ok, code === 429 ? 4000 * 2 ** attempt : 800 * (attempt + 1)));
    }
  }
  if (buf.trim()) res.write(buf);
  res.end();
}

/* ---------- decision layer: Jev backend of src/decider.js. One request, up to 8 typed questions (choice, score, yes/no). ---------- */
const str = (v, n) => typeof v === 'string' && v.length > 0 && v.length <= n;
function validQuestion(q) {
  if (!q || typeof q !== 'object' || !['choice', 'score', 'yesno'].includes(q.type)) return false;
  if (q.instructions !== undefined && !(typeof q.instructions === 'string' && q.instructions.length <= 400)) return false;
  if (q.type === 'choice') return Array.isArray(q.options) && q.options.length >= 1 && q.options.length <= 255 && q.options.every(o => str(o, 60))
    && (q.criteria === undefined || (q.criteria && typeof q.criteria === 'object' && Object.entries(q.criteria).every(([k, d]) => q.options.includes(k) && str(d, 300))));
  if (q.type === 'score') return Array.isArray(q.levels) && q.levels.length >= 2 && q.levels.length <= 10 && q.levels.every(l => str(l, 200));
  return true;
}
async function decideApi(req, res) {
  if (!env.TYPESAFE_API_KEY) return fail(res, 400, 'not_granted', 'Jev is not configured');
  const {state, questions} = await readJson(req);
  if (!str(state, 12000) || !Array.isArray(questions) || questions.length < 1 || questions.length > 8 || !questions.every(validQuestion)) return fail(res, 400, 'bad_request', 'Bad decide request');
  const up = await upstream('https://api.typesafe.ai/v1/systemone', {authorization: 'Bearer ' + env.TYPESAFE_API_KEY},
    {state, model: 'jev-latest', questions: Decider.toJev(questions)}, AbortSignal.timeout(4000));
  json(res, 200, {answers: Decider.fromJev((await up.json()).answers, questions)});
}
// dev only: every decision is appended to data/decisions.jsonl so thresholds can be calibrated later (npm run calibrate)
async function decisionLog(req, res) {
  if (env.NODE_ENV === 'production') return fail(res, 404, 'not_found', 'Not found');
  const e = await readJson(req), line = JSON.stringify(e);
  if (!e || typeof e !== 'object' || line.length > 4000) return fail(res, 400, 'bad_request', 'Bad log entry');
  fs.mkdirSync(path.join(ROOT, 'data'), {recursive: true});
  fs.appendFile(path.join(ROOT, 'data', 'decisions.jsonl'), line + '\n', () => {});
  json(res, 200, {ok: true});
}

/* ---------- question router: TypeSafe Jev picks what a mid-lesson question needs, so "go back" and "say that again" skip the LLM. ---------- */
// A wrong replay is worse than a short wait, so anything unsure becomes new_answer. Thresholds are calibrated by scripts/route-check.js.
const ROUTE_MIN_ACTION = 0.7, ROUTE_MIN_SCENE = 0.6;
function decide(answers, at) {
  const a = answers.action, s = answers.scene, p = a && a.probabilities[a.choice];
  const raw = {raw: a && a.choice, p, ps: s && s.probabilities[s.choice]};
  if (!a || p < ROUTE_MIN_ACTION) return {action: 'new_answer', ...raw};
  if (a.choice !== 'go_back') return {action: a.choice, ...raw};
  if (!s || raw.ps < ROUTE_MIN_SCENE) return {action: 'new_answer', ...raw};
  const scene = +s.choice.slice(6) - 1;
  return scene >= at ? {action: 'repeat', ...raw} : {action: 'go_back', scene, ...raw};
}
async function route(req, res) {
  if (!env.TYPESAFE_API_KEY) return fail(res, 400, 'not_granted', 'Router not configured');
  const {question, scenes, current} = await readJson(req);
  if (typeof question !== 'string' || !question.trim() || question.length > 500 || !Array.isArray(scenes) || !scenes.length || scenes.length > 100 || !scenes.every(x => typeof x === 'string')) return fail(res, 400, 'bad_request', 'Bad route request');
  const at = Math.min(Math.max(0, current | 0), scenes.length - 1);
  const told = scenes.slice(0, at + 1).map((x, i) => 'Scene ' + (i + 1) + ': ' + x.slice(0, 300));
  const criteria = {
    new_answer: 'The student needs something not already said: why or how something works, an example, a simpler explanation, a comparison, a different topic, or anything unclear.',
    repeat: 'The student did not catch the most recent scene and wants it said again, with no new question.',
    slower: 'The student says the teacher is going too fast.',
    continue: 'The student has no question and wants the lesson to carry on.'};
  if (at > 0) criteria.go_back = 'The student wants to see again, or be reminded of, something an earlier scene already explained, and replaying that scene would fully answer them.';
  const questions = {action: {type: 'choice', instructions: 'What should the teacher do about what the student just said?', criteria}};
  if (at > 0) questions.scene = {type: 'choice', instructions: 'Which scene is the student referring to?', criteria: Object.fromEntries(told.map((x, i) => ['scene_' + (i + 1), x]))};
  const up = await upstream('https://api.typesafe.ai/v1/systemone', {authorization: 'Bearer ' + env.TYPESAFE_API_KEY},
    {state: 'Lesson so far:\n' + told.join('\n') + '\n\nThe student just said: ' + question, model: 'jev-latest', questions}, AbortSignal.timeout(1500));
  json(res, 200, decide((await up.json()).answers || {}, at));
}

/* ---------- TTS providers. Each returns {mime, audio (base64), times? (start second per character)}. ---------- */
const v = names => names.map(n => [n, n]);
let elVoices = null, elAt = 0;
const blocked = new Set();   // ElevenLabs voice ids this plan may not use
async function loadEleven() {   // GET /v2/voices, up to 100, cached 10 minutes; any failure keeps the built-in list and retries in ~30 s
  if (!env.ELEVENLABS_API_KEY || (elVoices && Date.now() - elAt < 6e5)) return;
  elAt = Date.now() - 5.7e5;
  try {
    const r = await fetch('https://api.elevenlabs.io/v2/voices?page_size=100', {headers: {'xi-api-key': env.ELEVENLABS_API_KEY}, signal: AbortSignal.timeout(4000)});
    if (r.status === 401 || r.status === 403) { elAt = Date.now(); console.warn('[elevenlabs] this key may not list voices (needs voices_read); using the built-in list'); return }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const vs = ((await r.json()).voices || []).filter(x => x.voice_id && x.name).map(x => [x.voice_id, x.name + (x.category && x.category !== 'premade' ? ' (' + x.category + ')' : '')]);
    if (vs.length) { elVoices = vs; elAt = Date.now() }
  } catch (e) { console.warn('[elevenlabs] voice list failed, using built-in voices:', e.message) }
}
const TTS = {
  openai: {label: 'OpenAI voice', key: 'OPENAI_API_KEY', voices: v(['alloy', 'ash', 'coral', 'echo', 'fable', 'nova', 'onyx', 'sage', 'shimmer']),
    async speak(text, voice, k) {
      const r = await upstream((env.OPENAI_BASE_URL || 'https://api.openai.com/v1') + '/audio/speech', {authorization: 'Bearer ' + k},
        {model: env.OPENAI_TTS_MODEL || 'gpt-4o-mini-tts', voice, input: text, response_format: 'mp3',
         instructions: 'Warm, clear, enthusiastic teacher explaining to a curious student.'});
      return {mime: 'audio/mpeg', audio: Buffer.from(await r.arrayBuffer()).toString('base64')};
    }},
  elevenlabs: {label: 'ElevenLabs', key: 'ELEVENLABS_API_KEY',
    // the account's own voices when the list call works (see loadEleven), else a few premade ones
    // the owner's own voices, picked by lesson language ("Auto" in the voice list); ids are not secrets
    langVoices: {en: env.ELEVENLABS_VOICE_EN || '8z5UhJ1uv7X8TN5yg8oI', hi: env.ELEVENLABS_VOICE_HI || 'MF4J4IDTRo0AxOO4dpFR'},
    get voices() { const own = [[this.langVoices.en, 'English voice'], [this.langVoices.hi, 'Hindi voice']];
      return own.concat((elVoices || [['EXAVITQu4vr4xnSDxMaL', 'Sarah'], ['JBFqnCBsd6RMkjVDRZzb', 'George'], ['pNInz6obpgDQGcFmaJgB', 'Adam'], ['ErXwobaYiN019PkySvjV', 'Antoni']]).filter(x => !own.some(o => o[0] === x[0]))
      .concat(env.ELEVENLABS_VOICE_ID && !(elVoices || []).some(x => x[0] === env.ELEVENLABS_VOICE_ID) ? [[env.ELEVENLABS_VOICE_ID, 'Custom voice']] : [])) },
    async speak(text, voice, k) {   // with-timestamps gives per-character timing, so captions and drawings sync exactly
      const r = await upstream(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}/with-timestamps?output_format=mp3_44100_128`,
        {'xi-api-key': k}, {text, model_id: env.ELEVENLABS_MODEL || 'eleven_flash_v2_5'});
      const j = await r.json();
      return {mime: 'audio/mpeg', audio: j.audio_base64, times: j.alignment && j.alignment.character_start_times_seconds};
    }},
  gemini: {label: 'Gemini voice', key: 'GEMINI_API_KEY', voices: v(['Kore', 'Puck', 'Charon', 'Aoede', 'Fenrir', 'Leda', 'Orus', 'Zephyr']),
    async speak(text, voice, k) {
      const r = await upstream(`https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_TTS_MODEL || 'gemini-2.5-flash-preview-tts'}:generateContent`,
        {'x-goog-api-key': k}, {contents: [{parts: [{text: 'Say warmly, like a friendly teacher: ' + text}]}],
          generationConfig: {responseModalities: ['AUDIO'], speechConfig: {voiceConfig: {prebuiltVoiceConfig: {voiceName: voice}}}}});
      const j = await r.json(), parts = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [];
      const d = (parts.find(x => x.inlineData) || {}).inlineData;
      if (!d) throw {status: 502, text: 'Gemini returned no audio'};
      const rate = +((/rate=(\d+)/.exec(d.mimeType || '') || [])[1]) || 24000;
      return {mime: 'audio/wav', audio: wav(Buffer.from(d.data, 'base64'), rate).toString('base64')};
    }},
};

// Gemini returns raw 16-bit mono PCM; browsers need a WAV header to play it.
function wav(pcm, rate) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

async function tts(req, res) {
  const {provider, voice, text} = await readJson(req), p = TTS[provider];
  if (!p || !env[p.key]) return fail(res, 400, 'not_granted', 'Voice provider not configured: ' + provider);
  if (typeof text !== 'string' || !text.trim() || text.length > 1000) return fail(res, 400, 'bad_request', 'Bad text');
  const vo = p.voices.some(x => x[0] === voice) ? voice : p.voices[0][0];
  // ElevenLabs free plans cannot use library voices through the API (402 paid_plan_required). Remember that voice and fall back to the next one that works.
  const tried = [];
  for (let id = vo; ; ) {
    if (provider === 'elevenlabs' && blocked.has(id)) { const alt = p.voices.map(x => x[0]).find(x => !blocked.has(x)); if (!alt) break; id = alt }
    try {
      const out = await p.speak(text, id, env[p.key]);
      if (id !== vo) out.fellBackFrom = vo;
      return json(res, 200, out);
    } catch (e) {
      if (provider === 'elevenlabs' && e && e.status === 402 && /paid_plan_required/.test(e.text || '') && tried.length < 6) {
        blocked.add(id); tried.push(id); console.warn('[elevenlabs] voice ' + id + ' needs a paid plan, trying another');
        const alt = p.voices.map(x => x[0]).find(x => !blocked.has(x)); if (!alt) throw e; id = alt; continue;
      }
      throw e;
    }
  }
  throw {status: 402, text: 'No ElevenLabs voice is usable on this plan'};
}

/* ---------- plumbing ---------- */
async function upstream(url, headers, body, signal) {
  const r = await fetch(url, {method: 'POST', headers: {'content-type': 'application/json', ...headers}, body: JSON.stringify(body), signal});
  if (!r.ok) throw {status: r.status, text: (await r.text().catch(() => '')).slice(0, 400)};
  return r;
}
function readJson(req) {
  return new Promise((ok, no) => { let s = '';
    req.on('data', c => { s += c; if (s.length > 100000) { no({status: 413, text: 'Body too large'}); req.destroy() } });
    req.on('end', () => { try { ok(JSON.parse(s)) } catch (e) { no({status: 400, text: 'Bad JSON'}) } });
    req.on('error', no) });
}
const json = (res, status, obj) => { res.writeHead(status, {'content-type': 'application/json', 'cache-control': 'no-store'}); res.end(JSON.stringify(obj)) };
const fail = (res, status, code, message) => json(res, status, {code, message});
const codeFor = s => s === 401 || s === 403 ? 'auth' : s === 429 ? 'rate_limited' : s === 400 || s === 404 ? 'bad_request' : 'upstream';

const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon'};
function serveStatic(req, res) {
  let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname) } catch (e) { return fail(res, 400, 'bad_request', 'Bad path') }
  if (p === '/') p = '/index.html';
  const f = path.join(ROOT, path.normalize(p)), type = TYPES[path.extname(f).toLowerCase()];
  const publicFile = /^\/(?:index\.html|404\.html|styles\.css|favicon\.svg|src\/[\w-]+\.js|vendor\/supabase\.js)$/.test(p);
  const miss = () => /text\/html/.test(req.headers.accept || '') && !/\.\w+$/.test(p) ? fs.readFile(path.join(ROOT, '404.html'), (e, b) => { res.writeHead(404, {'content-type': TYPES['.html']}); res.end(b) }) : fail(res, 404, 'not_found', 'Not found');
  if (!type || (!publicFile && !(env.NODE_ENV !== 'production' && p === '/scripts/layout-check.html'))) return miss();
  fs.readFile(f, (err, buf) => {
    if (err) return miss();
    const etag = '"' + crypto.createHash('sha1').update(buf).digest('base64url') + '"';
    const h = {'content-type': type, etag, 'cache-control': 'no-cache', vary: 'accept-encoding'};   // revalidate every time; 304 keeps it cheap
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, h); return res.end() }
    if (/^(text|image\/svg)|javascript/.test(type) && /gzip/.test(req.headers['accept-encoding'] || '')) {
      h['content-encoding'] = 'gzip'; return zlib.gzip(buf, (e, z) => { res.writeHead(200, h); res.end(req.method === 'HEAD' ? undefined : z) });
    }
    res.writeHead(200, h); res.end(req.method === 'HEAD' ? undefined : buf);
  });
}

// a fingerprint of the page's own files, so an open tab can tell it is running old code after the files change
const buildId = () => { const h = crypto.createHash('sha1');
  for (const f of ['index.html', 'styles.css', ...fs.readdirSync(path.join(ROOT, 'src')).map(f => 'src/' + f)]) { try { h.update(f + fs.statSync(path.join(ROOT, f)).mtimeMs) } catch (e) {} }
  return h.digest('base64url').slice(0, 12) };
const config = () => ({
  build: buildId(),
  router: !!env.TYPESAFE_API_KEY,
  jev: !!env.TYPESAFE_API_KEY,   // Decider backend 'auto' picks jev when this is true
  dev: env.NODE_ENV !== 'production',   // decisions are logged to data/decisions.jsonl only in dev
  llm: Object.entries(LLM).filter(([id, p]) => llmOn(id, p)).map(([id, p]) => ({id, label: p.label})),
  tts: Object.entries(TTS).filter(([, p]) => env[p.key]).map(([id, p]) => ({id, label: p.label, voices: p.voices, langVoices: p.langVoices})),
  // publishable key only: it is meant for browsers, row-level security does the protecting
  supabase: env.SUPABASE_URL && env.SUPABASE_PUBLISHABLE_KEY ? {url: env.SUPABASE_URL, key: env.SUPABASE_PUBLISHABLE_KEY} : null,
});

/* ---------- production plumbing ---------- */
const SUPA = env.SUPABASE_URL ? new URL(env.SUPABASE_URL).origin : '';
// connect-src names the two font hosts because the PDF and video export inline the web font
const CSP = ["default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", "font-src https://fonts.gstatic.com",
  "img-src 'self' data: blob:", "media-src 'self' blob: data:", `connect-src 'self' ${SUPA} ${SUPA.replace('https', 'wss')} https://fonts.googleapis.com https://fonts.gstatic.com`.trim(),
  "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'", "object-src 'none'"].join('; ');
const SECURITY = {'content-security-policy': CSP, 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'microphone=(self), camera=(), geolocation=()', 'cross-origin-opener-policy': 'same-origin'};
if (env.HSTS) SECURITY['strict-transport-security'] = 'max-age=31536000';   // only behind real HTTPS
// ponytail: in-memory per-IP limiter, fine for one process. Use a shared store if you run several.
const hits = new Map(), LIMITS = {'/api/llm': 20, '/api/tts': 90, '/api/route': 90, '/api/decide': 90, '/api/decisionlog': 300};   // requests per minute
setInterval(() => { const t = Date.now(); for (const [k, v] of hits) if (v.reset < t) hits.delete(k) }, 60000).unref();
function limited(req, url) {
  const max = LIMITS[url]; if (!max) return false;
  const ip = (env.TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress, k = ip + url, t = Date.now();
  let v = hits.get(k); if (!v || v.reset < t) hits.set(k, v = {n: 0, reset: t + 60000});
  return ++v.n > max;
}
const publicHosts = new Set([env.PUBLIC_HOST, env.VERCEL_URL, env.VERCEL_BRANCH_URL, env.VERCEL_PROJECT_PRODUCTION_URL].filter(Boolean));
const hostOk = h => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(h || '') || publicHosts.has(h) || !!env.ALLOW_ANY_HOST;

module.exports = async function handleRequest(req, res) {
  try {
    for (const k in SECURITY) res.setHeader(k, SECURITY[k]);
    const url = req.url.split('?')[0];
    if (url === '/healthz') return json(res, 200, {ok: true});
    if (url.startsWith('/api/')) {
      // keys spend money: refuse other sites (DNS rebinding, cross-site form posts)
      if (!hostOk(req.headers.host)) return fail(res, 403, 'forbidden', 'Bad host');
      if (limited(req, url)) { res.setHeader('retry-after', '60'); return fail(res, 429, 'rate_limited', 'Too many requests') }
      if (req.method === 'POST' && !/^application\/json/.test(req.headers['content-type'] || '')) return fail(res, 415, 'bad_request', 'JSON only');
    }
    if (url === '/api/config' && req.method === 'GET') { await loadEleven(); return json(res, 200, config()) }
    if (url === '/api/llm' && req.method === 'POST') return await llm(req, res);
    if (url === '/api/tts' && req.method === 'POST') return await tts(req, res);
    if (url === '/api/route' && req.method === 'POST') return await route(req, res);
    if (url === '/api/decide' && req.method === 'POST') return await decideApi(req, res);
    if (url === '/api/decisionlog' && req.method === 'POST') return await decisionLog(req, res);
    if (req.method === 'GET' || req.method === 'HEAD') return serveStatic(req, res);
    fail(res, 405, 'bad_request', 'Method not allowed');
  } catch (e) {
    if (e && e.name === 'AbortError') return res.end();
    const status = (e && e.status) || 500;
    if (status >= 500 || !e.status) console.error('[server]', e && (e.text || e.message || e));
    if (!res.headersSent) fail(res, status >= 400 && status < 600 ? status : 502, codeFor(status), (e && (e.text || e.message)) || 'Server error');
    else res.end();
  }
};

if (require.main === module) {
  const server = http.createServer(module.exports);
  server.listen(PORT, HOST, () => {
    const c = config();
    console.log(`Whiteboard Teacher on http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
    console.log('  LLM:', c.llm.map(x => x.id).join(', ') || 'none (demo only, add keys to .env)');
    console.log('  TTS:', ['browser'].concat(c.tts.map(x => x.id)).join(', '));
  });
  for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 8000).unref() });
}
