import type { GradeLevel, LessonLang, LessonPlan, WhiteboardScene } from '../types/whiteboard';

declare global {
  interface Window {
    ICON_NAMES?: string;
    iconExtras?: (q: string) => string;
    Layout?: {
      LAYOUTS: Set<string>;
      SLOTS: Record<string, unknown>;
      arrange: (draw: unknown[], layout: string) => unknown[];
      crowding: (prefix: unknown[], draw: unknown[]) => unknown[] | null;
      check: (els: unknown[], opts?: unknown) => unknown[];
      nudge: (scene: unknown) => number;
    };
  }
}

const CORE_SPEC = `You teach through drawings on a whiteboard. Return ONLY JSON objects, one per line, no markdown. First line: {"title":"short title","lang":"en"}. Then scenes: {"say":"spoken explanation","clear":true,"layout":"hero","draw":[...],"pause":2}.
SCENES: 8 to 14 short beats unless a lesson plan is supplied. Hook curiosity, build one idea at a time, recap. Say 10 to 25 words per scene; define terms before using them. Use 1 to 4 elements per scene. An optional cue copies a phrase in say and starts that element when spoken. Pause 0 to 3 seconds after a key step. Labels up to 3 words, titles up to 6; use the lesson language throughout.
Keep one concrete system or worked example across several beats with clear:false; clear:true starts a new board. Keep at most 8 figures visible. Animate a meaningful change, not ornamental motion. Reuse ids to replace a figure; move changes its position; highlight signals a part being explained. Use the same words and colours for the same actors.
FIGURES: use an icon only when it is exactly the object discussed; otherwise draw a group. Never substitute a loosely related icon or an empty box for a real object. Every drawing must explain the narration.
PLACEMENT: let the renderer place and size figures. at may be title, left, center, right, tl, tc, tr, bl, bc, br, full. size/w/h/r are upper bounds in cells. Or omit at and use scene layout: row (wrap after 4), column, compare (figure side:a or side:b), cycle (clockwise), hero (main figure plus tags), free. Explicit coordinates [x,y] remain supported on a 12 by 7 board in layout:free; aim within x 0.7..11.3 and y 0.7..6.3.
CONNECTIONS: give figures unique ids (no dots or @); draw them before connectors. arrow/line from and to accept ids, id.part, or coordinates. Missing targets are skipped. Tags point into named parts.
ELEMENTS (optional id, color, cue; colours ink, blue, red, green, orange, purple):
{"t":"text","text":"How it works","at":"title","size":"xl"} size s|m|l|xl; align left|center; underline optional.
{"t":"box","at":"left","w":3,"h":1.5,"round":true,"label":"Stage"} and {"t":"circle","at":"right","r":1,"label":"Set"}.
{"t":"ellipse","rx":1.5,"ry":1,"label":"Region"}; poly uses pts:[[0,90],[50,10],[100,90]] in local 0..100 or sides:5,r:1. Shapes diamond, cylinder, cloud, star take size, label, fill and at too.
{"t":"icon","name":"cell","at":"center","size":3,"id":"cell1","label":"Cell"} optional anim:spin|bob|pulse.
{"t":"group","id":"v","at":"center","size":3,"label":"Volcano","parts":[{"n":"cone","s":"poly","pts":[[8,92],[40,30],[60,30],[92,92]],"c":"ink","fill":true},{"n":"vent","s":"line","from":[50,78],"to":[50,30],"c":"red"}]} Custom local 0..100 drawing, at most 24 parts.
{"t":"turtle","id":"flower","at":"center","size":3,"label":"Flower","program":[["color","orange"],["repeat",8,[["name","petal"],["arc",40,60],["lt",120],["arc",40,60],["lt",120],["rt",45]]],["pu"],["goto",0,0],["text","8 petals"]]} Turtle graphics, like Python turtle: fd/bk n, rt/lt deg, arc r deg (r>0 bends left), circle r, pu, pd, goto x y, seth deg, color c, fill true|false, name id (names the next stroke for tags; in a loop they become id, id2, id3...), text s, repeat n [...]. Any units; the renderer runs the program and fits it. Use it for anything with repetition or symmetry (polygons, petals, gears, spirals, fractal steps, orbits) instead of computing coordinates.
{"t":"arrow","from":"a","to":"b","label":"causes","flow":true}
{"t":"tag","text":"Vent","to":"v.vent"}
{"t":"highlight","target":"v.vent","pulse":true}
{"t":"erase","target":"v.vent"}
{"t":"animate","target":"v","anim":"pulse"}
{"t":"move","target":"v","to":"right","ms":1500}
{"t":"zoom","target":"v.vent","k":1.6}
{"t":"wave","w":4,"amp":0.5,"cycles":6,"label":"Light","arrow":true}`;

const DS_SPEC = `DATA STRUCTURE ELEMENTS (draw these for computer science):
{"t":"array","at":[6,2.5],"items":[2,5,8,12,16,23,38],"hl":[3],"ptr":{"lo":0,"mid":3,"hi":6},"id":"arr"}
{"t":"arrayState","target":"arr","range":[4,6],"probe":5,"cue":"new middle"}
{"t":"list","at":[6,2.5],"items":["A","B","C","D"],"hl":[1],"ptr":{"head":0},"double":false}
{"t":"tree","at":[6,3.5],"nodes":[8,3,10,1,6,null,14],"hl":[1]}
{"t":"stack","at":[3,3.5],"items":["a","b","c"],"hl":[2]} and {"t":"queue","at":[6,3.5],"items":[4,7,9]}
{"t":"net","at":[6,3.5],"nodes":["A","B","C","D"],"edges":[["A","B",4],["A","C"],["B","D"]],"directed":false,"hl":["A"],"r":2}
{"t":"code","at":[6,3.5],"lines":["lo, hi = 0, n-1","while lo <= hi:","  mid = (lo+hi)//2"],"mark":2}`;

const MATH_SPEC = `MATHS: use labelled quantities and a concrete worked example.
{"t":"graph","id":"g","w":5,"h":3,"fn":"x^2-2","xrange":[-3,3],"yrange":[-2,7],"xlabel":"x","ylabel":"y","ticks":true}
{"t":"graphSecant","target":"g","from":0.5,"to":0.75}
{"t":"graph","id":"cmp","curves":[{"fn":"sin(x)","color":"blue"},{"fn":"cos(x)","color":"red"}],"xrange":[-3.2,3.2]} Up to 6 curves on one axes. fn knows + - * / ^, sin cos tan exp log ln sqrt abs, pi, e. Never compute curve points yourself; the renderer samples fn exactly.
{"t":"graph","id":"plane","xrange":[-1.5,1.5],"yrange":[-1.5,1.5],"vectors":[{"to":[1,0],"label":"q1","color":"blue"},{"to":[0,1],"label":"q2","color":"red"}],"points":[{"at":[0.7,0.7],"label":"P"}]} A coordinate plane: vectors and points use real data coordinates and the axes keep equal scale. Use this for vectors, rotations, points and lines; never fake them with fn. Parts plane.v1, plane.p1 can be tagged.
{"t":"numberline","min":-3,"max":3,"step":1,"marks":[{"value":2,"label":"x"}],"range":[0,2]}
{"t":"angle","at":"tri.A","deg":[0,60],"label":"60°"}
{"t":"brace","from":[2,4],"to":[5,4],"label":"Length"}`;

const DATA_SPEC = `DATA:
{"t":"bars","labels":["A","B"],"values":[3,5],"hl":1} or t:pie
{"t":"graph","curves":[{"points":[[2000,1.2],[2010,3.5],[2020,4.1]],"color":"blue"}],"xlabel":"year","ylabel":"GDP"} Measured data as a line plot: give the real data points, the renderer picks axes and ticks.
{"t":"table","rows":[["Item","Value"],["A","3"]],"header":true,"hl":[1,1]}
{"t":"timeline","events":[{"date":"1789","label":"Revolution"},{"date":"1792","label":"Republic"}]}`;

const KID_SPEC = `YOUNG LEARNERS: use everyday objects and short words. {"t":"mascot","at":"bl","mood":"wow","say":"Look closely!"} is Prof. Dot; {"t":"bubble","text":"What changes?","at":"tr","to":"v.vent"} points at a figure.`;

export function csHeuristic(q: string): boolean {
  return /\b(binary search|quicksort|quick sort|mergesort|merge sort|bubble sort|insertion sort|heap|stack|queue|linked list|binary tree|bst|avl|trie|graph|dijkstra|bfs|dfs|hash ?table|hashmap|recursion|dynamic programming|big o|time complexity|algorithm|data structure|sorting|pointer)\b/i.test(
    q
  );
}

const GRADE_HINTS: Record<GradeLevel, string> = {
  elementary:
    'AUDIENCE: Elementary learner (ages 8–11). Use everyday concrete metaphors, simple words under 15 words per sentence, warm curiosity, and Prof. Dot mascot in the opening or closing scene. Avoid dense jargon.',
  high_school:
    'AUDIENCE: High school student. Clear conceptual intuition first, then accurate mechanisms, defined vocabulary, and worked numerical or diagram examples.',
  university:
    'AUDIENCE: University / advanced learner. First-principles rigor, formal variables, edge cases, complexity or mathematical derivations, and precise terminology.',
  visual:
    'AUDIENCE: Visual intuition first. Prioritize clear diagrams, spatial movement, compare/cycle layouts, and minimal text clutter.',
};

const LANG_NAMES: Record<LessonLang, string> = {
  en: 'English',
  hi: 'Hindi (Devanagari script)',
  ar: 'Arabic',
  ur: 'Urdu',
  es: 'Spanish',
  fr: 'French',
};

export function buildPlanPrompt(topic: string, gradeLevel: GradeLevel, lang: LessonLang): string {
  const cs = csHeuristic(topic);
  return `Plan a short whiteboard lesson. Reply with ONE JSON object on one line: {"title":"short title","lang":"${lang}","goal":"learning goal","beats":["..."],"terms":["..."],"stage":"one concrete system or worked example retained on the board","visuals":[{"beat":1,"figure":"what to draw","layout":"hero"}]}.
Language: ${LANG_NAMES[lang]}. Choose 6 to 8 beats, each one idea in at most 14 words, hook first and recap last. Terms have at most 3 words.
${GRADE_HINTS[gradeLevel]}
${cs ? 'This is a Computer Science / DSA topic: include intuition, ready-made data structure setup, step-by-step small trace, short pseudocode, time/space complexity, edge case, and recap.' : ''}

TOPIC: ${topic}`;
}

export function buildLessonPrompt(
  topic: string,
  plan: LessonPlan | null,
  gradeLevel: GradeLevel,
  lang: LessonLang
): string {
  const isCS = csHeuristic(topic);
  const isMath =
    /\b(math|derivative|integral|geometry|pythagor|equation|fraction|angle|calculus|compound interest|probability|matrix|vector|algebra)\w*/i.test(
      topic
    );
  const isData = /\b(data|statistic|chart|economic|supply|demand|timeline|revolution|interest|probability|history)\w*/i.test(
    topic
  );
  const icons = typeof window.ICON_NAMES === 'string' ? window.ICON_NAMES : '';
  const extras = typeof window.iconExtras === 'function' ? window.iconExtras(topic) : '';

  let prompt = CORE_SPEC;
  if (icons) prompt += `\nAvailable icon names: ${icons}`;
  if (extras) prompt += `\nMore icons for this topic: ${extras}`;
  if (isCS) prompt += `\n${DS_SPEC}`;
  if (isMath) prompt += `\n${MATH_SPEC}`;
  if (isData) prompt += `\n${DATA_SPEC}`;
  if (gradeLevel === 'elementary') prompt += `\n${KID_SPEC}`;

  prompt += `\n\nTOPIC: ${topic}\nLanguage: ${LANG_NAMES[lang]} (set "lang":"${lang}" on first line).\n${GRADE_HINTS[gradeLevel]}`;

  if (plan) {
    prompt += `\n\nLESSON PLAN (follow this sequence). First line: ${JSON.stringify({
      title: plan.title,
      lang: plan.lang || lang,
    })}.\nGoal: ${plan.goal}`;
    if (plan.stage) prompt += `\nKeep this worked example: ${plan.stage}`;
    prompt += `\nBeats (one scene per beat, carry beat:N):\n${plan.beats
      .map((b, i) => {
        const v = (plan.visuals || []).find((x) => x.beat === i + 1);
        return `${i + 1}. ${b}${v ? ` | Draw: ${v.figure} | Layout: ${v.layout}` : ''}`;
      })
      .join('\n')}`;
    if (plan.terms.length) {
      prompt += `\nKey terms: ${plan.terms.join(', ')}. Define each before using it.`;
    }
  }

  return prompt;
}

export function buildFollowUpPrompt(
  question: string,
  lessonTitle: string,
  sceneContext: string,
  lang: string,
  focusedPart?: { id: string; label: string } | null
): string {
  return `You are the teacher in an active whiteboard lesson titled "${lessonTitle}".
Language: ${lang || 'en'}.
Recent scenes:
${sceneContext}
${focusedPart ? `\nThe student clicked directly on the drawn element: "${focusedPart.label}" (id: ${focusedPart.id}). Address that exact element.\n` : ''}
Student's question: "${question}"

Answer directly with ONLY 1 or 2 JSON scene lines (no markdown):
{"say":"clear spoken answer in 10 to 25 words","clear":true,"layout":"hero","draw":[...]}`;
}

export function makeJsonLineExtractor() {
  let seen = 0;
  return function extract(text: string): Record<string, unknown>[] {
    const out: Record<string, unknown>[] = [];
    const lines = text.slice(seen).split('\n');
    if (lines.length < 2) {
      // Wait for newline or try full buffer if complete JSON object at end
      const trimmed = text.slice(seen).trim();
      if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
        try {
          out.push(JSON.parse(trimmed));
          seen = text.length;
        } catch {
          // wait for more
        }
      }
      return out;
    }

    const completePart = lines.slice(0, -1).join('\n');
    seen += completePart.length + 1;
    for (const rawLine of lines.slice(0, -1)) {
      const cleaned = rawLine
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/```$/, '')
        .trim();
      if (!cleaned.startsWith('{')) continue;
      try {
        out.push(JSON.parse(cleaned));
      } catch {
        // ignore partial line
      }
    }
    return out;
  };
}

export function normalizeScene(raw: Record<string, unknown>, isFirst: boolean): WhiteboardScene {
  const layoutName =
    typeof raw.layout === 'string' && window.Layout?.LAYOUTS?.has(raw.layout) ? raw.layout : 'free';
  const rawDraw = Array.isArray(raw.draw)
    ? raw.draw.filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object')).slice(0, 14)
    : [];
  const arranged = window.Layout?.arrange ? window.Layout.arrange(rawDraw, layoutName) : rawDraw;
  const isTitle = (e: Record<string, unknown>) =>
    e.t === 'text' && e.size === 'xl' && Array.isArray(e.at) && Number(e.at[1]) < 1.5;

  return {
    say: String(raw.say || '').slice(0, 420),
    clear: isFirst || (arranged as Record<string, unknown>[]).some(isTitle) || Boolean(raw.clear),
    layout: layoutName !== 'free' ? layoutName : undefined,
    draw: arranged as WhiteboardScene['draw'],
    pause: Math.min(4, Math.max(0, Number(raw.pause) || 0)),
    beat: Math.min(99, Math.max(0, Math.round(Number(raw.beat) || 0))),
    inserted: false,
  };
}
