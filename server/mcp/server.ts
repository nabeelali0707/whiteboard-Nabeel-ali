import type { Express, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/server';
import { NodeStreamableHTTPServerTransport } from '@modelcontextprotocol/node';
import { registerAppResource, RESOURCE_MIME_TYPE } from '@modelcontextprotocol/ext-apps/server';
import { buildWidgetHtml, FONT_DOMAINS } from './widgetHtml.ts';
import { registerWhiteboardTools } from './tools.ts';

// bump the version when the widget changes: hosts cache the page by this address
export const WIDGET_URI = 'ui://whiteboard/player-v3.html';

const INSTRUCTIONS =
  'Whiteboard Teacher draws animated lessons inside the chat. Use it when a diagram would help the user understand what you are discussing. Call whiteboard_guide once to learn the scene format, then draw_lesson. Use continue_lesson for follow-up questions about a board, and quiz_me to check understanding.';

export function createWhiteboardMcpServer(): McpServer {
  const server = new McpServer({ name: 'whiteboard-teacher', version: '0.3.0' }, { instructions: INSTRUCTIONS });
  registerWhiteboardTools(server, WIDGET_URI);

  registerAppResource(server, 'Whiteboard player', WIDGET_URI, { description: 'Animated whiteboard lesson player' }, async () => ({
    contents: [
      {
        uri: WIDGET_URI,
        mimeType: RESOURCE_MIME_TYPE,
        text: buildWidgetHtml(),
        _meta: { ui: { csp: { resourceDomains: FONT_DOMAINS }, prefersBorder: false } },
      },
    ],
  }));

  return server;
}

/** Mounts the MCP endpoint (Streamable HTTP, stateless: one server + transport per request). */
export function mountMcp(app: Express, route = '/mcp') {
  app.post(route, async (req: Request, res: Response) => {
    const server = createWhiteboardMcpServer();
    const transport = new NodeStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => {
      void transport.close();
      void server.close();
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      console.error('[mcp] request failed:', err);
      if (!res.headersSent) {
        res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'Internal server error' }, id: null });
      }
    }
  });
  // stateless server: no SSE stream or session to end
  const notAllowed = (_req: Request, res: Response) =>
    res.status(405).json({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed.' }, id: null });
  app.get(route, notAllowed);
  app.delete(route, notAllowed);
  // dev-only fake chat host that drives the widget through the real MCP Apps protocol
  if (process.env.NODE_ENV !== 'production') {
    app.get(`${route}/test-host`, (_req, res) => {
      const js = path.join(process.cwd(), 'widget/dist/test-host.js');
      if (!fs.existsSync(js)) {
        res.status(500).send('run `bun run build:widget` first');
        return;
      }
      res.type('html').send(`<!doctype html><meta charset="utf-8"><title>MCP Apps test host</title>
<body style="font-family:system-ui;margin:16px;max-width:900px">
<h3>MCP Apps test host</h3>
<iframe id="view" sandbox="allow-scripts" style="width:100%;height:560px;border:1px dashed #999"></iframe>
<pre id="log" style="background:#f4f4f4;padding:8px;font-size:12px"></pre>
<script>${fs.readFileSync(js, 'utf8').replace(/<\/script/gi, '<\\/script')}</script></body>`);
    });
  }
  // standalone preview of the widget in a normal browser: /mcp/widget?demo
  app.get(`${route}/widget`, (_req, res) => {
    try {
      res.type('html').send(buildWidgetHtml());
    } catch (err) {
      res.status(500).send(err instanceof Error ? err.message : 'widget build failed');
    }
  });
}
