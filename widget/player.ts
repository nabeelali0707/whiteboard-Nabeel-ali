// In-chat whiteboard player (MCP Apps view). Runs inside the ChatGPT / Claude sandboxed iframe.
// The engine scripts (public/engine/*.js) are inlined before this bundle and expose window.WT_ENGINE.
import { App } from '@modelcontextprotocol/ext-apps';

type Scene = { say: string; clear?: boolean; draw?: Array<Record<string, unknown>>; pause?: number };
type Lesson = { title?: string; scenes: Scene[] };

type Engine = {
  S: Record<string, unknown> & { token: number; drawScene: number; idx: number; paused: boolean; speed: number; reduce: boolean };
  clearNow: () => void;
  drawEl: (el: Record<string, unknown>, tok: number, instant: boolean, max?: number) => Promise<void>;
  fontsReady: () => Promise<void>;
  penHide: () => void;
};

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const engine = () => (window as unknown as { WT_ENGINE?: Engine }).WT_ENGINE;

let lesson: Lesson | null = null;
let idx = 0;
let playing = true;
let token = 0;

const ui = {
  title: $('title'),
  counter: $('counter'),
  caption: $('caption'),
  play: $<HTMLButtonElement>('play'),
  prev: $<HTMLButtonElement>('prev'),
  next: $<HTMLButtonElement>('next'),
  status: $('status'),
};

function setStatus(text: string | null) {
  ui.status.textContent = text || '';
  ui.status.hidden = !text;
}

function refreshControls() {
  const n = lesson?.scenes.length || 0;
  ui.counter.textContent = n ? `${idx + 1} / ${n}` : '';
  ui.play.textContent = playing ? 'Pause' : 'Play';
  ui.prev.disabled = idx <= 0;
  ui.next.disabled = idx >= n - 1;
}

/** First scene of the chain of clear:false scenes that ends at i (what must already be on the board). */
function chainStart(scenes: Scene[], i: number) {
  let j = i;
  while (j > 0 && !scenes[j].clear) j--;
  return j;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function showScene(i: number, animate: boolean) {
  const E = engine();
  if (!E || !lesson) return;
  const scenes = lesson.scenes;
  const tok = ++token;
  E.S.token = tok;
  idx = i;
  refreshControls();
  await E.fontsReady();
  if (tok !== token) return;

  // rebuild the board up to this scene instantly, then draw this scene
  E.clearNow();
  for (let j = chainStart(scenes, i); j < i; j++) {
    E.S.drawScene = j;
    for (const el of scenes[j].draw || []) {
      if (tok !== token) return;
      await E.drawEl(el, tok, true);
    }
  }
  E.S.drawScene = i;
  E.S.idx = i;
  const scene = scenes[i];
  ui.caption.textContent = scene.say || '';
  fitHeight();
  for (const el of scene.draw || []) {
    if (tok !== token) return;
    await E.drawEl(el, tok, !animate);
  }
  E.penHide();
  if (tok !== token || !animate || !playing) return;

  // captions-only narration: give the reader time to finish the sentence, then move on
  const words = (scene.say || '').split(/\s+/).length;
  await sleep(Math.max(1500, words * 330) + (scene.pause || 0) * 1000);
  if (tok !== token || !playing) return;
  if (i + 1 < scenes.length) void showScene(i + 1, true);
  else {
    playing = false;
    refreshControls();
  }
}

function loadLesson(data: unknown) {
  const l = data as Lesson | undefined;
  if (!l || !Array.isArray(l.scenes) || !l.scenes.length) {
    setStatus('No lesson to show.');
    return;
  }
  lesson = l;
  ui.title.textContent = l.title || 'Whiteboard lesson';
  setStatus(null);
  playing = true;
  void showScene(0, true);
}

ui.play.onclick = () => {
  if (!lesson) return;
  playing = !playing;
  refreshControls();
  if (playing) {
    // restart the current scene if it already finished; at the end, start over
    const atEnd = idx >= lesson.scenes.length - 1;
    void showScene(atEnd ? 0 : idx, true);
  }
};
ui.prev.onclick = () => lesson && idx > 0 && void showScene(idx - 1, playing);
ui.next.onclick = () => lesson && idx < lesson.scenes.length - 1 && void showScene(idx + 1, playing);

// Bind the engine to this page's SVG board.
(window as unknown as { WT_BIND_BOARD?: (refs: Record<string, Element | null>) => void }).WT_BIND_BOARD?.({
  board: document.getElementById('board'),
  layer: document.getElementById('layer'),
  defs: document.getElementById('defs'),
  pen: document.getElementById('pen'),
  penBody: document.getElementById('penBody'),
});

const app = new App({ name: 'Whiteboard Teacher', version: '0.1.0' }, {}, { autoResize: true });
app.addEventListener('toolresult', (params) => {
  if (params.isError) {
    setStatus('The lesson could not be created.');
    return;
  }
  loadLesson((params as { structuredContent?: unknown }).structuredContent);
});
// Chat columns are wide, so a board sized by width alone pushes the captions and buttons out of view.
// Keep the whole widget within WIDGET_HEIGHT, or less if the host allows less.
const WIDGET_HEIGHT = 500;
function fitHeight() {
  const dims = app.getHostContext()?.containerDimensions as { height?: number; maxHeight?: number } | undefined;
  const limit = Math.min(WIDGET_HEIGHT, dims?.height || dims?.maxHeight || WIDGET_HEIGHT);
  const stage = document.querySelector<HTMLElement>('.stage')!;
  const chrome = document.querySelector<HTMLElement>('.wrap')!.offsetHeight - stage.offsetHeight;
  document.documentElement.style.setProperty('--stage-max', `${Math.max(180, limit - chrome)}px`);
}
app.addEventListener('hostcontextchanged', fitHeight);

// Standalone preview (opened directly in a browser, not inside a chat): ?demo plays the built-in sample.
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
