// In-chat whiteboard player (MCP Apps view). Runs inside the ChatGPT / Claude sandboxed iframe.
// The engine scripts (public/engine/*.js) are inlined before this bundle and expose window.WT_ENGINE.
import { App } from '@modelcontextprotocol/ext-apps';
import { renderQuiz, type Quiz } from './quiz.ts';

type Scene = { say: string; clear?: boolean; draw?: Array<Record<string, unknown>>; pause?: number };
type Lesson = { title?: string; lang?: string; scenes: Scene[]; startAt?: number };

type Engine = {
  S: Record<string, unknown> & { token: number; drawScene: number; idx: number; paused: boolean; lang: string; els?: Array<{ o: Element; src?: Record<string, unknown> }> };
  clearNow: () => void;
  drawEl: (el: Record<string, unknown>, tok: number, instant: boolean) => Promise<void>;
  fontsReady: () => Promise<void>;
  penHide: () => void;
  autoFrame?: (tok: number) => Promise<void>;
};

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const engine = () => (window as unknown as { WT_ENGINE?: Engine }).WT_ENGINE;

let lesson: Lesson | null = null;
let idx = 0;
let playing = true;
let sceneDone = false;
let token = 0;

const ui = {
  title: $('title'),
  counter: $('counter'),
  caption: $('caption'),
  play: $<HTMLButtonElement>('play'),
  prev: $<HTMLButtonElement>('prev'),
  next: $<HTMLButtonElement>('next'),
  replay: $<HTMLButtonElement>('replay'),
  full: $<HTMLButtonElement>('full'),
  status: $('status'),
  quiz: $('quiz'),
  ask: $('ask'),
  askSend: $<HTMLButtonElement>('askSend'),
  askClose: $<HTMLButtonElement>('askClose'),
};

function setStatus(text: string | null) {
  ui.status.textContent = text || '';
  ui.status.hidden = !text;
}

function refreshControls() {
  const n = lesson?.scenes.length || 0;
  ui.counter.textContent = n ? `${idx + 1} / ${n}` : '';
  ui.play.textContent = playing ? 'Pause' : 'Play';
  ui.play.disabled = ui.replay.disabled = !n;
  ui.prev.disabled = !n || idx <= 0;
  ui.next.disabled = !n || idx >= n - 1;
}

/** First scene of the chain of clear:false scenes that ends at i (what must already be on the board). */
function chainStart(scenes: Scene[], i: number) {
  let j = i;
  while (j > 0 && !scenes[j].clear) j--;
  return j;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Draws scene i. While playing it is animated and then moves on by itself; otherwise it appears at once. */
async function showScene(i: number) {
  const E = engine();
  if (!E || !lesson) return;
  const scenes = lesson.scenes;
  const tok = ++token;
  const stale = () => tok !== token;
  const animate = playing;
  E.S.token = tok;
  E.S.paused = false;
  idx = i;
  sceneDone = false;
  const scene = scenes[i];
  ui.ask.hidden = true;
  ui.caption.textContent = scene.say || '';
  refreshControls();
  fitHeight();
  await E.fontsReady();
  if (stale()) return;

  // rebuild the board up to this scene instantly, then draw this scene
  E.clearNow();
  for (let j = chainStart(scenes, i); j < i; j++) {
    E.S.drawScene = j;
    for (const el of scenes[j].draw || []) {
      if (stale()) return;
      await E.drawEl(el, tok, true);
    }
  }
  E.S.drawScene = i;
  E.S.idx = i;
  const started = performance.now();
  for (const el of scene.draw || []) {
    if (stale()) return;
    await E.drawEl(el, tok, !animate);
  }
  E.penHide();
  // a fresh board whose drawing huddles in one spot is zoomed to fill the space
  if (animate && scene.clear && !scenes[i + 1]?.draw?.length) await E.autoFrame?.(tok);
  if (stale()) return;

  if (animate) {
    // captions only: leave time to read the sentence; the countdown stands still while paused
    const words = (scene.say || '').split(/\s+/).length;
    const readFor = words * 330 + (scene.pause || 0) * 1000;
    let left = Math.max(1200, readFor - (performance.now() - started));
    while (left > 0) {
      await sleep(100);
      if (stale()) return;
      if (playing) left -= 100;
    }
  }
  sceneDone = true;
  if (!animate || !playing) return;
  if (i + 1 < scenes.length) void showScene(i + 1);
  else {
    playing = false;
    refreshControls();
  }
}

/** The tool result is either a lesson (draw_lesson, continue_lesson) or a quiz (quiz_me). */
function load(data: unknown) {
  const quiz = data as (Quiz & { kind?: string }) | undefined;
  if (quiz?.kind === 'quiz' && quiz.questions?.length) loadQuiz(quiz);
  else loadLesson(data);
}

function loadQuiz(quiz: Quiz) {
  token++; // stops any drawing in progress
  lesson = null;
  document.body.classList.add('quizzing');
  ui.title.textContent = quiz.title || 'Quiz';
  setStatus(null);
  renderQuiz(ui.quiz, quiz, {
    setCounter: (text) => (ui.counter.textContent = text),
    resized: () => ui.quiz.scrollTo(0, 0),
    send: canSend() ? sendToChat : undefined,
  });
}

function loadLesson(data: unknown) {
  const l = data as Lesson | undefined;
  if (!l || !Array.isArray(l.scenes) || !l.scenes.length) {
    setStatus('No lesson to show.');
    return;
  }
  document.body.classList.remove('quizzing');
  lesson = l;
  const E = engine();
  if (E) E.S.lang = l.lang || 'en';
  ui.title.textContent = l.title || 'Whiteboard lesson';
  setStatus(null);
  playing = true;
  // a continued board starts at the new scenes; Back still reaches the earlier ones
  void showScene(Math.min(Math.max(0, l.startAt || 0), l.scenes.length - 1));
}

ui.play.onclick = () => {
  if (!lesson) return;
  playing = !playing;
  const E = engine();
  if (E) E.S.paused = !playing; // freezes the pen mid-stroke
  refreshControls();
  if (playing && sceneDone) void showScene(idx + 1 < lesson.scenes.length ? idx + 1 : 0);
};
ui.prev.onclick = () => lesson && idx > 0 && void showScene(idx - 1);
ui.next.onclick = () => lesson && idx < lesson.scenes.length - 1 && void showScene(idx + 1);
ui.replay.onclick = () => {
  if (!lesson) return;
  playing = true;
  void showScene(0);
};

// Click a drawn thing to ask about it. Nothing is sent until the user presses the button that appears.
const POINTER_KINDS = new Set(['arrow', 'line']);
function elementAt(x: number, y: number) {
  const els = engine()?.S.els || [];
  const found = document
    .elementsFromPoint(x, y)
    .filter((n) => n.classList.contains('hit'))
    .map((n) => ({ E: els.find((e) => e.o.contains(n)), box: n.getBoundingClientRect() }))
    .filter((f) => f.E?.src);
  // the smallest thing under the pointer, preferring figures over the arrows that cross them
  const area = (f: (typeof found)[number]) => f.box.width * f.box.height + (POINTER_KINDS.has(String(f.E!.src!.t)) ? 1e9 : 0);
  return found.sort((a, b) => area(a) - area(b))[0]?.E?.src;
}

let question = '';
document.getElementById('board')!.addEventListener('click', (ev) => {
  const src = lesson && canSend() ? elementAt(ev.clientX, ev.clientY) : undefined;
  if (!src) {
    ui.ask.hidden = true;
    return;
  }
  const name = String(src.label || src.text || src.id || src.t).slice(0, 60);
  question = `Explain "${name}" in more detail. It is in scene ${idx + 1} of the whiteboard lesson "${lesson!.title || ''}".`;
  ui.askSend.textContent = `Ask about “${name}”`;
  ui.askSend.disabled = false;
  ui.ask.hidden = false;
  if (playing) ui.play.click(); // hold the lesson while the user decides
});
ui.askSend.onclick = async () => {
  ui.askSend.disabled = true;
  if (await sendToChat(question)) ui.ask.hidden = true;
  else ui.askSend.textContent = 'Could not send';
};
ui.askClose.onclick = () => (ui.ask.hidden = true);

// Bind the engine to this page's SVG board.
(window as unknown as { WT_BIND_BOARD?: (refs: Record<string, Element | null>) => void }).WT_BIND_BOARD?.({
  board: document.getElementById('board'),
  layer: document.getElementById('layer'),
  defs: document.getElementById('defs'),
  pen: document.getElementById('pen'),
  penBody: document.getElementById('penBody'),
});

const app = new App({ name: 'Whiteboard Teacher', version: '0.3.0' }, {}, { autoResize: true });

const canSend = () => Boolean(app.getHostCapabilities()?.message);
async function sendToChat(text: string) {
  try {
    const res = await app.sendMessage({ role: 'user', content: [{ type: 'text', text }] });
    return !res.isError;
  } catch {
    return false;
  }
}
app.addEventListener('toolinput', () => {
  if (!lesson) setStatus('Drawing your lesson…');
});
app.addEventListener('toolresult', (params) => {
  if (params.isError) {
    setStatus('That lesson could not be drawn. The assistant can try again.');
    return;
  }
  load((params as { structuredContent?: unknown }).structuredContent);
});

// Chat columns are wide, so a board sized by width alone pushes the captions and buttons out of view.
// Inline, keep the whole widget within WIDGET_HEIGHT (or less if the host allows less); fullscreen uses the window.
const WIDGET_HEIGHT = 500;
type HostContext = {
  displayMode?: string;
  availableDisplayModes?: string[];
  containerDimensions?: { height?: number; maxHeight?: number };
};
const hostContext = () => (app.getHostContext() || {}) as HostContext;

function fitHeight() {
  const ctx = hostContext();
  const dims = ctx.containerDimensions;
  const full = ctx.displayMode === 'fullscreen';
  const allowed = dims?.height || dims?.maxHeight;
  const limit = full ? allowed || window.innerHeight : Math.min(WIDGET_HEIGHT, allowed || WIDGET_HEIGHT);
  const stage = document.querySelector<HTMLElement>('.stage')!;
  const chrome = document.querySelector<HTMLElement>('.wrap')!.offsetHeight - stage.offsetHeight;
  document.documentElement.style.setProperty('--stage-max', `${Math.max(180, limit - chrome)}px`);
  ui.full.hidden = !ctx.availableDisplayModes?.includes('fullscreen');
  ui.full.textContent = full ? 'Exit fullscreen' : 'Fullscreen';
}
app.addEventListener('hostcontextchanged', fitHeight);
window.addEventListener('resize', fitHeight);

ui.full.onclick = async () => {
  const mode = hostContext().displayMode === 'fullscreen' ? 'inline' : 'fullscreen';
  await app.requestDisplayMode({ mode }).catch(() => {});
  fitHeight();
};

// Standalone preview (opened directly in a browser, not inside a chat): ?demo plays the built-in sample.
refreshControls();
const demo = new URLSearchParams(location.search).has('demo');
if (demo) {
  const sample = (window as unknown as { WT_DEMO?: Lesson }).WT_DEMO;
  if (sample) loadLesson(sample);
} else {
  setStatus('Preparing the board…');
}
// Only a page embedded by a chat app has a host to talk to.
if (window.parent !== window) {
  app.connect().then(fitHeight, () => {
    if (!lesson) setStatus('Could not connect to the chat app.');
  });
}
