# Deploying the MCP server

ChatGPT and Claude need one permanent HTTPS address. Only the MCP server has to be deployed: it
serves `/mcp`, calls no AI model and needs **no API key or environment secrets**.

## With Docker (Render, Railway, Fly, Cloud Run and similar)

1. Create a new web service from this repository and branch. The host should detect the `Dockerfile`.
2. The server listens on `PORT` (default 3200). Most hosts set `PORT` themselves.
3. Health check path: `/healthz`.
4. Run **one instance**. Boards for `continue_lesson` are kept in that process's memory.
5. Add `https://<your-host>/mcp` as the connector in ChatGPT and Claude, with no authentication.

## Without Docker

```
bun install
bun run build:widget
MCP_HOST=0.0.0.0 bun run mcp
```

## Known limits

- No sign-in and no rate limit. Anyone with the address can use the tools. Nothing they can do spends
  money or reads anyone's data, but they can use the server's CPU and memory.
- A restart or redeploy forgets the boards, so `continue_lesson` asks the model to draw a new one.
- Free hosting plans often sleep when idle, which makes the first request slow.

## Before submitting to the ChatGPT or Claude directories

- [ ] Add a support contact to `PRIVACY.md` and publish it at a public URL
- [ ] Terms of use and a support page
- [ ] Rate limiting
- [ ] Test the full flow in both hosts
