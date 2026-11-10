// Evaluation harness. Starts the local server and a headless Chromium browser (Edge or Chrome, via the DevTools protocol, no dependencies),
// runs every topic through the real pipeline in the real page, and writes eval/results/<time>.json.
//   node eval/run.js                 live: 30 topics, saves the generated lessons to test/fixtures/
//   node eval/run.js --fixtures      offline: re-check test/fixtures/*.json (no model calls), exits 1 if fewer than 90% pass
//   node eval/run.js --topics a,b    only these topics        --no-repair  skip tier 2        --no-plan  skip the plan stage
//   --age kid       learner profile (kid / teen / adult) for the scene prompt
//   --provider gemini|openrouter|...  pick the model provider      --delay 20  seconds to wait between topics (free tiers rate-limit bursts)
// Needs Node 22+ (global WebSocket) and a browser: set EDGE or CHROME to its path if it is not in a standard place.
const {spawn} = require('child_process'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), args = process.argv.slice(2), flag = n => args.includes('--' + n);
const val = n => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : null };
const PORT = +process.env.EVAL_PORT || 5990, sleep = ms => new Promise(r => setTimeout(r, ms));
const BROWSERS = [process.env.EDGE, process.env.CHROME, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean);
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function main() {
  if (typeof WebSocket === 'undefined') throw new Error('Node 22+ is needed (global WebSocket).');
  const browser = BROWSERS.find(p => fs.existsSync(p)); if (!browser) throw new Error('No Chromium browser found. Set EDGE or CHROME.');
  const server = spawn(process.execPath, [path.join(ROOT, 'server.js')], {env: {...process.env, PORT, HOST: '127.0.0.1'}, stdio: 'ignore'});
  const prof = path.join(require('os').tmpdir(), 'wt-eval-' + Date.now()), dp = 9400 + Math.floor(Math.random() * 400);
  const proc = spawn(browser, ['--headless=new', '--remote-debugging-port=' + dp, '--user-data-dir=' + prof, '--no-first-run', '--window-size=1280,900', 'about:blank'], {stdio: 'ignore'});
  const done = () => { try { proc.kill() } catch (e) {} try { server.kill() } catch (e) {} };
  process.on('SIGINT', () => { done(); process.exit(130) });
  try {
    let tabs; for (let i = 0; i < 60; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${dp}/json/list`)).json(); if (tabs.length) break } catch (e) {} await sleep(250) }
    for (let i = 0; i < 40; i++) { try { await fetch(`http://127.0.0.1:${PORT}/healthz`); break } catch (e) { await sleep(150) } }
    const ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
    let id = 0; const pend = {}; ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id] } };
    const send = (method, params = {}) => new Promise(r => { pend[++id] = r; ws.send(JSON.stringify({id, method, params})) });
    const run = async (expr) => { const r = await send('Runtime.evaluate', {expression: expr, awaitPromise: true, returnByValue: true, timeout: 900000});
      if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception && r.result.exceptionDetails.exception.description || r.result.exceptionDetails));
      return r.result.result.value };
    await send('Page.enable'); await send('Runtime.enable');
    await send('Page.navigate', {url: `http://127.0.0.1:${PORT}/`}); await sleep(2500);
    await run('typeof layoutIssues'); await run(fs.readFileSync(path.join(__dirname,'metrics.js'),'utf8')); await run(fs.readFileSync(path.join(__dirname, 'page.js'), 'utf8'));
    await run('document.fonts.ready.then(()=>fontsReady()).then(()=>1)');
    const results = [], fx = path.join(ROOT, 'test', 'fixtures');
    if (flag('snapshots') || flag('write-snapshots')) {
      await run(fs.readFileSync(path.join(ROOT,'scripts','sample-snapshots.js'),'utf8'));
      const actual=await run('sampleSnapshots()'), file=path.join(ROOT,'test','sample-snapshots.json');
      if(flag('write-snapshots'))fs.writeFileSync(file,JSON.stringify(actual,null,2)+'\n');
      else {const expected=JSON.parse(fs.readFileSync(file,'utf8')),changed=[];for(const name of Object.keys(actual))actual[name].forEach((hash,i)=>{if(hash!==expected[name]?.[i])changed.push(name+' scene '+(i+1))});if(changed.length)throw new Error('Sample DOM snapshots changed: '+changed.join(', '));}
      console.log('PASS canonical DOM snapshots for all three samples');done();process.exit(0);
    }
    if (flag('fixtures')) {
      for (const f of fs.readdirSync(fx).filter(f => f.endsWith('.json'))) {
        const lesson = JSON.parse(fs.readFileSync(path.join(fx, f), 'utf8'));
        const r = await run(`window.__evalLesson(${JSON.stringify(lesson)})`); results.push(r);
        console.log((r.pass ? 'PASS ' : 'FAIL ') + f.padEnd(34) + r.scenes + ' scenes, issues after: ' + r.per.reduce((n, p) => n + p.after, 0));
        if (!r.pass) for (const p of r.per) if (p.after) console.log('      scene ' + p.scene + ': ' + p.issues.join(' | '));
      }
    } else {
      const topics = val('topics') ? val('topics').split(',') : JSON.parse(fs.readFileSync(path.join(__dirname, 'topics.json'), 'utf8'));
      fs.mkdirSync(fx, {recursive: true});
      for (const q of topics) {
        const t = Date.now();
        try {
          const r = await run(`window.__evalTopic(${JSON.stringify(q)},${JSON.stringify({noRepair: flag('no-repair'), plan: !flag('no-plan'), provider: val('provider'), profile: val('age') ? {level: 'new', style: 'analogy', age: val('age')} : undefined})})`);
          if (r.error) throw new Error(r.error);
          if (r.fixture && r.scenes) fs.writeFileSync(path.join(fx, slug(q) + '.json'), JSON.stringify(r.fixture, null, 1));
          delete r.fixture; results.push(r);
          console.log((r.pass ? 'PASS ' : 'FAIL ') + q.padEnd(24) + r.scenes + ' scenes | issues ' + r.issuesBefore + ' -> ' + r.issuesAfterTier1 + ' (tier 1) -> ' + r.issuesAfter + ' (tier 2) | first scene ' + r.timeToFirstSceneMs + ' ms | plan ' + r.planMs + ' ms | parse failures ' + r.parseFailures);
        } catch (e) { results.push({topic: q, error: String(e.message || e), pass: false}); console.log('ERR  ' + q.padEnd(24) + String(e.message || e).slice(0, 160)) }
        void t; if (val('delay')) await sleep(+val('delay') * 1000);
      }
    }
    const passed = results.filter(r => r.pass).length, total = results.length;
    const out = {at: new Date().toISOString(), mode: flag('fixtures') ? 'fixtures' : 'live', passed, total, results};
    fs.mkdirSync(path.join(__dirname, 'results'), {recursive: true});
    const file = path.join(__dirname, 'results', out.at.replace(/[:.]/g, '-') + '.json'); fs.writeFileSync(file, JSON.stringify(out, null, 1));
    console.log(`\n${passed}/${total} lessons without overlap or off-board issues (target: 9/10). Saved ${path.relative(ROOT, file)}`);
    done(); process.exit(flag('fixtures') && passed / Math.max(1, total) < .9 ? 1 : 0);
  } catch (e) { console.error(e); done(); process.exit(1) }
}
main();
