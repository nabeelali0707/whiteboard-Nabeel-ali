/* Runs inside the real page (injected by eval/run.js). Pipeline for one topic: plan -> scenes -> instant render -> layout check ->
 * tier 1 nudge -> tier 2 model repair. Nothing is played; everything that matters (bounding boxes, issues) is measured. */
const SIGNIFICANT = new Set(['overlap', 'out-of-bounds']);   // what the "9 of 10 lessons" target counts
const sig = issues => issues.filter(x => SIGNIFICANT.has(x.type));
async function drawScene(i) {
  const sc = S.scenes[i];
  await rebuildBefore(i);   // clears, and redraws the clear:false chain this scene builds on
  S.drawScene = i;
  const before={...(S.renderStats||{})};
  for (const el of sc.draw) await drawEl(el, S.token, true);
  const r=layoutIssues(i);r.stats=Object.fromEntries(Object.entries(S.renderStats||{}).map(([k,v])=>[k,v-(before[k]||0)]));return r;
}
async function checkLesson(scenes, opt = {}) {
  S.scenes = scenes; S.idx = -1;
  const per = [];
  for (let i = 0; i < scenes.length; i++) {
    const sc = scenes[i];
    const lr = Lint.lintScene(sc, Lint.knownAfter(chainBefore(i).flatMap(j => S.scenes[j].draw))); sc.draw = lr.draw;   // same lint as the app (no model rewrite offline)
    let r = await drawScene(i);
    if (frameData(i, r.cur)) r = await drawScene(i);   // same framing as preflight() in the app
    const rec = {scene: i + 1, before: sig(r.issues).length, beforeAll: r.issues.length, lint: {errors: Lint.errors(lr).length, warnings: lr.issues.length - Lint.errors(lr).length, removed: lr.removed.length, moved: lr.moved, renamed: lr.renamed, issues: lr.issues.map(x => x.code)}};
    if (r.issues.some(x => x.dx || x.dy)) {                       // tier 1
      const n = nudgeData(sc, r.cur);
      if (n) r = await drawScene(i);
    }
    rec.afterTier1 = sig(r.issues).length;
    if (sig(r.issues).length && !opt.noRepair && S.llm !== 'demo') {   // tier 2, at most one try per scene
      sc.repaired = false;
      await repairScene(i, r.issues, r.cur, r.earlier);
      if (sc.lcheck && sc.lcheck.repairedBy) r = await drawScene(i);
    }
    rec.after = sig(r.issues).length; rec.afterAll = r.issues.length;
    rec.issues = r.issues.map(x => fmtIssue(x, r.cur, r.earlier));
    rec.counts=LessonMetrics.counts(r.cur.concat(r.earlier),r.issues,r.stats);
    per.push(rec);
  }
  return per;
}
window.__evalLesson = async (lesson, opt) => {   // offline: re-check a saved lesson, no model calls
  S.plan = lesson.plan || null; S.title = lesson.title; S.lang = lesson.lang || 'en';
  const scenes = lesson.scenes.map((o, i) => normScene(o, i === 0));
  const per = await checkLesson(scenes, {...opt, noRepair: true});
  return {topic: lesson.topic, scenes: scenes.length, diversity:LessonMetrics.diversity(scenes), per, pass: per.every(p => p.after === 0)};
};
window.__evalTopic = async (q, opt = {}) => {
  try { return await evalTopic(q, opt) } catch (e) { return {topic: q, error: JSON.stringify(e && e.message ? e.message : e), pass: false} }
};
async function evalTopic(q, opt) {
  await PROVIDERS_READY;
  if (opt.provider) S.llm = opt.provider;
  const sample = await getSample(), res = {topic: q, provider: S.llm, at: new Date().toISOString()};
  const ctl = new AbortController(), t0 = performance.now();
  S.plan = null;
  const cs = csHeuristic(q);   // the same shortcuts the app takes: computer science is recognised at once and gets its own teaching style
  const plan = opt.plan === false ? null : await planFor(q, sample, ctl, [cs && cs.planHint, opt.profile && opt.profile.age === 'kid' && 'The learner is a child of about 8 to 11: plan simple beats built on everyday moments, and a fun hook.'].filter(Boolean).join(' '));
  res.planMs = plan ? Math.round(performance.now() - t0) : null; res.hadPlan = !!plan;
  let text = '', title = plan ? plan.title : '', lang = plan ? plan.lang : 'en', tFirst = null;
  const ext = makeExtractor(), raw = [];
  await sample(buildPrompt(q, plan, [cs && cs.hint, profileHint(opt.profile || {level: 'some', style: 'example', code: 'python'})].filter(Boolean).join('\n')), {signal: ctl.signal, cache: false, modelTier: 'default', onText: r => {
    text = r.text;
    for (const o of ext(r.text)) {
      if (typeof o.title === 'string' && typeof o.say !== 'string') { title = o.title.slice(0, 80); lang = typeof o.lang === 'string' ? o.lang : lang; continue }
      if (typeof o.say === 'string' && o.say.trim()) { raw.push(o); if (tFirst == null) tFirst = Math.round(performance.now() - t0) }
    }
  }});
  res.generateMs = Math.round(performance.now() - t0);
  res.timeToFirstSceneMs = tFirst; res.timeToFirstSceneAfterPlanMs = tFirst == null || res.planMs == null ? null : tFirst - res.planMs;
  const lines = text.split('\n').filter(l => l.trim());
  const bad = lines.filter(l => { try { JSON.parse(l); return false } catch (e) { return true } });
  res.parseFailures = bad.length; res.badLines = bad.map(l => l.slice(0, 400));
  S.plan = plan; S.title = title; S.lang = lang;
  const scenes = raw.map((o, i) => normScene(o, i === 0));
  res.scenes = scenes.length; res.diversity=LessonMetrics.diversity(scenes);
  const per = await checkLesson(scenes, opt);
  res.per = per;
  res.issuesBefore = per.reduce((n, p) => n + p.before, 0); res.issuesAfterTier1 = per.reduce((n, p) => n + p.afterTier1, 0); res.issuesAfter = per.reduce((n, p) => n + p.after, 0);
  res.tier2Used = scenes.filter(s => s.lcheck && s.lcheck.repairedBy != null).length;
  res.pass = res.issuesAfter === 0;
  res.decisions = (window.__decisions || []).slice();
  res.fixture = {topic: q, title, lang, plan, provider: S.llm, generatedAt: res.at,
    scenes: scenes.map(({say, clear, draw, pause, beat,layout,placed}) => ({say, clear, draw, pause, beat,...(layout?{layout}:{}),...(placed?{placed}:{})}))};
  return res;
}
