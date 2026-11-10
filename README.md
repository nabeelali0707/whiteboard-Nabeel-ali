# Whiteboard Teacher

Type a question ("how does a motor work?") and an AI teacher explains it scene by scene on an
animated whiteboard: a marker draws labels, shapes and arrows while a voice narrates and the
caption highlights each word as it is spoken. You can pause, jump between scenes, or interrupt
with a follow-up question.

This is a dependency-free static site (HTML, CSS, plain JS). No build step.

## Run locally

```
npm run dev        # serves on http://localhost:5173
```

The motor, binary search, and derivative samples are available without an AI provider.

## Wire up a real model

Copy `.env.example` to `.env`, set a supported provider key, and restart the server. The app
lists configured providers in Settings. The browser uses `/api/llm`, so provider keys stay on the server.

## Files

| File | Role |
|---|---|
| `index.html` | Markup and script order |
| `styles.css` | Theme tokens (light and dark), board frame, controls |
| `src/icons.js` | Drawing helpers and the icon library (`ICONS`) |
| `src/timeline.js` | Pure seekable timeline: what the board shows at any second (`Timeline.build`, `Timeline.at`) |
| `src/lint.js` | Pure per-scene lint: repairs ids and order, drops invalid elements, flags a scene for rewrite |
| `src/engine.js` | Pen, wobbly geometry, element builders (`buildEl`), reveal animation, board state |
| `src/sample.js` | Welcome board and built-in sample lesson |
| `src/player.js` | Scene model, speech and word timing, cue sync, playback controls, timeline |
| `src/generate.js` | The lesson prompt (`SPEC`), streaming JSON extractor, new lessons, follow-ups, event wiring |
| `src/providers.js` | Lesson and voice provider selection |
| `eval/critic.js` | Offline picture audit: screenshots every scene of saved lessons (optionally scored by a vision model) |
| `scripts/check.js` | Syntax check (`npm run check`) |

## Polish ideas (highest value first)

1. Layout checker: compute element bounding boxes per scene, nudge or drop overlaps and anything off the board. Overlap is the main failure in published research on AI explainer videos (TheoremExplainAgent, Code2Video).
2. Two-step generation: a quick outline call, then stream scenes using that outline.
3. Picture check: render the scene to an image, ask a vision model to flag overlaps, regenerate that scene once.
4. Better voice: swap browser speech for a neural TTS behind a toggle. Word timing then needs timestamps from that API.
5. Non-Latin languages: Caveat is Latin only, add a fallback font per language.
6. Export: record a lesson to video (MediaRecorder on a canvas copy) or to a replayable JSON file.
7. Save lessons, share a link, textbook or PDF grounding with page citations.

## Accounts and lesson sync (Supabase, optional)
1. In the Supabase SQL Editor run `supabase/001_wt_lessons.sql` (table `wt_lessons` with row-level security, so each user only sees their own lessons).
2. In `.env` set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (the publishable/anon key, never the service-role key).
3. In Supabase, Auth > URL Configuration, add your site URL (for local use `http://localhost:5173`) as Site URL and redirect URL.
Without those two variables the Library stays in the browser. The browser bundle is vendored in `vendor/supabase.js` (from `@supabase/supabase-js`, pinned in `package.json`); refresh it with `npm i` then copy `node_modules/@supabase/supabase-js/dist/umd/supabase.js`.

## Production
- On Vercel, import the GitHub repo and leave system environment variables enabled so the app accepts its Vercel URLs. Set `GEMINI_API_KEY` in Vercel's Environment Variables to enable lesson generation.
- `docker build -t whiteboard-teacher . && docker run -p 5173:5173 --env-file .env whiteboard-teacher`, or `node server.js` behind a TLS reverse proxy.
- Set `PUBLIC_HOST` to your domain (otherwise `/api` rejects it), `TRUST_PROXY=1` behind a proxy, `HSTS=1` once on HTTPS.
- Gate access or enforce a server-side spend limit before exposing a keyed instance to the public. The host check and per-IP rate limits still allow anonymous provider calls.
- Built in: CSP and security headers, gzip + ETag, per-IP rate limits on `/api/llm|tts|route`, `/healthz`, graceful shutdown.
- `npm run check` (syntax) and `npm run smoke` (starts the server and checks health, headers, gzip, host guard, rate limit).

## How a lesson is made
1. **Plan.** A quick call returns a goal, 6 to 9 beats (one idea each) and the key terms in the order they are introduced. The progress bar shows each scene's beat as a tooltip. Turn it off with `--no-plan` in the eval, or by skipping it when the provider is `demo`. Planning costs one extra model call before the first scene.
2. **Scenes**, written against the plan with pedagogy rules (one idea per scene, the same word for the same thing, signaling with `highlight` + `pulse`, about 6 elements on the board at most).
3. **Layout check** (`src/layout.js`, pure, tested). Every drawn element reports its real bounding box. Each scene is test-drawn invisibly first and checked for overlaps, off-board elements, text under 20 px and elements that are too close. Intentional overlaps are not flagged (a label inside its box or circle, an arrow ending at a shape, arrows crossing each other or a graph, nested shapes). Tier 1 nudges the later element. Tier 2 asks the model to fix only the offending elements, once per scene, never blocking playback; the fix lands on the next play. Open the app with `?debug=1` to see every box, with problems in red.
4. **Scene gate** (optional): while earlier scenes play, a scene is checked for "mentions what is drawn", "no undefined term" and "one idea", and regenerated once if it fails or the checker is unsure. It is on by default only with the Jev backend (it adds calls per scene); set `Decider.CONFIG.gate = true` to force it.

## Decisions (`src/decider.js`)
`Decider.decide(state, questions)` answers typed questions (`choice`, `score`, `yesno`) with `{answer, probabilities, confidence}` and a verdict: **act** above 0.85, **ask** from 0.6 to 0.85, **escalate** below 0.6 (TypeSafe's published starting values; one entry per use in `Decider.CONFIG.uses`).
- **Backend, one line:** `Decider.CONFIG.backend` = `'llm'` (the lesson provider, strict JSON), `'jev'` (TypeSafe Jev through `POST /api/decide`, key stays on the server) or `'auto'` (Jev when `TYPESAFE_API_KEY` is set).
- **Used for:** what an interruption means (clarify, simplify, example, go back to scene N, skip ahead, off topic; unsure means one short clarifying question), the topic type (process, maths, history, definition, comparison picks a prompt hint), the nearest real icon when the model invents a name, and the scene gate.
- It never judges whether science or maths is true. That stays with the strong model.
- **Logging and calibration:** in dev every decision is appended to `data/decisions.jsonl` (off when `NODE_ENV=production`). `npm run calibrate -- --template > labelled.jsonl`, fill in `label`, then `npm run calibrate -- labelled.jsonl` prints accuracy against confidence and suggests thresholds. The JEV-as-a-Judge paper suggests about 100 labelled examples; nobody has labelled any for this project yet.

## Check my understanding, and asking about a drawing
- **Check my understanding** (under the board, after the lesson): 2 to 3 questions. A wrong answer climbs a ladder: what to think about, then a specific hint, then (third miss) a contrasting worked example drawn on the board plus the explanation. A correct answer resets to the lightest help. Whether an answer addressed the question is judged by the decider's score question (not its length). Logic and tests: `src/tutor.js`, `test/tutor.test.js`.
- **Click any drawing** to ask about just that part: the question goes to the teacher with the element's id and label.

## Voice
- Browser voices work everywhere but give no reliable word timing (a timer fills in).
- **ElevenLabs** (set `ELEVENLABS_API_KEY`): per-character timestamps drive the drawing cues and caption highlighting. Voices come from your account (`GET /v2/voices`); `ELEVENLABS_VOICE_EN` and `ELEVENLABS_VOICE_HI` pick the voice by lesson language when the voice list is on **Auto** (Hindi lessons use the Hindi voice, everything else the English one). `ELEVENLABS_MODEL` defaults to `eleven_flash_v2_5`.
- Pause, resume and speed work with the audio element, and a jump or stop never leaves two voices playing.

## Library, export, share
- Lessons are saved in **IndexedDB** (the old localStorage library is migrated once) with the plan, and sync to Supabase when you sign in. Rename, search, undo a removal.
- **JSON** per lesson (importable). **PDF** per lesson: one page per scene with the finished board and the narration, written without libraries. **Video** (record button in the player): plays the lesson from the start while recording the board to WebM (MP4 where only that is supported). Browser voices cannot be captured, so a video recorded with one has no sound; cloud voices are recorded.
- Browser support: `canvas.captureStream` and `MediaRecorder` are listed by MDN as widely available (since January 2020 and April 2021). This was tested only in Chromium (Edge); the container and codec are picked at runtime with `MediaRecorder.isTypeSupported`. Safari and Firefox are untested.

## Languages and accessibility
- Hindi (Devanagari), Arabic and Urdu use their own fonts and are never split per letter (that breaks joining); right-to-left text is anchored, drawn and revealed from the right, and its caption flows right to left.
- Settings: **Motion** (system, reduced, full: reduced skips the pen and shows each drawing at once) and **Caption size**. Captions are on by default (CC button or C). Space and arrows control playback, F full screen, M mute, / jumps to the question box.

## Tests and evaluation
- `npm test` (layout checker, decider thresholds with fake backends, tutor ladder, calibration), `npm run check`, `npm run smoke`.
- `npm run eval` runs 10 topics (`eval/topics.json`) through the real pipeline in a headless browser (Node 22+, Edge or Chrome; set `EDGE` or `CHROME` for a custom path) and reports layout issues before and after each repair tier, time to first scene, scenes per lesson, parse failures and decisions. It saves the generated lessons to `test/fixtures/` and the numbers to `eval/results/<time>.json`. Free model tiers rate-limit: use `--delay 20` and `--provider`. `npm run eval:fixtures` re-checks the saved lessons offline.

## Computer science and DSA lessons
Ask for a data structure or an algorithm ("How does quicksort work?") and the lesson switches to a DSA teaching style, recognised instantly (no model call) from the question: an everyday intuition, the structure drawn with a ready-made element, **one small example traced step by step** (the structure is erased and redrawn each step with the compared cells highlighted and pointers such as `lo`, `mid`, `hi` or `i`, `j`, `head`), short pseudo-code with the current line marked, time and space complexity with the reason, an edge case, a recap.
- New board elements: `array` (cells, indices, highlighted cells, named pointers), `list` (linked list, optional two-way), `tree` (binary tree from a level-order list), `stack`, `queue`, `net` (a graph with optional weights and directions) and `code` (monospace, marked line). They are drawn like any other element, so reveal, layout checking and click-to-ask work on them.
- The binary search sample uses `arrayState` to animate the shrinking search range and moving probe on a persistent array. The derivative sample uses `graphSecant` to move a point along a curve and show the secant approaching the tangent.

## While the lesson is planned
A plan takes a few seconds, so the student gets: a **Did you know?** card (general and computer science facts, then three facts about the topic written by the model while the plan is made) and **a few quick questions** (how much they know, how they like to learn, and for computer science the language for code). The answers shape the scenes (depth, examples, code language), cost no extra waiting because they are only needed when scene writing starts (at most 8 extra seconds, and **Start now** skips it), and are remembered for next time.

## Models and keys
`GEMINI_MODEL` forces one model for every tier (now `gemini-3.5-flash-lite`: a plan in about 4 seconds and a first scene in about 7 to 12). A spare key for any provider, `<KEY>_2` (for example `GEMINI_API_KEY_2`), is used automatically when the first answers 429. ElevenLabs free plans cannot use library voices through the API (402 `paid_plan_required`); the server then remembers that and falls back to a voice the plan can use, and the app says so once.
