import type { Express, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/server';
import { NodeStreamableHTTPServerTransport } from '@modelcontextprotocol/node';
import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from '@modelcontextprotocol/ext-apps/server';
import { z } from 'zod';
import { buildWidgetHtml, FONT_DOMAINS } from './widgetHtml.ts';
import { whiteboardGuide } from './guide.ts';
import { buildLesson, type Lesson } from './lesson.ts';

// bump the version when the widget changes: hosts cache the page by this address
export const WIDGET_URI = 'ui://whiteboard/player-v2.html';

const INSTRUCTIONS =
  'Whiteboard Teacher draws animated lessons inside the chat. Use it when a diagram would help the user understand what you are discussing. Call whiteboard_guide once to learn the scene format, then call draw_lesson.';

const sceneSchema = z.looseObject({
  say: z.string().describe('Caption: what the teacher says while drawing this scene.'),
  clear: z.boolean().optional().describe('true wipes the board first; false adds to what is there.'),
  draw: z.array(z.looseObject({ t: z.string() })).describe('Elements to draw, in order. See whiteboard_guide.'),
});

const drawLessonInput = z.object({
  title: z.string().describe('Short lesson title.'),
  topic: z.string().describe('What the user is trying to understand, in their own framing.'),
  level: z.string().optional().describe('For example: child, high school, university, professional.'),
  learner_context: z
    .object({
      knows: z.string().optional().describe('What the user has shown they already understand.'),
      confused_about: z.string().optional().describe('The specific point they are stuck on or got wrong.'),
      goal: z.string().optional().describe('Why they are learning it, such as an exam or a project.'),
    })
    .optional()
    .describe('Fill this from the conversation so far, then write the scenes for this learner.'),
  lang: z.string().optional().describe('Language code of the captions, such as en, ur, hi or ar.'),
  scenes: z.array(sceneSchema).min(1).max(10).describe('5 to 8 scenes that teach the topic.'),
});

function lessonAsText(l: Lesson): string {
  return `${l.title}\n\n${l.scenes.map((s, i) => `${i + 1}. ${s.say}`).join('\n')}`;
}

export function createWhiteboardMcpServer(): McpServer {
  const server = new McpServer({ name: 'whiteboard-teacher', version: '0.2.0' }, { instructions: INSTRUCTIONS });

  server.registerTool(
    'whiteboard_guide',
    {
      title: 'Read the whiteboard drawing guide',
      description:
        'Returns the scene format for draw_lesson: elements, placement grid, teaching rules and an example. Call it once per conversation before your first draw_lesson.',
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => ({ content: [{ type: 'text', text: whiteboardGuide() }] })
  );

  registerAppTool(
    server,
    'draw_lesson',
    {
      title: 'Draw a whiteboard lesson',
      description:
        'Shows an animated whiteboard lesson inline in the chat: diagrams are drawn step by step with captions. Use it when a visual explanation would help the user understand what you are discussing. You write the scenes yourself (call whiteboard_guide first). Base them on this conversation: fill learner_context with what the user already knows and what confused them, and teach to that.',
      inputSchema: drawLessonInput,
      annotations: { readOnlyHint: true, openWorldHint: false },
      _meta: { ui: { resourceUri: WIDGET_URI } },
    },
    async ({ title, lang, scenes }) => {
      const { lesson, problems, unusable } = buildLesson({ title, lang, scenes });
      if (unusable) {
        const why = problems.join('\n') || 'no drawable elements';
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: `The lesson could not be drawn. Check the format with whiteboard_guide, fix these and call draw_lesson again:\n${why}`,
            },
          ],
        };
      }
      const dropped = problems.length
        ? `\n\nSome elements were left out (do not redraw unless the lesson needs them):\n${problems.join('\n')}`
        : '';
      return {
        content: [
          {
            type: 'text',
            text: `The lesson is on the whiteboard and the user can see it, so do not repeat it in full.\n\n${lessonAsText(lesson)}${dropped}`,
          },
        ],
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
