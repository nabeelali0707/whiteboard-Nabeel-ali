# TODO

## Setup
- [ ] Run `supabase/001_lesson_cache.sql` in the Supabase SQL editor (project efvaiaapthahcwpbbywj). The key in `.env` works; the table `wt_lesson_cache` does not exist yet, so lessons are not saved.

## Video first, extras on demand
- [ ] Generation should produce only the video (scenes). Stop building the study pack inside `orchestrateLessonGeneration` (server/orchestrator.ts). Generate notes, formulas, flashcards and quiz only when the user opens or clicks them (`/api/study-pack` already exists).
- [ ] Remove mid-lesson MCQ checkpoints (`CHECKPOINT_SPEC` in server/engineBridge.ts) from the generation prompt. Offer them on demand instead.
- [ ] Make generation faster: the topic router (server/decision.ts) is an extra model call before planning. Give it a short timeout and fall back to `heuristicFallbackRouting`.

## Don't box the model into the figure library
- [ ] The prompt only offers the routed figure modules, so topics outside them (e.g. "how an oil engine works") get poor or missing drawings. Always allow free-form drawing: `group` with custom paths (pistons, crankshaft, valves, cylinders), so the model can draw anything. Treat the library (flowchart, graph, table…) as shortcuts, not the only option.
- [ ] Raise the `group` part limit (24) and path command limit (72) if detailed machines need it.

## Placement grid (only the lesson maker sees it)
- [x] `at` accepts grid cells: columns A–L, rows 1–7 (`"D3"`, span `"B2:E5"`). Elements are sized to fit their span (public/engine/layout.js `cellRect`).
- [ ] Describe the grid in the generation prompt (server/engineBridge.ts CORE_SPEC): row 1 is the title, one element per span, one empty cell between neighbours.
- [ ] Repair prompt: list the cells already occupied by earlier `clear:false` scenes.
- [ ] Remove the visible 40px drafting grid from the board (src/components/WhiteboardStage.tsx) so viewers see a clean board.

## Layout bugs from the test screenshots (New folder/)
- [ ] Flowchart: node labels spill out of their boxes and onto neighbours (RAG scene 2). Size nodes from label length, wrap long labels to two lines (public/engine/figures.js flowchart).
- [ ] Table: column text overflows narrow cells (RAG scene 3). Width columns by their longest cell, and shrink the text to fit.
- [ ] Array: values like `-0.15` overflow their cells (RAG scene 4). Widen cells to fit the longest value.
- [ ] When no free spot is found, elements stack on top of each other (RAG scene 8). Shrink, or move the element to the next free grid span, instead of overlapping.
- [ ] Figure text renders too small when a figure is scaled down. Enlarge the figure so its smallest text is at least 20px.
- [ ] Long titles wrap onto two huge lines (Orthogonal Matrices scene 2). Shrink to one line first, and wrap only below size `m`.
- [ ] Graph basis-vector labels overlap the origin (Orthogonal Matrices scene 2). Offset point and vector labels away from the axes.
