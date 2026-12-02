# TODO

## Setup
- [x] Run `supabase/001_lesson_cache.sql` in the Supabase SQL editor (project efvaiaapthahcwpbbywj). The key in `.env` works; the table `wt_lesson_cache` does not exist yet, so lessons are not saved.

## Video first, extras on demand
- [x] Generation should produce only the video (scenes). Stop building the study pack inside `orchestrateLessonGeneration` (server/orchestrator.ts). Generate notes, formulas, flashcards and quiz only when the user opens or clicks them (`/api/study-pack` already exists).
- [x] Remove mid-lesson MCQ checkpoints (`CHECKPOINT_SPEC` in server/engineBridge.ts) from the generation prompt. Offer them on demand instead.
- [x] Make generation faster: the topic router (server/decision.ts) is an extra model call before planning. Give it a short timeout and fall back to `heuristicFallbackRouting`.

## Don't box the model into the figure library
- [x] The prompt only offers the routed figure modules, so topics outside them (e.g. "how an oil engine works") get poor or missing drawings. Always allow free-form drawing: `group` with custom paths (pistons, crankshaft, valves, cylinders), so the model can draw anything. Treat the library (flowchart, graph, table…) as shortcuts, not the only option.
- [x] Raise the `group` part limit (24) and path command limit (72) if detailed machines need it.

## Placement grid (only the lesson maker sees it)
- [x] `at` accepts grid cells: columns A–L, rows 1–7 (`"D3"`, span `"B2:E5"`). Elements are sized to fit their span (public/engine/layout.js `cellRect`).
- [x] Describe the grid in the generation prompt (server/engineBridge.ts CORE_SPEC): row 1 is the title, one element per span, one empty cell between neighbours.
- [x] Repair prompt: list the cells already occupied by earlier `clear:false` scenes.
- [x] Remove the visible 40px drafting grid from the board (src/components/WhiteboardStage.tsx) so viewers see a clean board.

## Layout bugs from the test screenshots (New folder/)
- [x] Flowchart: node labels spill out of their boxes and onto neighbours (RAG scene 2). Size nodes from label length, wrap long labels to two lines (public/engine/figures.js flowchart).
- [x] Table: column text overflows narrow cells (RAG scene 3). Width columns by their longest cell, and shrink the text to fit.
- [x] Array: values like `-0.15` overflow their cells (RAG scene 4). Widen cells to fit the longest value.
- [x] When no free spot is found, elements stack on top of each other (RAG scene 8). Shrink, or move the element to the next free grid span, instead of overlapping.
- [x] Figure text renders too small when a figure is scaled down. Enlarge the figure so its smallest text is at least 20px.
- [x] Long titles wrap onto two huge lines (Orthogonal Matrices scene 2). Shrink to one line first, and wrap only below size `m`.
- [x] Graph basis-vector labels overlap the origin (Orthogonal Matrices scene 2). Offset point and vector labels away from the axes.

## From ReasearchAnswers.txt (checked against the code, 2026-11-24)
Already done: scenes stream and playback starts on scene 1; ElevenLabs uses `/with-timestamps`; browser voice uses `onboundary`; scene calls use `responseSchema`; the plan is inlined in the lesson stream; the plotter has no `eval`/`new Function`.

Worth doing, cheapest first:
- [x] Fix locally before calling the model to repair: when lint finds overlap, try shrink → next free grid span → flip label side, and only send the scene back to the model if it is still broken. This means fewer repair calls, so it is faster and uses less quota (server/orchestrator.ts `repairSceneWithEngine`).
- [x] Label placement by candidates: try 8 anchors around each tag/pill target and pick the one with the least overlap. Shapes, lines and table cells count as obstacles (public/engine/engine.js tag placement).
- [x] Prompt prefix caching: put the fixed spec first and the topic last, so the Gemini implicit cache can hit (it needs a shared prefix of 4k+ tokens) (server/engineBridge.ts `buildServerLessonPrompt`).
- [x] Urdu narration: the default `eleven_flash_v2_5` reportedly lacks Urdu. Use `eleven_v3` (or the multilingual model) when lang=ur (server.ts TTS route). Verify on ElevenLabs' models page first.
- [x] Cache TTS audio by hash(text + voice) in Supabase storage. Replays and cached lessons then skip the TTS call.
- [x] Few-shot retrieval: save scenes that pass lint, then put the 2 nearest by topic into the prompt (pgvector). Do this after the cache table exists.
- [x] Narration coverage check in lint: every key term in `say` should have an element on the board.

Skipped: XGrammar/vLLM (we don't self-host), Napkin API (paid, not hand-drawn), Excalimate/Remotion (we already render in the browser), training SVG models (GPU), and a vision critic on every scene (doubles quota). The NotebookLM report mixes in old models (Claude 3.5, GPT-4o-mini), so I didn't use its pricing.

Follow-ups:
- [x] Run `supabase/002_tts_cache.sql` (TTS audio cache table).
- [ ] Check that `eleven_v3` works with `/with-timestamps`. Blocked: the ElevenLabs key is on the free plan (402 on library voices, and no own voices returned). Add your own voice or upgrade, and set ELEVENLABS_VOICE_EN.
- [ ] Prompt caching won't hit yet: the fixed prompt is about 1.4k tokens, and Gemini needs 4k+. Always sending all modules would make it hit, but every uncached call would cost more tokens.
- [ ] Tag "flip side" isn't done in the server-side geometry repair, which has no tag-side concept.
