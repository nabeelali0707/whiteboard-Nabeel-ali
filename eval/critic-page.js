/* Runs inside the real page (injected by eval/critic.js). Loads a saved lesson the way the app would (normScene + scene lint), then
 * photographs any scene at any instant through the seekable timeline: the same frame a viewer scrubbing to that second would see. */
window.__criticLoad = lesson => {
  if (typeof setMode === 'function') { goLearn(); setMode('play') }   // the board must be on screen to be photographed
  S.plan = lesson.plan || null; S.title = lesson.title; S.lang = lesson.lang || 'en'; S.curated = true; S.llm = 'demo';
  S.scenes = lesson.scenes.map((o, i) => normScene(structuredClone(o), i === 0));
  const lint = S.scenes.map((sc, i) => { const r = Lint.lintScene(sc, Lint.knownAfter(chainBefore(i).flatMap(j => S.scenes[j].draw))); sc.draw = r.draw; return {errors: Lint.errors(r).length, issues: r.issues.map(x => x.code)} });
  const tl = timelineNow();
  return {scenes: S.scenes.length, seconds: Math.round(tl.total * 10) / 10, lint, say: S.scenes.map(s => s.say), starts: tl.scenes.map((s, i) => [Timeline.sceneStart(tl, i), Timeline.sceneDrawn(tl, i)])};
};
window.__criticSeek = async t => {
  const pos = await seekTo(t); await new Promise(r => setTimeout(r, 60));
  const el = document.getElementById('board').getBoundingClientRect();
  return {scene: pos && pos.scene, done: pos && pos.done, active: pos && pos.active, rect: {x: el.x, y: el.y, width: el.width, height: el.height}};
};
window.__criticChecks = async () => {   // the deterministic layout and diversity numbers, same as the eval harness
  const per = [];
  for (let i = 0; i < S.scenes.length; i++) { const r = await drawScene(i); per.push({scene: i + 1, issues: r.issues.map(x => fmtIssue(x, r.cur, r.earlier)), counts: LessonMetrics.counts(r.cur.concat(r.earlier), r.issues, r.stats)}) }
  return {per, diversity: LessonMetrics.diversity(S.scenes)};
};
