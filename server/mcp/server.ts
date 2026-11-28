import type { Express, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { McpServer } from '@modelcontextprotocol/server';
import { NodeStreamableHTTPServerTransport } from '@modelcontextprotocol/node';
import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from '@modelcontextprotocol/ext-apps/server';
import { z } from 'zod';
import { buildWidgetHtml, FONT_DOMAINS } from './widgetHtml.ts';

export const WIDGET_URI = 'ui://whiteboard/player.html';

type Lesson = { title: string; scenes: Array<Record<string, unknown>> };

let sampleCache: Lesson | null = null;
/** Phase 0: the built-in sample lesson from public/engine/sample.js. */
function sampleLesson(): Lesson {
  if (sampleCache) return sampleCache;
  const ctx: Record<string, unknown> = {};
  vm.createContext(ctx);
  vm.runInContext(
    fs.readFileSync(path.join(process.cwd(), 'public/engine/sample.js'), 'utf8') + ';this.__s=SAMPLE;',
    ctx
  );
  const s = ctx.__s as Lesson;
  sampleCache = { title: s.title, scenes: s.scenes };
  return sampleCache;
}

function lessonAsText(l: Lesson): string {
  return `${l.title}\n\n${l.scenes.map((s, i) => `${i + 1}. ${String(s.say || '')}`).join('\n')}`;
}

export function createWhiteboardMcpServer(): McpServer {
  const server = new McpServer({ name: 'whiteboard-teacher', version: '0.1.0' });

  registerAppTool(
    server,
    'draw_lesson',
    {
      title: 'Draw a whiteboard lesson',
      description:
        'Shows an animated whiteboard lesson inline in the chat: the teacher draws diagrams step by step while captions explain each step. Use it when a visual explanation would help the user understand a concept. (Preview build: always draws the sample lesson about how an electric motor works.)',
      inputSchema: z.object({
        topic: z.string().describe('What the user is trying to understand, in their own framing.').optional(),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
      _meta: { ui: { resourceUri: WIDGET_URI } },
    },
    async () => {
      const lesson = sampleLesson();
      return {
        content: [{ type: 'text', text: `Drew the lesson on the whiteboard.\n\n${lessonAsText(lesson)}` }],
        structuredContent: lesson,
      };
    }
  );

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
