# Gemini free-tier optimization plan

Goal: use fewer Gemini requests and tokens per lesson, so the free tier's per-minute and per-day limits are not hit, and make lessons start drawing sooner.

Check the current free-tier limits for each model at https://aistudio.google.com (Rate limits page). They change often, and every request counts against them, even a failed or retried one.

## 1. Where requests go today

| Step | Code | Model calls | Notes |
|---|---|---|---|
| Topic router | `server/decision.ts` `routeTopicWithDecisionEngine` | 1 (`gemini-decision-1`) | Runs before planning. It times out after 4 s, but the request still counts. |
| Plan | `server/orchestrator.ts` `orchestrateLessonGeneration` step 1 | 1 | Separate round trip before any scene is written. |
| Lesson scenes | same, step 2 | 1 (streamed) | Prompt is about 7.3k characters (about 1.8k tokens) and is rebuilt the same way for every lesson. |
| Scene repair | same, `needsModelRepair` | 0 to 1 **per scene** | A lesson with 12 scenes can make 12 extra calls. Repairs also run inside the scene queue, so they hold back later scenes. |
| Study pack | `/api/study-pack`, `fetchStudyPack` in `src/components/StudioPage.tsx` | 1 per section click | Notes, formulas, cards and quiz are each a separate call. Each call resends the whole transcript. |
| Follow-up question | `/api/llm` from StudioPage | 1 | |
| Scene variation | `/api/regenerate-scene` | 1 | |
| Retries | `withRetry` + model fallback | up to 5 retries × 2 models | Treats 429 (quota) as retryable, so up to 10 requests can be spent on a call that is already over quota. |
| Lesson cache | `server/cache.ts` (Supabase) | — | Supabase is not configured, so the cache never hits and the same topic is regenerated every time. |

**Today, one new lesson costs 3 calls at best, and 15 or more at worst** (router + plan + lesson + up to 12 repairs). Retries add more on top.

## 2. Fixes, most savings first

### P0: quick wins (no change to lesson quality)

1. **Local lesson cache when Supabase is off.**
   - Add an in-memory LRU cache plus a JSON file under `.cache/lessons/`, used from `server/cache.ts` `getCachedLesson` and `setCachedLesson` whenever `config()` returns null.
   - Key: the existing `buildLessonCacheKey`.
   - Saves 100% of calls for repeated topics, and a cached lesson starts instantly.
2. **Check the browser library before calling the server.**
   - In `StudioPage` generate, if a saved lesson has the same normalized topic, grade and language, open it.
   - Add a "Regenerate" button that sends `bypassCache: true`.
3. **Stop retrying quota errors.**
   - In `isTransientError`, treat 429 / `RESOURCE_EXHAUSTED` as non-retryable.
   - If the error carries `retryDelay` or `Retry-After`, wait that long once.
   - Never switch models on a 429, because the switch uses up the second model's quota too.
   - Retry 5xx at most 3 times.
   - Stops 4 to 9 wasted requests on each over-quota call.
4. **Skip the router call.**
   - Use `heuristicFallbackRouting` by default (`decisionEngine: 'heuristic'`).
   - The free-form drawing prompt now covers topics the router used to gate, so routing accuracy matters much less.
   - Saves 1 call per lesson and about 0.5 to 4 s before planning starts.
5. **Cap model repairs at one batch per lesson.**
   - Use only the engine's own repair (`repairSceneWithEngine`) while streaming, and emit the scene right away.
   - After the stream ends, send one repair prompt with every scene that is still broken, and replace those scenes in place.
   - Saves 0 to 11 calls per lesson, and repairs stop delaying later scenes.

### P1: fewer calls per lesson

6. **Merge the plan and lesson calls into one.**
   - Ask the lesson prompt to emit a plan line first (`{"plan":{...}}`), then the scenes.
   - The orchestrator already parses JSON line by line, so it can pick up the plan line.
   - Saves 1 call and one full round trip (often 2 to 5 s) before the first scene.
7. **Build the whole study pack in one call, once.**
   - When the user first opens any companion tab, request all four sections together.
   - Store the pack on the lesson in IndexedDB and in the server cache, so later tabs make no call.
   - Send the plan, terms and a trimmed transcript (no more than 1.5k characters), not every scene.
   - Saves up to 3 calls per lesson.
8. **Coalesce identical in-flight requests.**
   - Keep a server map from cache key to a running promise, so a double click or a second tab shares one generation.
9. **Server-side request limiter.**
   - Add a token bucket in `streamModelText`, sized just under the free-tier limit for each model.
   - Queue requests rather than sending ones that will come back 429, and show "Waiting for model slot…" in the status bar.

### P2: fewer tokens per call

10. **Smaller prompts.**
    - Send figure-module specs only when the router picked that module (this already happens), and shorten the examples in `CORE_SPEC`.
    - Target a lesson prompt under 5k characters.
    - Measure with a script that prints `buildServerLessonPrompt` length for 5 sample topics.
11. **Static prefix first, for implicit caching.**
    - Keep the fixed spec text at the start of the prompt and put topic, plan and grade at the end.
    - Gemini can then reuse the cached prefix where it supports implicit caching.
    - Check `usageMetadata.cachedContentTokenCount` on responses to confirm it works on the free tier.
12. **Lower thinking levels.**
    - Plan, repair and study pack: use `gemini-3.1-flash-lite` with `MINIMAL` thinking.
    - Lesson writer: use `LOW`, not `MEDIUM`, for the `default` tier.
    - Thinking tokens count toward the limits and add latency.
13. **Cap output.**
    - Set `maxOutputTokens` for each call type: plan about 600, study pack about 1.5k, repair about 800.

### P3: latency the user can feel

14. **Start playback on the first scene** while the rest streams, instead of waiting for `done`.
15. **Show cached and curated lessons first.**
    - Suggest the closest saved or curated lesson while a new one generates.
16. **Pre-warm.**
    - When the user types a known starter prompt, fetch the cached lesson in the background (cache read only, no model call).

## 3. Expected result

| | Today | After P0 | After P0 + P1 |
|---|---|---|---|
| Calls for a new lesson | 3 to 15+ | 2 to 3 | **1 to 2** |
| Calls for a repeated topic | 3 to 15+ | **0** | 0 |
| Study pack calls | up to 4 | up to 4 | **1** |
| Wasted calls per 429 | up to 9 | 0 | 0 |
| Time to first scene | router + plan + first scene | plan + first scene | **first scene only** |

## 4. Order of work (one commit each)

1. Local cache fallback (`server/cache.ts`) and a test in `server/cache.test.ts`.
2. 429 handling and retry cap (`server/orchestrator.ts` `isTransientError`, `withRetry`, Gemini fallback).
3. Heuristic routing by default (`server/decision.ts`, Settings default).
4. Batched end-of-stream repair (`orchestrateLessonGeneration`).
5. Merged plan and lesson prompt (`server/engineBridge.ts`, orchestrator).
6. One-shot study pack, cached (`StudioPage.fetchStudyPack`, `/api/study-pack`, `generateStudyPackServer`).
7. In-flight dedupe and token-bucket limiter (`server/orchestrator.ts`).
8. Prompt trim, thinking levels, `maxOutputTokens`.
9. Client: saved-lesson lookup and early playback (`StudioPage`).

## 5. How to measure

- Log one line per model call: `{step, model, promptChars, outputChars, ms, status, cachedTokens}`, from `streamModelText` and `generateStudyPackServer`.
- Before and after each step, generate the same 5 topics and record total calls, total tokens and time to first scene. The topics are "how an oil engine works", "RAG", "orthogonal matrices", "photosynthesis" and "binary search".
- A step is done when the call count drops as the table above predicts, and lesson quality stays the same on the 5 topics.

## 6. Status

| Step | State |
|---|---|
| 1. Local lesson cache (disk + memory) | Done, tested |
| 2. No retries on 429, one short wait, no model switch | Done, tested |
| 3. Heuristic router by default (`WT_AI_ROUTER=1` to opt in) | Done |
| 4. One batched repair call after streaming (`scene_update` event) | Done |
| 5. Plan merged into the lesson call (`WT_SEPARATE_PLAN=1` restores old flow) | Done |
| 6. Study pack: one call for all sections, reused | Done |
| 7. Request limiter (`WT_GEMINI_RPM`, default 10) and in-flight sharing | Done, tested |
| 8. Prompt trim, thinking levels, output caps | Partly: study-pack transcript trimmed, output capped. Prompt/thinking-level tuning still open |
| 9. Client: saved-lesson lookup, early playback | Not started (playback already starts on the first scene) |

**Measured on "how an oil engine works" (Gemini, real call):**
- Fresh lesson: **1 model call**, 8 scenes, first scene after about 18 s total stream (was at least 3 calls).
- Same topic again: **0 model calls**, answered in about 150 ms from the local cache.
- Per-call usage is logged by the server as `[gemini] {model, tier, promptChars, outputChars, ms, cachedTokens}`.
