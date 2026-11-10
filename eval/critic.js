// Offline picture critic. NOT part of live teaching: it costs seconds per scene, so it audits saved lessons and the test set, and its
// findings feed prompt and renderer changes (the Code2Video / OmniManim "vision critic", kept out of the live loop on purpose).
//   node eval/critic.js                          every lesson in test/fixtures/, the final board of each scene
//   node eval/critic.js --lesson file.json       one saved lesson (a fixture, or an exported lesson with {scenes:[...]})
//   node eval/critic.js --at mid|end|both        photograph mid-draw (halfway through the scene's drawings), at the end, or both (default end)
//   node eval/critic.js --vision                 also ask a vision model to score every picture (needs ANTHROPIC_API_KEY; --model to choose)
// Writes eval/critic/<lesson>/scene-NN.png, report.json and index.html (a contact sheet). Needs Node 22+ and a Chromium browser (set CHROME or EDGE).
const {spawn} = require('child_process'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), args = process.argv.slice(2), flag = n => args.includes('--' + n), val = n => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : null };
const PORT = +process.env.EVAL_PORT || 5991, sleep = ms => new Promise(r => setTimeout(r, ms)), slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const BROWSERS = [process.env.CHROME, process.env.EDGE, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const RUBRIC = 'You are reviewing one frame of an animated whiteboard lesson, drawn by a program from a script. Judge ONLY what you can see against the narration. Reply with ONE JSON object: {"overlap":true|false,"offBoard":true|false,"unreadable":true|false,"arrowsMissTargets":true|false,"matchesNarration":1-5,"clarity":1-5,"notes":"one sentence naming the worst problem, or empty"}. overlap = labels or figures sit on top of each other; offBoard = anything cut by the edge; unreadable = text too small or crossed by lines; arrowsMissTargets = an arrow or tag ends in empty space; matchesNarration = does the picture show what is being said; clarity = would a learner understand it.';

async function ask(png, say, model) {   // one vision call; any failure becomes a note, never an exception
  const key = process.env.ANTHROPIC_API_KEY; if (!key) throw new Error('ANTHROPIC_API_KEY is not set');
  const res = await fetch('https://api.anthropic.com/v1/messages', {method: 'POST', headers: {'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01'},
    body: JSON.stringify({model, max_tokens: 400, messages: [{role: 'user', content: [{type: 'image', source: {type: 'base64', media_type: 'image/png', data: png.toString('base64')}}, {type: 'text', text: RUBRIC + '\n\nNARRATION: ' + say}]}]})});
  if (!res.ok) throw new Error('vision API ' + res.status);
  const text = ((await res.json()).content || []).map(c => c.text || '').join(''), m = /\{[\s\S]*\}/.exec(text);
  if (!m) throw new Error('no JSON in the reply'); return JSON.parse(m[0]);
}

async function main() {
  if (typeof WebSocket === 'undefined') throw new Error('Node 22+ is needed (global WebSocket).');
  const browser = BROWSERS.find(p => fs.existsSync(p)); if (!browser) throw new Error('No Chromium browser found. Set CHROME or EDGE.');
  const at = val('at') || 'end', model = val('model') || 'claude-sonnet-5-5', outRoot = path.resolve(val('out') || path.join(__dirname, 'critic'));
  const files = val('lesson') ? [path.resolve(val('lesson'))] : fs.readdirSync(path.join(ROOT, 'test', 'fixtures')).filter(f => f.endsWith('.json')).map(f => path.join(ROOT, 'test', 'fixtures', f));
  const server = spawn(process.execPath, [path.join(ROOT, 'server.js')], {env: {...process.env, PORT, HOST: '127.0.0.1'}, stdio: 'ignore'});
  const prof = path.join(require('os').tmpdir(), 'wt-critic-' + Date.now()), dp = 9400 + Math.floor(Math.random() * 400);
  const proc = spawn(browser, ['--headless=new', '--remote-debugging-port=' + dp, '--user-data-dir=' + prof, '--no-first-run', '--window-size=1280,900', ...(process.getuid && process.getuid() === 0 ? ['--no-sandbox'] : []), 'about:blank'], {stdio: 'ignore'});
  const done = () => { try { proc.kill() } catch (e) {} try { server.kill() } catch (e) {} };
  process.on('SIGINT', () => { done(); process.exit(130) });
  try {
    let tabs; for (let i = 0; i < 60; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${dp}/json/list`)).json(); if (tabs.length) break } catch (e) {} await sleep(250) }
    for (let i = 0; i < 40; i++) { try { await fetch(`http://127.0.0.1:${PORT}/healthz`); break } catch (e) { await sleep(150) } }
    const ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
    let id = 0; const pend = {}; ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id] } };
    const send = (method, params = {}) => new Promise(r => { pend[++id] = r; ws.send(JSON.stringify({id, method, params})) });
    const run = async expr => { const r = await send('Runtime.evaluate', {expression: expr, awaitPromise: true, returnByValue: true, timeout: 300000}); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception && r.result.exceptionDetails.exception.description || r.result.exceptionDetails)); return r.result.result.value };
    await send('Page.enable'); await send('Runtime.enable'); await send('Emulation.setDeviceMetricsOverride', {width: 1280, height: 900, deviceScaleFactor: 1, mobile: false});
    await send('Page.navigate', {url: `http://127.0.0.1:${PORT}/`}); await sleep(2500);
    await run('typeof layoutIssues'); for (const f of ['metrics.js', 'page.js', 'critic-page.js']) await run(fs.readFileSync(path.join(__dirname, f), 'utf8'));
    await run('document.fonts.ready.then(()=>fontsReady()).then(()=>1)');
    const summary = [];
    for (const file of files) {
      const lesson = JSON.parse(fs.readFileSync(file, 'utf8')), lessons = lesson.lessons ? lesson.lessons : [lesson];
      for (const L of lessons) {
        const name = slug(L.topic || L.title || path.basename(file, '.json')), dir = path.join(outRoot, name); fs.mkdirSync(dir, {recursive: true});
        const info = await run(`window.__criticLoad(${JSON.stringify(L)})`), shots = [];
        for (let i = 0; i < info.scenes; i++) {
          const [s0, s1] = info.starts[i];
          for (const when of at === 'both' ? ['mid', 'end'] : [at]) {
            const t = when === 'mid' ? s0 + (s1 - s0) * .5 : Math.max(s0, s1 - .001), pos = await run(`window.__criticSeek(${t})`);
            const shot = await send('Page.captureScreenshot', {format: 'png', clip: {x: pos.rect.x, y: pos.rect.y, width: pos.rect.width, height: pos.rect.height, scale: 1}});
            const png = Buffer.from(shot.result.data, 'base64'), fname = 'scene-' + String(i + 1).padStart(2, '0') + (at === 'both' ? '-' + when : '') + '.png';
            fs.writeFileSync(path.join(dir, fname), png);
            const rec = {scene: i + 1, when, file: fname, say: info.say[i], lint: info.lint[i]};
            if (flag('vision')) { try { rec.vision = await ask(png, info.say[i], model) } catch (e) { rec.visionError = String(e.message || e) } }
            shots.push(rec);
          }
        }
        const checks = await run('window.__criticChecks()');
        const report = {lesson: L.title || name, topic: L.topic || null, at: new Date().toISOString(), mode: at, vision: flag('vision') ? model : null, seconds: info.seconds, diversity: checks.diversity, shots, checks: checks.per};
        fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify(report, null, 1));
        const flagged = n => { const c = checks.per[n.scene - 1], v = n.vision; return (c && c.issues.length) || (n.lint && n.lint.errors) || (v && (v.overlap || v.offBoard || v.unreadable || v.arrowsMissTargets || v.matchesNarration <= 2 || v.clarity <= 2)) };
        const bad = shots.filter(flagged);
        fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><meta charset="utf-8"><title>' + esc(report.lesson) + '</title><style>body{font:14px system-ui;margin:20px;background:#f6f5ef;color:#1d2733}figure{display:inline-block;width:460px;margin:8px;vertical-align:top;background:#fff;border:1px solid #ddd;border-radius:8px;padding:8px}figure.bad{border-color:#d6403a;border-width:2px}img{width:100%}figcaption{font-size:12px;line-height:1.4}code{color:#a23}</style><h1>' + esc(report.lesson) + '</h1><p>' + shots.length + ' frames, ' + bad.length + ' flagged. Diversity: ' + esc(JSON.stringify(report.diversity)) + '</p>' + shots.map(n => { const c = checks.per[n.scene - 1]; return '<figure class="' + (flagged(n) ? 'bad' : '') + '"><img src="' + esc(n.file) + '" alt="Scene ' + n.scene + '"><figcaption><b>Scene ' + n.scene + (n.when === 'mid' || at === 'both' ? ' (' + n.when + ')' : '') + '</b>: ' + esc(n.say) + (c && c.issues.length ? '<br><code>' + esc(c.issues.join(' | ')) + '</code>' : '') + (n.lint && n.lint.issues.length ? '<br>lint: ' + esc(n.lint.issues.join(', ')) : '') + (n.vision ? '<br>vision: ' + esc(JSON.stringify(n.vision)) : '') + (n.visionError ? '<br>vision failed: ' + esc(n.visionError) : '') + '</figcaption></figure>' }).join(''));
        summary.push({lesson: name, frames: shots.length, flagged: bad.length}); console.log(name.padEnd(40) + shots.length + ' frames, ' + bad.length + ' flagged -> ' + path.relative(ROOT, dir));
      }
    }
    fs.writeFileSync(path.join(outRoot, 'summary.json'), JSON.stringify({at: new Date().toISOString(), summary}, null, 1)); done(); process.exit(0);
  } catch (e) { console.error(e); done(); process.exit(1) }
}
main();
