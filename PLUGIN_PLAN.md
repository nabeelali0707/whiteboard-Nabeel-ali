# Whiteboard Teacher inside ChatGPT and Claude: audit and plan

Status: **approved; phases 1 and 2 built, awaiting testing in the hosts** on branch `feature/mcp-app`. See the status tables at the end.

## 1. The idea, in one paragraph

People already learn by chatting with ChatGPT or Claude. They should not have to leave the chat to get a visual lesson. When the user is learning something, the assistant calls our app. The app draws an animated whiteboard lesson right inside the conversation, built from what the user has been discussing. The user can click parts of the drawing to ask about them, take a quick quiz, and keep going in the same chat. The website stays as the full studio for saved lessons, the library and longer sessions.

## 2. Audit: is this a good idea?

**Yes, and the timing is right.** Both ChatGPT and Claude now support the same open standard for this: **MCP Apps**. It is an official extension of the Model Context Protocol (MCP), live since January 2026. With it, a tool on an MCP server can return an interactive HTML page that the chat app shows inline in a sandboxed frame. ChatGPT's Apps SDK is built on the same standard, so **one server works in both**.

### What is strong
- **It meets learners where they already are.** There's no new website to remember, and the lesson appears exactly when the question comes up.
- **We already have the hard part.** The engine in `public/engine/` already does drawing, layout, overlap repair and the timeline. It runs in any browser page, so it can run inside the chat's frame. The server already has `repairSceneWithEngine`, which validates and fixes scene JSON.
- **It fixes the free-tier problem.** Inside ChatGPT or Claude, **the chat's own model can write the lesson**. Our server only checks and draws it. That means zero Gemini calls per lesson, no daily quota, and no API bill. This is the biggest win of the whole idea (details in section 4).

### What needs correcting in the idea
1. **"It reads the previous context":** an app **cannot read the chat history**. Neither ChatGPT nor Claude gives tools access to the conversation, which is deliberate for privacy. What actually happens is better: the **chat model** already knows the context, so it passes what matters into our tool. That covers the topic, what the user already understands, where they got confused, their level and the goal. We design the tool's inputs so the model fills these in. The result feels like "it read my chat", without us ever seeing the whole chat.
2. **"Plugin":** ChatGPT calls these **apps** (plugins were retired in 2024), and Claude calls them **connectors**. Both are just an MCP server we host.
3. **"We need MCP":** correct. MCP is the only way in for both. MCP Apps is the part that lets us show the whiteboard and not just text.

### Real risks (and how we handle them)

| Risk | Impact | Mitigation |
|---|---|---|
| The chat model writes poor scene JSON | Broken or overlapping drawings | The same engine repair we already run, a compact grammar, a few-shot example, and the validator returning precise errors so the model retries once |
| Sandbox limits in the chat frame | Fonts, audio or network blocked | Declare the font domains in the app's CSP metadata, or bundle the fonts. Captions-first narration, with voice only where the host allows audio |
| Hosting is required | ChatGPT and claude.ai only talk to a public HTTPS server | Deploy the existing Express server (Render, Railway, Fly or Cloud Run). Claude Desktop can use it locally during development |
| Store review | A public listing needs review, a privacy policy and support contact | Start in **developer mode** (both hosts allow private use), and submit once it's stable |
| Different hosts behave a little differently | A widget that works in one breaks in the other | Build to the MCP Apps standard only. Use ChatGPT's `window.openai` extras only where the standard doesn't cover something |
| Big tool inputs | Very long lessons may be cut off | Cap at 6 to 8 scenes per call. Use "continue" calls that append scenes to the same board |

## 3. How it works

```
User chats in ChatGPT / Claude ("I still don't get how a diesel engine ignites fuel")
        │
        ▼
Chat model decides a visual helps → calls our tool `draw_lesson`
   with: topic, level, what the learner already knows, the confusion, and the scenes it wrote
        │
        ▼
Our MCP server (this repo's Express server + an MCP endpoint)
   • validates and repairs every scene with the existing engine (repairSceneWithEngine)
   • returns: the cleaned scenes (structured data), a short text summary for the model,
     and a link to the whiteboard widget (ui:// resource)
        │
        ▼
The chat app renders our whiteboard widget inline (sandboxed iframe)
   • plays the lesson stroke by stroke with captions (the same engine as the website)
   • click any part of the drawing → posts "Explain the <part> in more detail" back into the chat
   • "Quiz me" → the model asks questions; the answers come back to the model
        │
        ▼
The conversation continues. The next call can add scenes to the same board.
```

## 4. Who writes the lesson? (decision needed)

| | **A. The chat model writes it (recommended)** | B. Our server writes it with Gemini (as today) |
|---|---|---|
| Cost per lesson | **0** (the user's own ChatGPT or Claude does the work) | 1+ Gemini calls, limited by the free tier |
| Uses the chat context | **Fully**: the model already knows the conversation | Only what the model passes to us |
| Speed | Lesson starts as soon as the model finishes writing | Extra round trip to Gemini |
| Quality risk | Depends on the host model. Strong models do well, and our validator catches the rest | Our prompts, our control |
| Works with no API key on our side | **Yes** | No |

**Recommendation:** A as the default. Keep B as an optional fallback tool (`generate_lesson`) for hosts or models that do badly at writing scenes.

## 5. The MCP server: tools and widget

All tools live on one MCP server at `/mcp` (Streamable HTTP), added to the existing `server.ts`.

| Tool | Who calls it | What it does | Shows the widget? |
|---|---|---|---|
| `whiteboard_guide` | Model, once per chat | Returns the compact scene grammar (elements, grid A–L × 1–7, rules, one example), so the model knows how to write scenes. Read-only. | No |
| `draw_lesson` | Model | Inputs: `topic`, `level`, `learner_context` (`knows`, `confused_about`, `goal`), `title`, `scenes[]`. Validates and repairs scenes, returns the cleaned lesson plus errors it couldn't fix. | **Yes** |
| `continue_lesson` | Model | Adds scenes to the board already on screen (for follow-up questions), keeping earlier drawings | **Yes** (updates) |
| `quiz_me` | Model | Shows 3 to 5 multiple-choice questions in the widget. The user's answers go back to the model, so it knows what to reteach | **Yes** |
| `generate_lesson` (optional, B) | Model | Today's Gemini pipeline: the server writes the lesson from a topic plus context | **Yes** |
| `save_lesson` (phase 3) | Model / widget | Saves to the user's library so it opens on the website too | No |

**Widget** (`ui://whiteboard/player.html`): one self-contained HTML page. It holds the engine files (`engine.js`, `layout.js`, `figures.js`, `icons.js`, `timeline.js`) and a small player with play/pause, scene stepper and captions. It is built with the existing Vite setup as a single-file bundle.
- **Data in:** the cleaned scenes from the tool result.
- **Clicks out:** these go back into the chat through the MCP Apps message API. An example is "Explain the piston in more detail".
- **Height:** the widget reports its height, and offers fullscreen where the host supports it.

**Text fallback:** every tool also returns a short plain-text version of the lesson, so hosts or modes without widgets still get something useful (required by the spec's best practice).

## 6. Memory across chats (phase 3, optional)

Both ChatGPT and Claude have their own memory, so the MVP needs none. Later, with sign-in (OAuth on the MCP server), we can keep a **learner profile**: topics studied, quiz scores and weak spots. We'd store it in the existing Supabase setup, and the website library would show the same lessons. This adds accounts, a privacy policy and data deletion, so it waits until the core works.

## 7. Plan, in phases

Each phase ends in something that runs, and each step is one commit.

### Phase 0: Spike (prove it works in both hosts)
1. Add `@modelcontextprotocol/sdk` and the MCP Apps helper package. Mount an `/mcp` endpoint on the existing Express server.
2. Add one tool, `draw_lesson`, that returns a **hard-coded** sample lesson (`public/engine/sample.js`) and the widget.
3. Build the widget: engine plus the minimal player, bundled into one HTML file, with fonts allowed in its CSP.
4. Test locally in **Claude Desktop** (local connector). Then test through a tunnel (`cloudflared` or `ngrok`) in **ChatGPT developer mode** and as a **claude.ai custom connector**.

**Done when:** the sample lesson plays inside both chats.

### Phase 1: MVP (real lessons written by the chat model)
5. `whiteboard_guide` tool with the compact grammar (taken from `CORE_SPEC`, trimmed for host models).
6. `draw_lesson` takes model-written scenes. It runs `repairSceneWithEngine` on each one and returns the cleaned scenes, fix notes and remaining errors, so the model can retry once.
7. Write the tool descriptions so the model fills `learner_context` from the conversation (this is how it "reads the context").
8. Player: play/pause, next/previous scene, captions, replay, fullscreen.
9. Test with 5 topics in both hosts: oil engine, RAG, a graph of y = x², photosynthesis and binary search.

**Done when:** a lesson that fits the conversation appears inline, with no overlaps, at zero Gemini cost.

### Phase 2: Interactive learning
10. Click a drawn part, and the widget sends "explain this part" into the chat.
11. `continue_lesson` adds scenes to the same board.
12. `quiz_me` widget, with answers reported back to the model.
13. Optional `generate_lesson` (the Gemini fallback) for weak host models.

### Phase 3: Accounts, memory, website link
14. OAuth on the MCP server, a learner profile and `save_lesson` (Supabase).
15. "Open in full studio" link from the widget to the website with the same lesson.

### Phase 4: Launch
16. Deploy to a public HTTPS host.
17. Privacy policy, terms and support page.
18. Submit to the ChatGPT app directory and the Claude connectors directory.

## 8. Code layout

```
server.ts                 + mount /mcp
server/mcp/
  server.ts               MCP server: tools, widget resource registration
  tools.ts                draw_lesson, continue_lesson, quiz_me, whiteboard_guide
  guide.ts                compact scene grammar for host models
widget/
  player.html / player.ts the in-chat whiteboard player (bundled to one file)
public/engine/            reused as-is (the website and the widget share it)
```

The website keeps working unchanged.

## 9. Decisions for you before I start

1. **Who writes lessons:** A, the chat model (recommended, free), or B, our Gemini pipeline, or A with B as fallback?
2. **First host to test:** Claude Desktop first (works locally, no hosting needed), then ChatGPT? Or ChatGPT first?
3. **Hosting for the public server** (needed for ChatGPT and claude.ai): Render, Railway, Fly, Cloud Run, or your choice?
4. **Accounts and memory:** keep them out of the MVP (recommended), or include them from the start?
5. **Voice narration** in the widget: captions only for now (recommended), or try audio too?

## 10. Notes from checking this environment

- Your Claude Code setup has an MCP server named `whiteboard` configured, but it failed to connect this session. If that's an earlier attempt at this idea, tell me where its code is and I'll build on it rather than start over.

## Sources
- [MCP Apps announcement (Jan 26, 2026)](https://blog.modelcontextprotocol.io/posts/2026-01-26-mcp-apps/)
- [MCP Apps proposal, SEP-1865](https://modelcontextprotocol.io/community/seps/1865-mcp-apps-interactive-user-interfaces-for-mcp)
- [MCP Apps docs](https://modelcontextprotocol.io/docs/extensions/apps)
- [MCP Apps in ChatGPT](https://developers.openai.com/apps-sdk/mcp-apps-in-chatgpt)
- [ChatGPT Apps SDK reference](https://developers.openai.com/apps-sdk/reference)
- [OpenAI Apps SDK examples](https://github.com/openai/openai-apps-sdk-examples)
- [Introducing apps in ChatGPT](https://openai.com/index/introducing-apps-in-chatgpt/)

## Phase 0 status

| Step | State |
|---|---|
| 1. MCP endpoint `/mcp` on the Express server (Streamable HTTP, stateless) | Done |
| 2. `draw_lesson` tool returning the sample lesson + widget (`ui://whiteboard/player.html`) | Done |
| 3. Widget: engine + player in one HTML page, fonts allowed by CSP, auto-resize | Done |
| 3b. Local test host (`/mcp/test-host`) using the official `app-bridge`, the same protocol ChatGPT and Claude use | Done: the lesson plays in a sandboxed iframe |
| 4. Test inside the real ChatGPT and Claude | ChatGPT: connected and rendered. Claude: not tried yet |

### How to try it locally
1. `bun run build:widget` (bundles the player and the test host)
2. `bun run dev` (or `PORT=3100 bun run dev`)
3. Open `http://localhost:3000/mcp/test-host`: a fake chat host calls `draw_lesson` and shows the widget
4. `http://localhost:3000/mcp/widget?demo` shows the widget alone with the sample lesson

### How to try it in ChatGPT / Claude
Both need the server on a public HTTPS URL. Run the MCP-only server (`bun run mcp`, port 3200), which exposes just `/mcp` and the widget page,
not the website or Gemini endpoints. Then tunnel only that port (`cloudflared tunnel --url http://127.0.0.1:3200`).
- **ChatGPT:** Settings → Apps → Advanced → Developer mode on → Create app → paste `https://<tunnel>/mcp`.
- **Claude (claude.ai or Desktop):** Settings → Connectors → Add custom connector → paste `https://<tunnel>/mcp`.
- After the server changes, **refresh** the app in ChatGPT / Claude so it reloads the tool list.
- Then, in a new chat, ask about something and add "show me on the whiteboard".

## Phase 1 status

| Step | State |
|---|---|
| 5. `whiteboard_guide` tool with the scene grammar | Done |
| 6. `draw_lesson` takes model-written scenes, repairs them, reports what it dropped (no model calls on our side) | Done |
| 7. Descriptions ask the model to fill `learner_context` from the conversation | Done; whether the model really does is untested |
| 8. Player: play/pause, back/next, captions, replay, fullscreen | Done; fullscreen only testable in a real host |
| 9. Five topics | Rendered locally from hand-written scenes (`widget/fixtures.ts`). **Not yet tested with scenes written by ChatGPT or Claude** |

Local check of one topic: `/mcp/test-host?topic=engine|rag|parabola|photosynthesis|binary` on the dev server.

## Phase 2 status

| Step | State |
|---|---|
| 10. Click a drawing to ask about it | Done: a button appears, and the message is sent only when pressed |
| 11. `continue_lesson` | Done. Boards live in memory for 6 hours. A host shows the continued board as a new widget |
| 12. `quiz_me` with results sent back | Done |
| 13. `generate_lesson` (Gemini fallback) | **Not built.** Wait to see whether host models write good scenes. The server has no sign-in, so it would let anyone spend the Gemini quota |

All tested in the local test host only (`?topic=quiz`, `?topic=continue`).

## Phase 3 and 4

- Phase 3 (accounts, learner profile, Supabase) is not started: it needs a sign-in provider and a Supabase project.
- Phase 4 is prepared but not done: see `DEPLOY.md` and the draft `PRIVACY.md`.
