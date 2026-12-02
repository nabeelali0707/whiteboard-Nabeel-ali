// The tools the chat model can call. None of them calls a model: the chat's own model writes the
// lessons and quizzes, and we check and draw them.
import type { McpServer } from '@modelcontextprotocol/server';
import { registerAppTool } from '@modelcontextprotocol/ext-apps/server';
import { z } from 'zod';
import { whiteboardGuide } from './guide.ts';
import { buildLesson, type Lesson } from './lesson.ts';
import { BoardStore } from './store.ts';

/** Scenes one board may hold across draw_lesson and every continue_lesson. */
const MAX_BOARD_SCENES = 30;
/** Size of the scenes one board may hold, so stored boards cannot exhaust a public server's memory. */
const MAX_BOARD_CHARS = 60_000;

const boards = new BoardStore();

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

const continueInput = z.object({
  lesson_id: z.string().describe('The lesson_id from the draw_lesson or continue_lesson result.'),
  scenes: z.array(sceneSchema).min(1).max(8).describe('Only the new scenes. Start with "clear":true unless you are adding to the last drawing.'),
});

const quizInput = z.object({
  title: z.string().describe('Short quiz title.'),
  questions: z
    .array(
      z.object({
        question: z.string(),
        options: z.array(z.string()).min(2).max(4),
        correctIndex: z.number().int().min(0).describe('0-based index of the right option.'),
        explanation: z.string().describe('One sentence on why it is right, shown after answering.'),
      })
    )
    .min(1)
    .max(5)
    .describe('3 to 5 questions that check the ideas just taught, especially what the user found confusing.'),
});

function lessonAsText(l: Lesson, from = 0): string {
  return `${l.title}\n\n${l.scenes
    .slice(from)
    .map((s, i) => `${from + i + 1}. ${s.say}`)
    .join('\n')}`;
}

const fail = (text: string) => ({ isError: true, content: [{ type: 'text' as const, text }] });

/** Checks the scenes, remembers the board and describes the result to the model. */
function showBoard(input: { title: string; lang?: string; scenes: Array<Record<string, unknown>> }, startAt: number, id?: string) {
  if (JSON.stringify(input.scenes).length > MAX_BOARD_CHARS) {
    return fail('That lesson is too large. Use fewer, simpler scenes (draw_lesson starts a fresh board).');
  }
  const { lesson, problems, unusable } = buildLesson(input, { from: startAt, max: MAX_BOARD_SCENES });
  if (unusable) {
    const why = problems.join('\n') || 'no drawable elements';
    return fail(`The lesson could not be drawn. Check the format with whiteboard_guide, fix these and call the tool again:\n${why}`);
  }
  const lessonId = boards.save({ title: lesson.title, lang: lesson.lang, scenes: input.scenes }, id);
  const dropped = problems.length
    ? `\n\nSome elements were left out (do not redraw unless the lesson needs them):\n${problems.join('\n')}`
    : '';
  return {
    content: [
      {
        type: 'text' as const,
        text: `The lesson is on the whiteboard and the user can see it, so do not repeat it in full.\nlesson_id: ${lessonId} (pass it to continue_lesson to add to this board)\n\n${lessonAsText(lesson, startAt)}${dropped}`,
      },
    ],
    structuredContent: { kind: 'lesson', ...lesson, lessonId, startAt },
  };
}

export function registerWhiteboardTools(server: McpServer, widgetUri: string) {
  const showsWidget = { annotations: { readOnlyHint: true, openWorldHint: false }, _meta: { ui: { resourceUri: widgetUri } } };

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
      ...showsWidget,
    },
    async ({ title, lang, scenes }) => showBoard({ title, lang, scenes }, 0)
  );

  registerAppTool(
    server,
    'continue_lesson',
    {
      title: 'Add to the whiteboard lesson',
      description:
        'Adds scenes to a whiteboard lesson you already drew, for a follow-up question such as "explain that part". The earlier scenes stay available to the user. Send only the new scenes.',
      inputSchema: continueInput,
      ...showsWidget,
    },
    async ({ lesson_id, scenes }) => {
      const board = boards.get(lesson_id);
      if (!board) return fail('That board is no longer available. Call draw_lesson with these scenes instead.');
      const room = MAX_BOARD_SCENES - board.scenes.length;
      if (room <= 0) return fail('That board is full. Call draw_lesson to start a new one.');
      return showBoard({ ...board, scenes: [...board.scenes, ...scenes.slice(0, room)] }, board.scenes.length, lesson_id);
    }
  );

  registerAppTool(
    server,
    'quiz_me',
    {
      title: 'Quiz on the whiteboard',
      description:
        'Shows a short multiple-choice quiz inline in the chat to check what the user understood. You write the questions from this conversation. The user can send their results back so you know what to reteach.',
      inputSchema: quizInput,
      ...showsWidget,
    },
    async ({ title, questions }) => {
      const bad = questions.findIndex((q) => q.correctIndex >= q.options.length);
      if (bad >= 0) return fail(`Question ${bad + 1}: correctIndex does not point at an option. Fix it and call quiz_me again.`);
      const asText = questions
        .map((q, i) => `${i + 1}. ${q.question}\n${q.options.map((o, k) => `   ${String.fromCharCode(97 + k)}) ${o}`).join('\n')}`)
        .join('\n');
      return {
        content: [
          {
            type: 'text' as const,
            text: `The quiz is on screen. Do not reveal the answers; wait for the user.\n\n${title}\n${asText}`,
          },
        ],
        structuredContent: { kind: 'quiz', title: title.slice(0, 80), questions },
      };
    }
  );
}
