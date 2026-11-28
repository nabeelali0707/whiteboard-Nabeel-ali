// MCP-only server: just /mcp and the widget page, none of the website or Gemini endpoints.
// This is the one to put behind a public tunnel or to deploy for ChatGPT / Claude.
//   bun run mcp            (PORT / MCP_PORT, default 3200, bound to 127.0.0.1)
import express from 'express';
import { mountMcp } from './server.ts';

process.env.NODE_ENV = 'production'; // keeps the dev-only test host off this server

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
mountMcp(app);
app.get('/healthz', (_req, res) => void res.send('ok'));

const port = Number(process.env.MCP_PORT || process.env.PORT || 3200);
const host = process.env.MCP_HOST || '127.0.0.1';
app.listen(port, host, () => console.log(`Whiteboard MCP server on http://${host}:${port}/mcp`));
