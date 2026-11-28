import fs from 'node:fs';
import path from 'node:path';

// The in-chat whiteboard is one self-contained HTML page: the drawing engine (public/engine) and the
// player bundle (widget/dist/player.js, built by `bun run build:widget`) are inlined, so the host's
// sandboxed iframe needs no network access except Google Fonts (declared in the resource CSP).
const ENGINE_FILES = ['icons.js', 'figures.js', 'engine.js', 'layout.js', 'sample.js'];

export const FONT_DOMAINS = ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'];

const FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Caveat:wght@700&family=Kalam:wght@700&family=IBM+Plex+Mono:wght@500&family=Noto+Naskh+Arabic:wght@700&family=Noto+Nastaliq+Urdu:wght@700&family=Plus+Jakarta+Sans:wght@500;700&display=swap';

const PEN = `<g id="pen" visibility="hidden" pointer-events="none">
  <path d="M60 30 L104 78 L150 44 L96 -6 Z" fill="#1D4ED8" stroke="#1E3A8A" stroke-width="2" stroke-linejoin="round"/>
  <polygon id="penBody" points="0,0 8,-2 52,-46 44,-54 2,-8" fill="#2457d6" stroke="#1d2733" stroke-width="1.5" stroke-linejoin="round"/>
  <polygon points="44,-54 52,-46 60,-54 52,-62" fill="#1d2733"/>
  <path d="M30 -24 C40 -42 70 -44 86 -26 C100 -10 98 16 80 30 C64 42 40 36 30 20 C22 8 22 -10 30 -24 Z" fill="#f2c9a5" stroke="#b97e57" stroke-width="2"/>
</g>`;

const STYLE = `
:root{--paper:#F6F3EA;--ink:#1D1915;--muted:#5C5349;--lime:#D6F24A;--edge:#1D1915}
*{box-sizing:border-box}
html,body{margin:0;background:transparent;font-family:"Plus Jakarta Sans",system-ui,sans-serif;color:var(--ink)}
.wrap{border:2px solid var(--edge);border-radius:14px;overflow:hidden;background:var(--paper)}
.bar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 14px;border-bottom:2px solid var(--edge);font-size:13px}
.bar b{font-weight:700}.muted{color:var(--muted);font-variant-numeric:tabular-nums}
.stage{position:relative;width:100%;background:#fff;aspect-ratio:960/560;max-height:var(--stage-max,360px)}
svg{display:block;width:100%;height:100%}
.status{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:#F7F5EFee;font-weight:700}
.status[hidden]{display:none}
.caption{min-height:44px;padding:10px 16px;border-top:2px solid var(--edge);text-align:center;font-weight:500;line-height:1.35;background:#ECE8DA}
.controls{display:flex;gap:8px;justify-content:center;padding:8px;border-top:2px solid var(--edge)}
button[hidden]{display:none}
button.primary{background:var(--lime)}
.hit{cursor:pointer;pointer-events:all}
.hit:hover{stroke:#1D4ED8;stroke-width:2.5;stroke-dasharray:7 5;fill:rgba(29,78,216,.08)}
.ask{position:absolute;left:0;right:0;bottom:10px;display:flex;gap:6px;justify-content:center;padding:0 10px}
.ask[hidden]{display:none}
.quiz{display:none;flex-direction:column;gap:8px;padding:14px 16px;max-height:440px;overflow-y:auto}
.quizzing .stage,.quizzing .caption,.quizzing .controls{display:none}
.quizzing .quiz{display:flex}
.quiz p{margin:0}.quiz .q{font-size:17px;font-weight:700}.quiz .note{min-height:20px;color:var(--muted)}
.quiz .score{font-size:44px;font-weight:700;text-align:center}.quiz .note,.quiz .row{text-align:center}
.quiz .row{display:flex;gap:8px;justify-content:center}
.quiz>button.primary{align-self:center}
.quiz button.option{border-radius:12px;text-align:start;padding:9px 14px;font-size:14px}
.quiz button.option:disabled{opacity:1;color:var(--ink)}
.quiz button.right{background:#D7F0DD;border-color:#15803D}
.quiz button.wrong{background:#F8DADA;border-color:#B91C1C}
button{font:inherit;font-size:13px;font-weight:700;padding:6px 14px;border-radius:999px;border:2px solid var(--edge);background:#fff;cursor:pointer}
button#play{background:var(--lime)}
button:disabled{opacity:.4;cursor:default}
button:not(:disabled):active{transform:translate(1px,1px)}
.a-spin{animation:wt-rot 4s linear infinite}.a-bob{animation:wt-bob 1.4s ease-in-out infinite}
.a-pulse{animation:wt-grow 1.2s ease-in-out infinite}.a-flash{animation:wt-grow .45s ease-in-out 2}
.a-pop{animation:wt-pop .5s cubic-bezier(.3,1.6,.5,1) 1}.flow{animation:wt-march .9s linear infinite}
@keyframes wt-rot{to{transform:rotate(360deg)}}@keyframes wt-bob{50%{transform:translateY(-10px)}}
@keyframes wt-grow{50%{transform:scale(1.12)}}@keyframes wt-march{to{stroke-dashoffset:-24}}
@keyframes wt-pop{0%{transform:scale(.82)}60%{transform:scale(1.1)}100%{transform:scale(1)}}
@media (prefers-reduced-motion:reduce){.a-pop,.a-spin,.a-bob,.a-pulse,.flow{animation:none!important}}
`;

const root = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');
// a literal "</script" inside inlined code would end the tag early
const inline = (js: string) => js.replace(/<\/script/gi, '<\\/script');

/** Built fresh on each read so engine or player changes show up without restarting the server. */
export function buildWidgetHtml(): string {
  const playerPath = 'widget/dist/player.js';
  if (!fs.existsSync(path.join(root, playerPath))) {
    throw new Error('Widget bundle missing: run `bun run build:widget` first.');
  }
  const engine = ENGINE_FILES.map((f) => read(`public/engine/${f}`)).join('\n;\n');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Whiteboard Teacher</title>
<link rel="stylesheet" href="${FONTS_HREF}">
<style>${STYLE}</style></head>
<body><div class="wrap">
  <div class="bar"><b id="title">Whiteboard Teacher</b><span class="muted" id="counter"></span></div>
  <div class="stage">
    <svg id="board" viewBox="0 0 960 560" role="img" aria-label="Whiteboard lesson"><defs id="defs"></defs><g id="layer"></g>${PEN}</svg>
    <div class="status" id="status" hidden></div>
    <div class="ask" id="ask" hidden><button id="askSend" class="primary"></button><button id="askClose" aria-label="Close">✕</button></div>
  </div>
  <div class="caption" id="caption" aria-live="polite" dir="auto"></div>
  <div class="controls" id="controls"><button id="replay">Replay</button><button id="prev">Back</button><button id="play">Pause</button><button id="next">Next</button><button id="full" hidden>Fullscreen</button></div>
  <div class="quiz" id="quiz"></div>
</div>
<script>${inline(engine)}
;window.WT_DEMO=typeof SAMPLE!=='undefined'?SAMPLE:null;</script>
<script>${inline(read(playerPath))}</script>
</body></html>`;
}
