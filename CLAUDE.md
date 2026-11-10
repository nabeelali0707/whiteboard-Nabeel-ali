# Whiteboard Teacher: notes for Claude Code

Static site, no build. Classic `<script>` tags share one global scope (top-level `const`/`let` are
visible across files), so load order in `index.html` matters: icons, figures, engine, layout, timeline, lint, decider, tutor, sample, player, verify, providers, smart, generate, quiz, export, vendor/supabase, auth, shell. `shell.js` (hash views, Library on IndexedDB, theme, accent, accessibility) wraps `teach()`, `startSample()`, `renderTimeline()` and `updateButtons()`; `auth.js` is optional Supabase sync (table: `supabase/001_wt_lessons.sql`). The CSP forbids inline scripts.
Tests: `npm test` (node:test, `test/*.test.js`), `npm run smoke` (server), `npm run eval` (live, 10 topics, writes `test/fixtures/` and `eval/results/`), `npm run eval:fixtures` (offline recheck), `npm run calibrate` (decider thresholds), `npm run critic` (offline picture audit of saved lessons).
Syntax check: `npm run check`. Run: `npm run dev`.

## Architecture
- A lesson is a list of scenes `{say, clear, draw[]}`. The model streams newline-delimited JSON
  (first line `{title, lang}`), parsed incrementally by `makeExtractor()` in `src/generate.js`.
  The full format spec given to the model is the `SPEC` string there (`FOLLOW_SPEC` is the short one for mid-lesson questions). Change element types in
  `buildEl()` (engine.js) AND in `SPEC`, they must stay in sync.
- Layout is enforced at draw time by the board map in engine.js (`items`, `settle`, `routeCurve`, `elbow`), not trusted from the model. Check with `/scripts/layout-check.html`.
- Board is an SVG, viewBox 960x560, addressed in a 12x7 cell grid (`CELL = 80`). `px()` clamps
  model coordinates onto the board.
- Each element becomes an `E` object holding `parts` (strokes or text runs). `applyEl(E, p)`
  reveals progress p in 0..1 (stroke-dash for paths, clipPath for text). `penAtEl` positions the marker.
- Playback (`playScene` in player.js): speak the narration, start each element when the speech position
  passes its `cue` (word boundary events, or a characters-per-second timer fallback), wait for speech to end.
  `S.token` is a cancellation token: every async loop checks `tok === S.token`. Bump it (`stopAll`) to cancel.
- Scenes with `clear:false` build on earlier ones. `rebuildBefore(i)` redraws previous scenes instantly when
  jumping around. Follow-up scenes are marked `inserted:true` and form their own chain.
- `tween()` honours pause and speed. Anything animated should use it, not raw timers.
- CSS animations (spin, bob, pulse, dashed flow) pause via `.paused` on the board.

- Mid-lesson questions go through `interruptPlan()` (src/smart.js, the decider): replay a scene, skip ahead, off topic, or ask one short clarifying question when unsure; clarify/simplify/example become a hint for the `FOLLOW_SPEC` answer, and low confidence just gets the strong model's answer. `/api/route` and `scripts/route-check.js` are the older Jev-only router, kept for comparison; the client no longer calls it.

## Layers added on top of the player
- Layout: `src/layout.js` is a pure checker (`checkScene`, `nudgeScene`, tested in Node). The engine reports `E.bbox`/`E.labelBox`/`E.fontSize` after every finished element (`measure()`). `src/verify.js` dry-runs each scene invisibly before it is first drawn (`S.dry`: `wipe()` only forgets, nothing shows), nudges the data (tier 1), and after the scene asks the model for a patch of the offending elements only (tier 2, once per scene, applied on the next play). `?debug=1` draws every box.
- Plan first: `planFor()` in generate.js returns `S.plan` {title,lang,goal,beats,terms}; scenes carry `beat`; the progress-bar tooltip is the beat.
- Decisions: `src/decider.js` (`Decider.decide(state, questions)`, backends `llm`/`jev`, thresholds per use in `Decider.CONFIG.uses`). `src/smart.js` holds the uses: interruption classifier, topic type, icon picker, scene gate. Never use it to judge whether science or maths is true.
- Tutoring: `src/tutor.js` (hint ladder, fade, concede; pure) and `src/quiz.js` (UI, click-an-element questions via the `.hit` rectangles `addHit()` adds).
- DSA: `buildDS()` in engine.js builds array/list/tree/stack/queue/net/code; `csHeuristic()` (smart.js) picks the DSA teaching style without a model call; `src/prep.js` shows facts and the quick questions while the plan is written (`profileHint()` feeds the answers into the scene prompt). `SAMPLE_DSA` is the built-in lesson.
- Geometry corrections (engine.js, verify.js): box/circle labels are measured and fit (`fitLabel`, the shape grows); a container's label moves off whatever is drawn inside it (`unhideLabels`, `bandShift`); a later-scene redraw with the same id or label replaces the old copy (`replaceRedrawn`); a stand-alone fresh board whose drawing is small is scaled up to fill the stage (`Layout.frameScene` + `frameData`, never when the next scene builds on that board); a mascot or bubble with no room is dropped, it never wipes lesson content.
- Seekable timeline: `src/timeline.js` is pure. `Timeline.build(scenes)` puts every scene and drawing on one time axis (cue times from the narration, measured `sc.dur` when a scene has played), `Timeline.at(tl,t)` says what the board shows at second t. `seekTo(t)` (player.js) renders exactly that frame, paused: chain redrawn instantly, finished drawings placed, the one in progress part-drawn via the `frac` argument of `drawEl`. The `#seek` scrubber uses it; Play then restarts the scene (a voice cannot start mid-sentence). The offline critic photographs scenes the same way. `computeCues` is `Timeline.cues`; `sceneSecs` and `Timeline` agree on estimates.
- Scene lint: `src/lint.js` (pure) runs on every scene as it streams in (`lintScene(i)` in smart.js, called from `ingest()` and `followUp()`): renames ids with `.`/`@`, moves connectors after their figures, removes elements that cannot work (unknown type, empty figure, bad graph, dangling id or part), reports warnings. Removed elements trigger one rewrite of THAT scene only (`regenScene`), linted again, awaited at most 1.5 s before the scene plays. Library lessons and samples are not linted at load; `eval/page.js` and the critic lint like the app, without the rewrite.
- Figure library: ~106 icons. `ICON_NAMES` (prompt) lists the original icons; `ICON_GROUPS` in icons.js adds the newer ones (science, lab, machines, body, society) to the prompt only when the topic matches (`iconExtras(q)`); every icon always draws. Each lists named parts (`ICON_ANCHORS`) for `tag`, `highlight` and arrows.
- Offline critic: `node eval/critic.js` (`--lesson`, `--at mid|end|both`, `--vision` with ANTHROPIC_API_KEY) writes PNGs, `report.json` and a contact sheet to `eval/critic/`. Never in the live loop: it costs seconds per scene.
- Kid-show elements: `tag` (label with a leader line to one part), `bubble` (speech bubble), `mascot` (Prof. Dot, `MASCOT()` in icons.js). The prep panel asks "Who is learning?"; `age:'kid'` switches `profileHint()` to a kids'-show style. `npm run eval -- --age kid` tests it.
- Manim-style pieces: `move` (slides an element by id, eased; `follow()` keeps later arrows on it), `wave` (sinusoid with a chosen number of cycles), icons `rainbow`/`prism`. Captions show one short phrase at a time (`showChunk`).
- Doodle-video pieces: a hand holds the marker (`#pen` in index.html; `penBody` takes the ink colour); `zoom` eases the board viewBox in on an element (`camera()`, back out at scene end, reset in `clearNow`); each drawing's duration is set by the voice (`drawBudget()`: ElevenLabs character times, else the measured pace).
- Voice: if the server falls back from the chosen ElevenLabs voice (`fellBack`, free plans cannot use library voices) and the lesson is not English, a native browser voice (`nativeVoice()`, Edge natural / Google) reads it instead.
- Export: `src/export.js` (JSON, hand-written PDF, MediaRecorder video). Scripts and RTL: `scriptOf()`/`FONT_STACKS` in engine.js.

## Conventions
- Colors come from CSS tokens in `styles.css` (light/dark). The board itself is always white with fixed marker colors in `COLORS`.
- Never inject model text with innerHTML. Use textContent. Model SVG path strings are whitelisted by `PATH_OK`.
- Keep model output tolerant: drop bad elements instead of failing a lesson.

## Known gaps
Speech word timing varies by browser voice (ElevenLabs gives per-character timing). Browser voices cannot be recorded into a video. Follow-up scenes are not saved with a lesson. Scenes that tier 2 repairs are fixed on the next play, not live.
