import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { clearLessonCache, getCacheStats, getTtsCache, setTtsCache, ttsCacheKey } from './server/cache.ts';
import { mountMcp } from './server/mcp/server.ts';
import {
  evaluateUnifiedDecision,
  getDecisionAvailability,
  type DecisionEngineChoice,
  type GenericDecisionQuestion,
  type SubjectScope,
} from './server/decision.ts';
import type { SceneRecord } from './server/engineBridge.ts';
import {
  GEMINI_MODELS,
  OPTIONAL_ENV_PROVIDERS,
  generateStudyPackServer,
  getGeminiClient,
  isQuotaError,
  orchestrateLessonGeneration,
  quotaRetryDelaySeconds,
  regenerateSceneVariation,
  streamModelText,
  type MultimodalAttachment,
} from './server/orchestrator.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);

function getConfiguredProviders() {
  const list: Array<{
    id: string;
    label: string;
    kind: string;
    configured: boolean;
    models: Array<{ id: string; label: string; description: string }>;
  }> = [];

  list.push({
    id: 'gemini',
    label: 'Google Gemini',
    kind: 'gemini',
    configured: Boolean(process.env.GEMINI_API_KEY),
    models: GEMINI_MODELS.map(({ id, label, description }) => ({ id, label, description })),
  });

  for (const p of OPTIONAL_ENV_PROVIDERS) {
    const active = p.envKey ? Boolean(process.env[p.envKey]) : Boolean(p.base && p.models.length);
    if (active) {
      list.push({
        id: p.id,
        label: p.label,
        kind: p.id,
        configured: true,
        models: p.models,
      });
    }
  }

  return list;
}

const app = express();
app.use(express.json({ limit: '8mb' }));

// MCP endpoint for ChatGPT / Claude (MCP Apps): the in-chat whiteboard
mountMcp(app);

app.get('/healthz', (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

app.get('/api/cache', async (_req, res) => {
  res.json(await getCacheStats());
});

app.delete('/api/cache', async (_req, res) => {
  res.json(await clearLessonCache());
});

app.get('/api/config', async (_req, res) => {
  const llm = getConfiguredProviders();
  const tts: Array<{ id: string; label: string; voices?: Array<[string, string]>; langVoices?: Record<string, string> }> = [];

  if (process.env.ELEVENLABS_API_KEY) {
    let voices: Array<[string, string]> = [];
    try {
      const r = await fetch('https://api.elevenlabs.io/v2/voices?page_size=30', {
        headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY },
        signal: AbortSignal.timeout(4000),
      });
      if (r.ok) {
        const data = (await r.json()) as { voices?: Array<{ voice_id: string; name: string }> };
        voices = (data.voices || []).map((v) => [v.voice_id, v.name]);
      }
    } catch {
      // ignore upstream voice fetch timeout
    }
    const enVoice = process.env.ELEVENLABS_VOICE_EN || voices[0]?.[0] || '';
    const hiVoice = process.env.ELEVENLABS_VOICE_HI || enVoice;
    tts.push({
      id: 'elevenlabs',
      label: 'ElevenLabs Studio Voice',
      voices,
      langVoices: { en: enVoice, hi: hiVoice },
    });
  }

  if (process.env.FISH_AUDIO_KEY) {
    const enV = process.env.FISH_AUDIO_VOICE_EN || FISH_EN_DEFAULT;
    const otherV = process.env.FISH_AUDIO_VOICE || FISH_OTHER_DEFAULT;
    tts.push({
      id: 'fish',
      label: 'Fish Audio Voice',
      voices: [[enV, 'English voice'], ...(otherV !== enV ? ([[otherV, 'Multilingual voice']] as Array<[string, string]>) : [])],
      langVoices: { en: enV, hi: otherV },
    });
  }

  res.json({
    llm,
    tts,
    jev: Boolean(process.env.TYPESAFE_API_KEY),
    decisionEngines: getDecisionAvailability(),
    dev: process.env.NODE_ENV !== 'production',
    cache: await getCacheStats(),
  });
});

// Full backend orchestrated NDJSON lesson stream: plan -> scene verification/repair -> study pack -> disk cache
/** Raw provider errors are JSON blobs; turn the common ones into one readable sentence. */
function friendlyModelError(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'Lesson orchestration failed.';
  if (isQuotaError(err)) {
    const wait = quotaRetryDelaySeconds(err);
    const daily = /PerDay/i.test(raw);
    return daily
      ? 'The free Gemini quota for today is used up for this model. Try the other model in the model picker, use a saved or curated lesson, or come back after the daily reset.'
      : `Gemini is rate limiting requests. ${wait ? `Try again in about ${Math.ceil(wait)} seconds.` : 'Try again in a minute.'}`;
  }
  if (/503|UNAVAILABLE|high demand/i.test(raw)) return 'The model is overloaded right now. Please try again in a moment.';
  return raw.length > 300 ? `${raw.slice(0, 300)}…` : raw;
}

app.post('/api/generate-lesson', async (req, res) => {
  const {
    topic,
    gradeLevel = 'high_school',
    lang = 'en',
    tier = 'default',
    provider = 'gemini',
    model,
    subjectScope = 'auto',
    decisionEngine = 'auto',
    customEndpoint,
    attachment,
    bypassCache = false,
  } = req.body || {};

  if (typeof topic !== 'string' || !topic.trim() || topic.length > 500) {
    res.status(400).json({ code: 'bad_request', message: 'Provide a concise topic or question (up to 500 characters).' });
    return;
  }

  let validatedAttachment: MultimodalAttachment | null = null;
  if (attachment && typeof attachment === 'object') {
    const mimeType = String(attachment.mimeType || '');
    const base64Data = String(attachment.base64Data || '');
    const name = String(attachment.name || 'attachment').slice(0, 80);
    const allowedMime = /^(image\/(png|jpeg|webp|gif)|application\/pdf|text\/(plain|markdown|csv))$/i.test(mimeType);
    if (!allowedMime || base64Data.length > 6_000_000) {
      res.status(400).json({
        code: 'bad_attachment',
        message: 'Attachments must be PNG, JPEG, WEBP, PDF, or text notes under 4MB.',
      });
      return;
    }
    validatedAttachment = { name, mimeType, base64Data };
  }

  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });

  res.writeHead(200, {
    'Content-Type': 'application/x-ndjson; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Accel-Buffering': 'no',
  });

  const emit = (ev: Record<string, unknown>) => {
    if (!controller.signal.aborted && !res.writableEnded) {
      res.write(`${JSON.stringify(ev)}\n`);
    }
  };

  const validSubject: SubjectScope = [
    'auto',
    'math',
    'chemistry',
    'physics',
    'cs',
    'biology',
    'data',
    'humanities',
  ].includes(String(subjectScope))
    ? (subjectScope as SubjectScope)
    : 'auto';

  const validDecisionEngine: DecisionEngineChoice =
    decisionEngine === 'gemini' || decisionEngine === 'jev' ? decisionEngine : 'auto';

  try {
    await orchestrateLessonGeneration({
      topic: topic.trim(),
      gradeLevel: String(gradeLevel || 'high_school'),
      lang: String(lang || 'en'),
      tier: tier === 'quick' || tier === 'complex' ? tier : 'default',
      provider: String(provider || 'gemini'),
      model: typeof model === 'string' ? model : undefined,
      subjectScope: validSubject,
      decisionEngine: validDecisionEngine,
      customEndpoint,
      attachment: validatedAttachment,
      bypassCache: Boolean(bypassCache),
      signal: controller.signal,
      emit: (ev) => emit(ev as unknown as Record<string, unknown>),
    });
  } catch (err) {
    if (!controller.signal.aborted) {
      emit({
        type: 'error',
        message: friendlyModelError(err),
      });
    }
  } finally {
    if (!res.writableEnded) res.end();
  }
});

// Single-scene variation depth regeneration (Simpler / Deeper / Example / Re-layout) with geometry repair
app.post('/api/regenerate-scene', async (req, res) => {
  const {
    topic = '',
    scenes = [],
    sceneIndex,
    mode = 'relayout',
    gradeLevel = 'high_school',
    lang = 'en',
    provider = 'gemini',
    model,
    customEndpoint,
  } = req.body || {};

  if (!Array.isArray(scenes) || !Number.isInteger(sceneIndex) || sceneIndex < 0 || sceneIndex >= scenes.length) {
    res.status(400).json({ code: 'bad_request', message: 'Valid scenes array and sceneIndex are required.' });
    return;
  }

  const validMode =
    mode === 'simpler' || mode === 'deeper' || mode === 'example' || mode === 'relayout' ? mode : 'relayout';

  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });

  try {
    const result = await regenerateSceneVariation({
      topic: String(topic || 'Whiteboard Lesson'),
      scenes: scenes as SceneRecord[],
      sceneIndex,
      mode: validMode,
      gradeLevel: String(gradeLevel || 'high_school'),
      lang: String(lang || 'en'),
      provider: String(provider || 'gemini'),
      model: typeof model === 'string' ? model : undefined,
      customEndpoint,
      signal: controller.signal,
    });
    res.json(result);
  } catch (err) {
    if (controller.signal.aborted) return;
    res.status(502).json({
      code: 'upstream',
      message: err instanceof Error ? err.message : 'Scene regeneration failed.',
    });
  }
});

// Direct text/JSONL streaming route (used for mid-lesson follow-ups & custom compatibility)
app.post('/api/llm', async (req, res) => {
  const { provider = 'gemini', model, tier = 'default', prompt, customEndpoint } = req.body || {};

  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 50000) {
    res.status(400).json({ code: 'bad_request', message: 'Invalid prompt payload.' });
    return;
  }

  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });

  try {
    let sentLen = 0;
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    await streamModelText({
      cfg: {
        provider: String(provider || 'gemini'),
        model: typeof model === 'string' ? model : undefined,
        tier: tier === 'quick' || tier === 'complex' ? tier : 'default',
        customEndpoint,
      },
      prompt,
      signal: controller.signal,
      onText: (full) => {
        const delta = full.slice(sentLen);
        sentLen = full.length;
        if (delta && !controller.signal.aborted && !res.writableEnded) {
          res.write(delta);
        }
      },
    });
    if (!res.writableEnded) res.end();
  } catch (err) {
    if (controller.signal.aborted) return;
    const message = err instanceof Error ? err.message : 'Model streaming failed.';
    if (!res.headersSent) {
      res.status(502).json({ code: 'upstream', message });
    } else if (!res.writableEnded) {
      res.end();
    }
  }
});

app.post('/api/study-pack', async (req, res) => {
  const { title, topic, scenes = [], plan, gradeLevel = 'high_school', model, sections } = req.body || {};
  if (!getGeminiClient()) {
    res.status(503).json({
      code: 'not_granted',
      message: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
    });
    return;
  }

  try {
    const parsed = await generateStudyPackServer({ title, topic, scenes, plan, gradeLevel, model, sections });
    if (!parsed) {
      res.status(400).json({ code: 'bad_request', message: 'No scenes provided.' });
      return;
    }
    res.json(parsed);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to build study pack.';
    res.status(502).json({ code: 'upstream', message });
  }
});

app.post('/api/decide', async (req, res) => {
  const { state, questions, engine = 'auto' } = req.body || {};
  if (typeof state !== 'string' || !state.trim() || !Array.isArray(questions) || !questions.length) {
    res.status(400).json({ code: 'bad_request', message: 'Invalid decide request: state string and non-empty questions array required.' });
    return;
  }

  const chosenEngine: DecisionEngineChoice = engine === 'gemini' || engine === 'jev' ? engine : 'auto';

  try {
    const result = await evaluateUnifiedDecision({
      engine: chosenEngine,
      state,
      questions: questions as GenericDecisionQuestion[],
    });
    res.json(result);
  } catch (err) {
    const e = err as Error & { status?: number; code?: string };
    const status = typeof e.status === 'number' && e.status >= 400 && e.status < 600 ? e.status : 502;
    res.status(status).json({
      code: e.code || (status === 503 ? 'not_granted' : 'upstream'),
      message: e.message || 'Decision evaluation failed.',
    });
  }
});

const FISH_EN_DEFAULT = '7a1fb7ae8aa04fe1a5f9f63bd247d43b';
const FISH_OTHER_DEFAULT = '9a9cf47702da476aa4629e2506d4a857';

type TtsOut = { mime: string; audio: string; times: number[] | null };

async function ttsElevenLabs(apiKey: string, text: string, lang: unknown, voice: unknown): Promise<TtsOut> {
  const voiceId = String(voice || process.env.ELEVENLABS_VOICE_EN || '21m00Tcm4TlvDq8ikWAM');
  // Verified at elevenlabs.io/docs/overview/models: Urdu is only in eleven_v3 (not flash_v2_5 / multilingual_v2).
  const modelId = process.env.ELEVENLABS_MODEL || (String(lang || '').toLowerCase().startsWith('ur') ? 'eleven_v3' : 'eleven_flash_v2_5');
  const cacheKey = ttsCacheKey('elevenlabs', modelId, voiceId, text);
  const cached = await getTtsCache(cacheKey).catch(() => null);
  if (cached) return cached as TtsOut;

  const up = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'xi-api-key': apiKey },
    body: JSON.stringify({ text, model_id: modelId }),
    signal: AbortSignal.timeout(12000),
  });
  if (!up.ok) throw new Error(`ElevenLabs HTTP ${up.status}`);
  const data = (await up.json()) as { audio_base64?: string; alignment?: { character_start_times_seconds?: number[] } };
  const out: TtsOut = { mime: 'audio/mpeg', audio: data.audio_base64 || '', times: data.alignment?.character_start_times_seconds || null };
  if (!out.audio) throw new Error('ElevenLabs returned no audio');
  void setTtsCache(cacheKey, out).catch(() => {});
  return out;
}

// Fallback voice (no word timings: the client paces words evenly when `times` is null).
async function ttsFish(apiKey: string, text: string, lang: unknown, voice?: unknown): Promise<TtsOut> {
  const model = process.env.FISH_AUDIO_MODEL || 's2.1-pro-free';
  const isEn = !lang || String(lang).toLowerCase().startsWith('en');
  const ref =
    (typeof voice === 'string' && /^[0-9a-f]{32}$/i.test(voice) && voice) ||
    (isEn ? process.env.FISH_AUDIO_VOICE_EN || FISH_EN_DEFAULT : process.env.FISH_AUDIO_VOICE || FISH_OTHER_DEFAULT);
  const cacheKey = ttsCacheKey('fish', model, ref, text);
  const cached = await getTtsCache(cacheKey).catch(() => null);
  if (cached) return cached as TtsOut;

  const up = await fetch('https://api.fish.audio/v1/tts', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', model },
    body: JSON.stringify({ text, reference_id: ref, format: 'mp3' }),
    signal: AbortSignal.timeout(20000),
  });
  if (!up.ok) throw new Error(`Fish Audio HTTP ${up.status}`);
  const out: TtsOut = { mime: 'audio/mpeg', audio: Buffer.from(await up.arrayBuffer()).toString('base64'), times: null };
  void setTtsCache(cacheKey, out).catch(() => {});
  return out;
}

app.post('/api/tts', async (req, res) => {
  const elevenKey = process.env.ELEVENLABS_API_KEY;
  const fishKey = process.env.FISH_AUDIO_KEY;
  if (!elevenKey && !fishKey) {
    res.status(400).json({ code: 'not_granted', message: 'TTS is not configured.' });
    return;
  }

  const { voice, text, lang } = req.body || {};
  if (typeof text !== 'string' || !text.trim() || text.length > 2000) {
    res.status(400).json({ code: 'bad_request', message: 'Invalid TTS text.' });
    return;
  }

  // The chosen engine goes first, the other one is the fallback.
  const fishFirst = req.body?.provider === 'fish';
  const engines: Array<[string, () => Promise<TtsOut>]> = [];
  if (elevenKey) engines.push(['ElevenLabs', () => ttsElevenLabs(elevenKey, text, lang, fishFirst ? undefined : voice)]);
  if (fishKey) engines.push(['Fish Audio', () => ttsFish(fishKey, text, lang, fishFirst ? voice : undefined)]);
  if (fishFirst) engines.reverse();

  const errs: string[] = [];
  for (const [name, run] of engines) {
    try {
      res.json(await run());
      return;
    } catch (err) {
      errs.push(err instanceof Error ? err.message : `${name} failed`);
      if (engines.length > 1 && errs.length === 1) console.warn(`[tts] ${errs[0]}; trying the other engine`);
    }
  }
  const firstErr = errs.join('; ');
  res.status(502).json({ code: 'upstream', message: firstErr || 'TTS request failed.' });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Whiteboard Teacher server listening on http://localhost:${PORT}`);
  });
}

startServer();
