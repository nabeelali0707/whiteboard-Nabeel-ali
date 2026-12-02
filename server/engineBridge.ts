import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import type { PreflightRoutingDecision } from './decision.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ENGINE_DIR = path.resolve(__dirname, '..', 'public', 'engine');

export type SceneElement = Record<string, unknown> & { t: string; id?: string };

export interface SceneCheckpoint {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  highlightIds?: string[];
}

export interface SceneRecord {
  say: string;
  clear?: boolean;
  layout?: string;
  draw: SceneElement[];
  pause?: number;
  beat?: number;
  inserted?: boolean;
  stopAfter?: boolean;
  checkpoint?: SceneCheckpoint;
}

export interface RepairSummary {
  nudged: number;
  moved: number;
  renamed: number;
  removedCount: number;
  remainingErrorCount: number;
  localFixed?: number;
  remainingErrors: string[];
  repairedByModel?: boolean;
}

interface EngineGlobals {
  Figures: {
    kinds: Set<string>;
    compile: (el: unknown) => { parts: unknown[]; anchors: Record<string, number[]> } | null;
    graph: (el: unknown) => unknown;
  };
  Lint: {
    lintScene: (
      sc: { draw?: unknown[]; say?: unknown },
      knownIn?: Map<string, Set<string> | null>,
      terms?: string[]
    ) => {
      draw: SceneElement[];
      issues: Array<{ sev: string; code: string; index: number; msg: string }>;
      removed: Array<{ index: number; el: unknown; why: string }>;
      moved: number;
      renamed: number;
    };
    knownAfter: (draws: SceneElement[], start?: Map<string, Set<string> | null>) => Map<string, Set<string> | null>;
    errors: (res: { issues: Array<{ sev: string }> }) => Array<{ sev: string; msg?: string }>;
    describe: (res: { issues: Array<{ sev: string; index: number; msg: string }> }) => string[];
  };
  Layout: {
    LAYOUTS: Set<string>;
    arrange: (draw: SceneElement[], layout?: string) => SceneElement[];
    crowding: (prefix: SceneElement[], draw: SceneElement[], limit?: number) => SceneElement[] | null;
    repairGeometry: (
      draw: SceneElement[],
      layoutName?: string,
      priorDraws?: SceneElement[]
    ) => {
      draw: SceneElement[];
      nudged: number;
      issues: Array<{ type: string; a: string; b?: string }>;
      remainingErrors: Array<{ type: string; a: string; b?: string }>;
      localFixed: number;
    };
  };
  ICON_NAMES: string;
  iconExtras: (q: string) => string;
}

let cachedEngine: EngineGlobals | null = null;

export function getEngine(): EngineGlobals {
  if (cachedEngine) return cachedEngine;

  const sandbox: Record<string, unknown> = {
    console,
    Math,
    Number,
    String,
    Array,
    Object,
    Set,
    Map,
    JSON,
    RegExp,
    Error,
    document: { getElementById: () => null, createElementNS: () => ({ setAttribute: () => {} }) },
  };
  const ctx = vm.createContext(sandbox);

  const loadScript = (file: string, exportSnippet = '') => {
    const code = fs.readFileSync(path.join(ENGINE_DIR, file), 'utf8');
    vm.runInContext(`${code}\n${exportSnippet}`, ctx, { filename: file });
  };

  loadScript('figures.js', 'this.Figures = Figures;');
  loadScript(
    'icons.js',
    'this.ICONS = ICONS; this.ICON_ANCHORS = ICON_ANCHORS; this.ICON_NAMES = ICON_NAMES; this.iconExtras = iconExtras;'
  );
  loadScript('lint.js', 'this.Lint = Lint;');
  loadScript('layout.js', 'this.Layout = Layout;');

  cachedEngine = {
    Figures: sandbox.Figures as EngineGlobals['Figures'],
    Lint: sandbox.Lint as EngineGlobals['Lint'],
    Layout: sandbox.Layout as EngineGlobals['Layout'],
    ICON_NAMES: String(sandbox.ICON_NAMES || ''),
    iconExtras: sandbox.iconExtras as (q: string) => string,
  };
  return cachedEngine;
}

export function classifyDomains(topic: string, hasAttachment = false) {
  return {
    cs: /\b(binary search|quicksort|quick sort|mergesort|merge sort|bubble sort|insertion sort|heap|stack|queue|linked list|binary tree|bst|avl|trie|graph|dijkstra|bfs|dfs|hash ?table|hashmap|recursion|dynamic programming|big o|time complexity|algorithm|data structure|sorting|pointer|code|loop|array|compiler|api|pipeline|state machine)\b/i.test(
      topic
    ),
    circuit: /\b(circuit|resistor|capacitor|inductor|diode|transistor|voltage|current|ohm|battery|switch|logic gate|and gate|or gate|motor|solenoid|magnet|transformer|rlc|kirchhoff|ampere)\b/i.test(
      topic
    ),
    workflow: /\b(workflow|pipeline|architecture|lifecycle|process|step|stage|http|oauth|auth|funnel|protocol|handshake|request|response|deploy|ci\/cd|neural net|layer)\b/i.test(
      topic
    ),
    math: /\b(math|derivative|integral|geometry|pythagor|equation|formula|fraction|angle|calculus|compound interest|probability|matrix|vector|algebra|trigonometr|parabola|function|slope|tangent|limit|theorem)\w*/i.test(
      topic
    ),
    data: /\b(data|statistic|chart|economic|supply|demand|timeline|revolution|interest|probability|history|growth|budget|market)\w*/i.test(
      topic
    ),
    physicsBio: /\b(cell|dna|mitosis|photosynthesis|neuron|heart|lung|atom|molecule|wave|optics|prism|pendulum|force|gravity|energy|pulley|lever|orbit|volcano|tectonic)\w*/i.test(
      topic
    ),
    multimodal: hasAttachment,
  };
}

const CORE_SPEC = `You teach through smooth, clean whiteboard drawings. Return ONLY JSON objects, one per line, NO markdown fences, NO prose outside JSON.
First line: {"title":"short title","lang":"en"}.
Then scenes: {"say":"spoken explanation","clear":true,"layout":"hero","draw":[...],"pause":1.5,"beat":1}.
PEDAGOGY & RHYTHM: 7 to 12 focused beats following the plan. Say 12 to 26 conversational words per scene; define new terms cleanly before using them. Draw 1 to 4 rich elements per scene. The FIRST scene starts with a short title text at "title"; every icon, figure and shape that stands for a thing carries a short "label" (a picture without a name teaches nothing). Keep a shared worked system across multiple beats with clear:false (up to 7 active shapes), then clear:true for a fresh stage. Add optional "cue":"phrase from say" so each element reveals synchronously when spoken.
VISUAL VERSATILITY & LAYOUT:
- Place elements with named slots ("title","left","center","right","tl","tc","tr","bl","bc","br","full") or omit "at" and use scene layout ("hero","row","column","compare","cycle","free"). When using free coordinates on the 12x7 grid, keep elements within x 0.9..11.1 and y 0.9..6.2 with generous spacing so shapes never collide.
- To connect or point at shapes (bonds, links, pointers) use {"t":"arrow","from":id,"to":id} or a tag with "to":id. Never draw a line between guessed coordinates; the engine ends links at the shape edge, so they never cross the shape's label.
- Give every drawn figure a short unique id (alphanumeric/underscore, never "." or "@"). Draw figures BEFORE arrows, lines, tags, or highlights that reference them.
PRIMITIVES (colors: ink, blue, red, green, orange, purple):
- Text & Callout: {"t":"text","text":"...","at":"title","size":"xl","underline":true} (size s|m|l|xl), {"t":"bubble","text":"Why?","at":"tr","to":"target_id"}, {"t":"tag","text":"Part Name","to":"fig.part"}.
- Smooth Shapes & Capsules: {"t":"box","at":"left","w":3,"h":1.4,"round":true,"label":"Step A"}, {"t":"pill","at":"center","size":2.4,"label":"Validate Token","fill":true}, {"t":"circle","at":"right","r":1,"label":"Core"}, {"t":"diamond","size":2.2,"label":"Decision?"}, {"t":"cylinder","size":2.2,"label":"Database"}, {"t":"cloud","size":2.4,"label":"Internet"}, {"t":"ellipse","rx":1.6,"ry":1}, {"t":"poly","pts":[[10,90],[50,12],[90,90]]}, {"t":"star"}, {"t":"brace","orient":"h","from":[2,4],"to":[5,4]}.
- Equations & Derivations: {"t":"equation","at":"center","size":3.8,"color":"blue","lines":["F = m · a","a = F / m"],"hl":1} — multi-line rounded derivation card (1–4 lines, highlight index optional).
- Circuits & Schematics: {"t":"circuit","kind":"resistor|capacitor|battery|inductor|diode|switch|gate","at":[4,3.5],"size":2,"label":"R = 10Ω","id":"r1"} with named "left" and "right" anchors ("r1.left", "r1.right") for clean wire routing!
- Bespoke Vector Diagrams: {"t":"group","id":"sys","at":"center","size":3.6,"label":"System","parts":[{"n":"body","s":"path","d":"M 15 50 C 15 15 85 15 85 50 S 15 85 15 50","c":"blue","fill":true},{"n":"core","s":"circle","at":[50,50],"r":14,"c":"orange","fill":true}]} Supports smooth C/S/Q/T/A Bezier & arc commands in 0..100 local space (up to 64 parts, paths up to 160 commands).
- Connectors & Control: {"t":"arrow","from":"a","to":"b","label":"next","curve":0.3,"flow":true}, {"t":"highlight","target":"sys.core","pulse":true}, {"t":"move","target":"sys","to":"right","ms":1400}, {"t":"zoom","target":"sys.core","k":1.5}, {"t":"animate","target":"sys","anim":"pulse"}, {"t":"erase","target":"a"}.
- Waves & Icons: {"t":"wave","w":4.5,"amp":0.5,"cycles":5,"label":"Signal","arrow":true}, {"t":"icon","name":"atom","size":2.4,"id":"at1","label":"Atom"}.`;

export const FREEFORM_SPEC = `FREE-FORM DRAWING (always available): the figure types below are shortcuts, NOT the only option. For anything they do not cover (engines, machines, organs, apparatus, maps, scenes) draw it yourself with {"t":"group"} using custom "path" parts (pistons, crankshafts, valves, cylinders, pipes, gears...) plus circles, rects, lines and short text parts. Build the object from several named parts so you can tag/highlight them, and use several groups side by side if needed.
PLACEMENT GRID (only you see it): the board is columns A-L by rows 1-7. Set "at" to a cell ("D3") or a span ("B2:E5"); the element is sized to fit its span. Row 1 is the title row. Give each element its own span and leave one empty cell between neighbours. Elements kept with clear:false keep their cells, so never reuse a span that an earlier scene still occupies.`;

export const DS_SPEC = `COMPUTER SCIENCE & CODE TRACES:
- Interactive Code Trace Card (update "mark" across beats with reuse of id to animate stepping through lines!):
  {"t":"code","id":"prog","at":"left","lines":["lo, hi = 0, len(a)-1","while lo <= hi:","  mid = (lo+hi)//2","  if a[mid] == x: return mid"],"mark":2}
- Live Data Structures:
  {"t":"array","id":"arr","at":"right","items":[2,5,8,12,16,23],"hl":[2],"ptr":{"lo":0,"mid":2,"hi":5}}
  {"t":"arrayState","target":"arr","range":[3,5],"probe":4,"found":false,"cue":"search upper half"}
  {"t":"list","at":"center","items":["A","B","C"],"hl":[1],"ptr":{"head":0},"double":true}
  {"t":"tree","at":"center","nodes":[8,3,10,1,6,null,14],"hl":[1]}
  {"t":"stack","at":"left","items":["fn()","main()"],"hl":[0]} and {"t":"queue","at":"right","items":["req1","req2"]}
  {"t":"net","at":"center","nodes":["A","B","C","D"],"edges":[["A","B",4],["A","C",2],["B","D",1]],"directed":true,"hl":["A"],"r":2.1}`;

export const WORKFLOW_SEQUENCE_SPEC = `FLOWCHARTS & SEQUENCE DIAGRAMS:
- Structured Flowchart (auto-arranged nodes & edges with named node anchors!):
  {"t":"flowchart","id":"fl1","at":"center","size":4.8,"dir":"row","nodes":[{"id":"in","label":"Input","kind":"start","c":"blue"},{"id":"chk","label":"Valid?","kind":"decision","c":"orange"},{"id":"ok","label":"Save","kind":"process","c":"green"}],"edges":[["in","chk"],["chk","ok","yes"]]}
- Sequence Lifelines Diagram:
  {"t":"sequence","id":"sq1","at":"center","size":4.8,"actors":["Client","API","DB"],"messages":[{"from":"Client","to":"API","label":"POST /auth"},{"from":"API","to":"DB","label":"query user"},{"from":"DB","to":"API","label":"row","dashed":true}]}`;

export const MATH_GEOMETRY_SPEC = `MATHEMATICS, TYPESETTING & GEOMETRIC CONSTRUCTIONS:
- Clean Mathematical Typesetting Card (stacked fractions & radicals):
  {"t":"formula","id":"f1","at":"right","size":4,"rows":[{"lhs":"x","num":"-b ± √Δ","den":"2a"},{"lhs":"Δ","expr":"b² - 4ac"}],"hl":0}
- Geometric Constructions ("triangle","right_triangle","circle_tangent","parallel_transversal"):
  {"t":"geometry","id":"geo1","at":"left","size":4,"shape":"right_triangle","labels":["a","b","c"],"height":true}
  {"t":"geometry","id":"geo2","at":"center","size":4,"shape":"circle_tangent","labels":["r","90°","P"]}
- Real Plotted Functions & Live Secant-to-Tangent Derivation:
  {"t":"graph","id":"g1","at":"left","w":5.2,"h":3.4,"fn":"x^2-2","xrange":[-3,3],"yrange":[-3,7],"xlabel":"x","ylabel":"y"}
  {"t":"graphSecant","target":"g1","from":0.55,"to":0.75,"cue":"approach tangent"}
  {"t":"numberline","at":"center","min":-3,"max":4,"step":1,"marks":[{"value":2,"label":"root"}]}
  {"t":"angle","at":[5,4],"deg":[0,55],"label":"θ = 55°"}`;

export const CHEMISTRY_CIRCUIT_SPEC = `CHEMISTRY STRUCTURES & ELECTRICAL CIRCUITS:
- Molecular Ring / Substituents ("benzene","hexane","pentane","cyclohexane"):
  {"t":"chemistry","id":"mol1","at":"center","size":3.8,"kind":"ring","ring":"benzene","subs":[{"pos":0,"label":"OH"},{"pos":3,"label":"NO₂"}]}
- Molecular Bond Chain ("chain") & Reaction Scheme ("reaction"):
  {"t":"chemistry","id":"ch1","at":"center","size":4,"kind":"chain","atoms":["H₃C","CH","O"],"bonds":[1,2],"branches":[{"at":1,"dir":"down","label":"CH₃"}]}
  {"t":"chemistry","id":"rx1","at":"center","size":4.6,"kind":"reaction","reactants":["6CO₂","6H₂O"],"products":["C₆H₁₂O₆","6O₂"],"reagent":"Sunlight"}
- Wire circuit parts using named anchors ("bat1.pos","r1.left"):
  {"t":"circuit","kind":"resistor|capacitor|battery|inductor|diode|switch|gate","id":"r1","at":"center","size":2.4,"label":"R = 10Ω"}`;

export const ORGANIC_BIO_SPEC = `BIOLOGY & PROCEDURAL ORGANIC FIGURES:
- Multi-part Biological Shapes ("cell","mitochondria","dna","neuron","membrane") with named anchors for live "tag" callouts!
  {"t":"organic","id":"org1","at":"center","size":4.2,"kind":"cell","label":"Eukaryotic Cell"}
  {"t":"tag","to":"org1.nucleus","text":"Nucleus"} {"t":"tag","to":"org1.mitochondria","text":"Mitochondria"}`;

export const DATA_SPEC = `QUANTITATIVE CHARTS & TIMELINES:
- {"t":"bars","at":"center","labels":["Q1","Q2","Q3"],"values":[12,28,44],"hl":2}
- {"t":"pie","at":"center","labels":["Solar","Wind","Hydro"],"values":[45,35,20]}
- {"t":"table","at":"center","rows":[["Input","Output","Cost"],["10","20","O(n)"]],"header":true,"hl":[1,2]}
- {"t":"timeline","at":"center","events":[{"date":"1969","label":"ARPANET"},{"date":"1989","label":"Web"}]}`;

const CHECKPOINT_SPEC = `MID-SESSION INTERACTIVE MCQ CHECKPOINTS:
- Make the lesson genuinely interactive! On 1 or 2 pivotal conceptual beats in the middle of the lesson (NOT beat 1 and NOT the final summary beat), include an inline "checkpoint" object on the scene JSON alongside "stopAfter":true so the board pauses for a quick understanding check:
  "checkpoint":{"question":"Short conceptual check?","options":["Option A","Option B","Option C"],"correctIndex":1,"explanation":"Brief 1-sentence reason tied to the drawing.","highlightIds":["optional_element_id"]}
- Keep question <= 18 words, 3 concise options (<= 8 words each), and reference only element ids visible on that board.`;

const KID_SPEC = `YOUNG LEARNER TOUCH: Use Prof. Dot mascot ({"t":"mascot","at":"bl","mood":"wow","say":"Look closely!"}) in 1–2 beats and friendly concrete metaphors.`;

const GRADE_HINTS: Record<string, string> = {
  elementary: 'AUDIENCE: Elementary learner (ages 8–11). Concrete metaphors, short clear sentences under 15 words, playful curiosity.',
  high_school: 'AUDIENCE: High school student. Build strong visual intuition first, then accurate mechanisms, vocabulary, and worked examples.',
  university: 'AUDIENCE: University / advanced learner. First-principles rigor, formal variables, derivations, complexity bounds, and edge cases.',
  visual: 'AUDIENCE: Visual intuition first. Maximize clear spatial diagrams, animations, and minimal text clutter.',
};

const LANG_NAMES: Record<string, string> = {
  en: 'English',
  hi: 'Hindi (Devanagari script)',
  ar: 'Arabic',
  ur: 'Urdu',
  es: 'Spanish',
  fr: 'French',
};

export function buildServerPlanPrompt(params: {
  topic: string;
  gradeLevel: string;
  lang: string;
  attachmentNote?: string;
  routing?: PreflightRoutingDecision;
}): string {
  const mods = new Set(params.routing?.modules || []);
  const fallback = classifyDomains(params.topic, Boolean(params.attachmentNote));
  const useCs = mods.size ? mods.has('cs_traces') || mods.has('flowchart') : fallback.cs || fallback.workflow;
  const useMath = mods.size ? mods.has('math_geometry') : fallback.math;
  const useChemCircuit = mods.size ? mods.has('chemistry') : fallback.circuit;
  const useBio = mods.size ? mods.has('organic_bio') : fallback.physicsBio;

  return `Plan an interactive whiteboard lesson. Reply with ONE JSON object on a single line (no markdown):
{"title":"short title","lang":"${params.lang}","goal":"clear 1-sentence learning goal","beats":["beat 1","beat 2"],"terms":["term1","term2"],"stage":"one persistent worked system kept across scenes","visuals":[{"beat":1,"figure":"what to draw","layout":"hero"}]}

Requirements:
- Language: ${LANG_NAMES[params.lang] || 'English'}.
- Subject focus: ${(params.routing?.subject || 'general').toUpperCase()}.
- 6 to 8 beats: hook curiosity first, build step-by-step mechanisms in the middle, summarize cleanly at the end.
- Keep each beat summary <= 14 words; keep each term <= 3 words.
- ${GRADE_HINTS[params.gradeLevel] || GRADE_HINTS.high_school}
${useCs ? '- CS / Workflow focus: use flowchart/sequence diagrams, data structures, or step-by-step code traces.' : ''}
${useMath ? '- Math / Geometry focus: use plotted functions, geometric constructions, and stacked formula cards.' : ''}
${useChemCircuit ? '- Chemistry / Circuit focus: use molecular rings/chains/reactions or wired circuit components.' : ''}
${useBio ? '- Biology / Organic focus: use organic cell/organelle/DNA/neuron figures with live tag pointers.' : ''}
${params.attachmentNote ? `- Ground the lesson directly in the attached image/document (${params.attachmentNote}).` : ''}

TOPIC: ${params.topic}`;
}

/** Static part first (identical across requests, for Gemini implicit prefix caching), per-request part second. */
export function buildServerLessonPromptParts(params: {
  topic: string;
  plan: Record<string, unknown> | null;
  /** No separate plan call: ask for the plan as the first output line, then the scenes. */
  inlinePlan?: boolean;
  gradeLevel: string;
  lang: string;
  attachmentNote?: string;
  routing?: PreflightRoutingDecision;
}): { system: string; user: string } {
  const eng = getEngine();
  const dom = classifyDomains(params.topic, Boolean(params.attachmentNote));
  const mods = new Set(params.routing?.modules || []);
  const hasRouting = mods.size > 0;
  const extras = eng.iconExtras(params.topic);

  let prompt = CORE_SPEC + `\n${FREEFORM_SPEC}`;
  if (eng.ICON_NAMES) prompt += `\nAvailable icon names: ${eng.ICON_NAMES}`;

  // Inject ONLY the scoped figure-library grammar modules needed for this topic
  if (hasRouting ? mods.has('flowchart') : dom.workflow) prompt += `\n${WORKFLOW_SEQUENCE_SPEC}`;
  if (hasRouting ? mods.has('cs_traces') : dom.cs) prompt += `\n${DS_SPEC}`;
  if (hasRouting ? mods.has('math_geometry') : dom.math) prompt += `\n${MATH_GEOMETRY_SPEC}`;
  if (hasRouting ? mods.has('chemistry') : dom.circuit) prompt += `\n${CHEMISTRY_CIRCUIT_SPEC}`;
  if (hasRouting ? mods.has('organic_bio') : dom.physicsBio) prompt += `\n${ORGANIC_BIO_SPEC}`;
  if (hasRouting ? mods.has('data_charts') : dom.data) prompt += `\n${DATA_SPEC}`;
  if (params.gradeLevel === 'elementary') prompt += `\n${KID_SPEC}`;

  const system = prompt;
  prompt = '';
  if (extras) prompt += `\nTopic-specific icons: ${extras}`;
  prompt += `\n\nTOPIC: ${params.topic}\nSubject: ${(params.routing?.subject || 'general').toUpperCase()}\nLanguage: ${LANG_NAMES[params.lang] || 'English'} (set "lang":"${params.lang}" on line 1).\n${GRADE_HINTS[params.gradeLevel] || GRADE_HINTS.high_school}`;

  if (params.attachmentNote) {
    prompt += `\nATTACHED REFERENCE: Teach directly from the provided ${params.attachmentNote}. Extract its key diagram, equations, or structure onto the whiteboard faithfully.`;
  }

  if (!params.plan && params.inlinePlan) {
    prompt += `\n\nOUTPUT ORDER: FIRST line is the plan, then the title line, then one scene line per beat.\n
Plan line: {"plan":{"title":"short title","lang":"${params.lang}","goal":"1-sentence learning goal","beats":["beat 1","beat 2"],"terms":["term"],"stage":"one persistent worked system kept across scenes"}}\n
Plan rules: 6 to 8 beats (hook first, build the mechanism in the middle, summarize at the end), each beat <= 14 words, each term <= 3 words. Then emit exactly one scene per beat with "beat":N.`;
  }

  if (params.plan) {
    prompt += `\n\nFOLLOW THIS PLAN EXACTLY.\nFirst line: ${JSON.stringify({
      title: params.plan.title || params.topic.slice(0, 60),
      lang: params.plan.lang || params.lang,
    })}`;
    if (typeof params.plan.goal === 'string') prompt += `\nGoal: ${params.plan.goal}`;
    if (typeof params.plan.stage === 'string') prompt += `\nShared persistent stage: ${params.plan.stage}`;
    const beats = Array.isArray(params.plan.beats) ? params.plan.beats : [];
    const visuals = Array.isArray(params.plan.visuals)
      ? (params.plan.visuals as Array<{ beat?: number; figure?: string; layout?: string }>)
      : [];
    if (beats.length) {
      prompt += `\nBeats (emit one JSON scene line per beat, setting "beat":N):\n${beats
        .map((b, i) => {
          const v = visuals.find((x) => x.beat === i + 1);
          return `${i + 1}. ${String(b)}${v ? ` | Draw: ${v.figure || ''} | Layout: ${v.layout || 'free'}` : ''}`;
        })
        .join('\n')}`;
    }
    if (Array.isArray(params.plan.terms) && params.plan.terms.length) {
      prompt += `\nTerms to define cleanly: ${params.plan.terms.join(', ')}.`;
    }
  }

  return { system, user: prompt };
}

export function buildServerLessonPrompt(params: Parameters<typeof buildServerLessonPromptParts>[0]): string {
  const { system, user } = buildServerLessonPromptParts(params);
  return system + user;
}

export function buildRepairScenePrompt(params: {
  scene: SceneRecord;
  errors: string[];
  knownIds: string[];
  lang: string;
  occupiedCells?: string[];
}): string {
  return `Fix ONLY the broken geometry or dangling references in this single whiteboard scene JSON. Return ONE valid JSON scene line, no markdown.
Errors detected by layout & lint engine:
- ${params.errors.join('\n- ')}

Currently visible board IDs: ${params.knownIds.length ? params.knownIds.join(', ') : '(empty board — use clear:true or define figures before referencing them)'}
${params.occupiedCells?.length ? `Grid cells already occupied by earlier clear:false scenes (place nothing there): ${params.occupiedCells.join(', ')}
` : ''}Rules:
- Language: ${LANG_NAMES[params.lang] || 'English'}.
- Keep the same educational meaning ("say") while fixing draw elements, coordinates (within x 0.9..11.1, y 0.9..6.2), or missing ids.
- Draw 1 to 4 non-overlapping elements cleanly placed in slots ("title","left","center","right","hero") or spaced coordinates.

Broken Scene JSON:
${JSON.stringify(params.scene)}`;
}

export function buildBatchRepairPrompt(params: {
  scenes: Array<{ index: number; scene: SceneRecord; errors: string[] }>;
  lang: string;
}): string {
  return `Fix ONLY the broken geometry or dangling references in these whiteboard scenes. Return ONE valid JSON scene per line (no markdown), in the same order, each keeping its "index" number exactly as given.
Rules:
- Language: ${LANG_NAMES[params.lang] || 'English'}. Keep each scene's "say" meaning.
- Fix draw elements, grid cells (columns A-L, rows 1-7, e.g. "D3" or "B2:E5") or missing ids. Draw 1 to 4 non-overlapping elements.

${params.scenes
  .map((p) => `Scene index ${p.index}
Errors: ${p.errors.join('; ')}
JSON: ${JSON.stringify({ ...p.scene, index: p.index })}`)
  .join('\n\n')}`;
}

export function buildVariationScenePrompt(params: {
  topic: string;
  scene: SceneRecord;
  mode: 'simpler' | 'deeper' | 'example' | 'relayout';
  knownIds: string[];
  gradeLevel: string;
  lang: string;
}): string {
  const modeGoal = {
    simpler: 'Rewrite and redraw this beat so it is dramatically simpler and crystal clear using an everyday concrete analogy and minimal labels.',
    deeper: 'Elevate this beat to deeper rigor: add formal relationships, equation derivations ("equation" element), code/graph traces, or mechanism details.',
    example: 'Replace abstract statements in this beat with a concrete numerical or worked step-by-step example ("equation", "bars", "array", or annotated "group").',
    relayout: 'Keep the same teaching point ("say"), but redesign the spatial composition using clean non-overlapping slots ("hero", "compare", or "row") and sharper connectors.',
  }[params.mode];

  return `You are upgrading a single whiteboard scene for the lesson "${params.topic}".
Mode: ${params.mode.toUpperCase()} — ${modeGoal}
Language: ${LANG_NAMES[params.lang] || 'English'}. Audience: ${GRADE_HINTS[params.gradeLevel] || GRADE_HINTS.high_school}.
Currently visible board IDs before this scene (unless clear:true): ${params.knownIds.length ? params.knownIds.join(', ') : 'none'}.

Return ONLY ONE JSON scene object on a single line (no markdown):
{"say":"...","clear":${Boolean(params.scene.clear)},"layout":"hero","draw":[...],"pause":${params.scene.pause || 1.5},"beat":${params.scene.beat || 1}}

Original Scene:
${JSON.stringify(params.scene)}`;
}

export function repairSceneWithEngine(params: {
  rawScene: Record<string, unknown>;
  isFirst: boolean;
  knownBefore: Map<string, Set<string> | null>;
  priorDraws: SceneElement[];
  terms?: string[];
}): {
  scene: SceneRecord;
  knownAfter: Map<string, Set<string> | null>;
  nextPriorDraws: SceneElement[];
  summary: RepairSummary;
  lintErrors: string[];
} {
  const eng = getEngine();
  const rawLayout = typeof params.rawScene.layout === 'string' && eng.Layout.LAYOUTS.has(params.rawScene.layout)
    ? params.rawScene.layout
    : 'free';

  const rawDraw = Array.isArray(params.rawScene.draw)
    ? params.rawScene.draw
        .filter((e): e is SceneElement => Boolean(e && typeof e === 'object' && typeof (e as SceneElement).t === 'string'))
        .slice(0, 14)
    : [];

  const isTitle = (e: SceneElement) =>
    e.t === 'text' && e.size === 'xl' && (e.at === 'title' || (Array.isArray(e.at) && Number(e.at[1]) < 1.5));

  const arrangedInitial = eng.Layout.arrange(rawDraw, rawLayout);
  const clear = params.isFirst || Boolean(params.rawScene.clear) || arrangedInitial.some(isTitle);

  const effectiveKnown = clear ? new Map<string, Set<string> | null>() : new Map(params.knownBefore);
  const effectivePrior = clear ? [] : params.priorDraws;

  // Run lint verification first (renames invalid ids, reorders forward refs, strips broken nodes)
  const lintRes = eng.Lint.lintScene({ draw: arrangedInitial, say: params.rawScene.say }, effectiveKnown, params.terms);
  const uncovered = lintRes.issues.filter((i) => i.code === 'uncovered_term');
  if (uncovered.length) console.log(`[lint] ${uncovered.length} spoken term(s) not drawn:`, uncovered.map((i) => i.msg).join('; '));
  const lintErrList = eng.Lint.describe(lintRes);

  // Check crowding limit when continuing on non-clear scenes
  let drawAfterCrowd = lintRes.draw;
  if (!clear && effectivePrior.length) {
    const crowded = eng.Layout.crowding(effectivePrior, lintRes.draw, 8);
    if (crowded) {
      // crowding() returns kept prefix + current draw; extract current suffix + keep prefix clean
      const suffixCount = lintRes.draw.length;
      drawAfterCrowd = crowded.slice(Math.max(0, crowded.length - suffixCount));
    }
  }

  // Deterministic bounding-box estimation + overlap/bounds nudging
  const geo = eng.Layout.repairGeometry(drawAfterCrowd, rawLayout, effectivePrior);
  const knownAfter = eng.Lint.knownAfter(geo.draw, effectiveKnown);
  const nextPriorDraws = clear ? [...geo.draw] : [...effectivePrior, ...geo.draw];

  const remainingErrorMsgs = geo.remainingErrors.map((err) => `${err.type}: ${err.a}${err.b ? ` vs ${err.b}` : ''}`);

  let validCheckpoint: SceneCheckpoint | undefined;
  const rawCp = params.rawScene.checkpoint;
  if (rawCp && typeof rawCp === 'object' && !Array.isArray(rawCp)) {
    const cpObj = rawCp as Record<string, unknown>;
    const question = String(cpObj.question || '').trim().slice(0, 180);
    const options = Array.isArray(cpObj.options)
      ? cpObj.options
          .map((o) => String(o || '').trim().slice(0, 90))
          .filter(Boolean)
          .slice(0, 4)
      : [];
    if (question && options.length >= 2) {
      const idxRaw = Number(cpObj.correctIndex);
      const correctIndex = Number.isInteger(idxRaw) && idxRaw >= 0 && idxRaw < options.length ? idxRaw : 0;
      const validIds = new Set(knownAfter.keys());
      const highlightIds = Array.isArray(cpObj.highlightIds)
        ? cpObj.highlightIds.map(String).filter((id) => validIds.has(id)).slice(0, 4)
        : undefined;
      validCheckpoint = {
        id: String(cpObj.id || `chk_${params.rawScene.beat || Date.now().toString(36)}`).slice(0, 32),
        question,
        options,
        correctIndex,
        explanation: String(cpObj.explanation || 'Review the highlighted part of the drawing above.').slice(0, 220),
        ...(highlightIds?.length ? { highlightIds } : {}),
      };
    }
  }

  const scene: SceneRecord = {
    say: String(params.rawScene.say || '').slice(0, 420),
    clear,
    ...(rawLayout !== 'free' ? { layout: rawLayout } : {}),
    draw: geo.draw,
    pause: Math.min(4, Math.max(0, Number(params.rawScene.pause) || 0)),
    beat: Math.min(99, Math.max(0, Math.round(Number(params.rawScene.beat) || 0))),
    inserted: Boolean(params.rawScene.inserted),
    ...(validCheckpoint ? { checkpoint: validCheckpoint, stopAfter: true } : params.rawScene.stopAfter ? { stopAfter: true } : {}),
  };

  return {
    scene,
    knownAfter,
    nextPriorDraws,
    lintErrors: lintErrList,
    summary: {
      nudged: geo.nudged,
      moved: lintRes.moved,
      renamed: lintRes.renamed,
      removedCount: lintRes.removed.length,
      remainingErrorCount: geo.remainingErrors.length,
      localFixed: geo.localFixed,
      remainingErrors: remainingErrorMsgs,
    },
  };
}

export function extractJsonLinesFromBuffer(state: { seen: number }, text: string): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = [];
  const slice = text.slice(state.seen);
  const lines = slice.split('\n');
  if (lines.length < 2) {
    const trimmed = slice.trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        out.push(JSON.parse(trimmed) as Record<string, unknown>);
        state.seen = text.length;
      } catch {
        // incomplete JSON line
      }
    }
    return out;
  }

  const completePart = lines.slice(0, -1).join('\n');
  state.seen += completePart.length + 1;
  for (const rawLine of lines.slice(0, -1)) {
    const cleaned = rawLine
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/```$/, '')
      .trim();
    if (!cleaned.startsWith('{')) continue;
    try {
      out.push(JSON.parse(cleaned) as Record<string, unknown>);
    } catch {
      // skip malformed line
    }
  }
  return out;
}
