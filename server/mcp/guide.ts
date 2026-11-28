// The scene grammar handed to the chat's own model (ChatGPT, Claude) so it can write lessons itself.
// The element reference is shared with the website's Gemini prompts; only the framing differs, because
// here the scenes arrive as tool arguments instead of streamed JSON lines.
import {
  CHEMISTRY_CIRCUIT_SPEC,
  DATA_SPEC,
  DS_SPEC,
  FREEFORM_SPEC,
  getEngine,
  MATH_GEOMETRY_SPEC,
  ORGANIC_BIO_SPEC,
  WORKFLOW_SEQUENCE_SPEC,
} from '../engineBridge.ts';

const BASICS = `HOW TO WRITE A WHITEBOARD LESSON for the draw_lesson tool.

You are the teacher. Each scene is what you say (the caption) plus what you draw while saying it.
Scene: {"say":"one or two short sentences","clear":true,"draw":[element, ...]}

TEACHING RULES
- 5 to 8 scenes. Hook first, build the mechanism step by step, finish with a summary.
- Start from what the learner already knows and aim at what confused them in this conversation.
- "say": 12 to 26 plain words. Define a term before using it.
- 1 to 4 elements per scene. Everything that stands for a thing needs a short "label" (4 words at most).
- The first scene starts with a title: {"t":"text","text":"...","at":"title","size":"xl"}.
- "clear":true wipes the board; "clear":false keeps earlier drawings so you can add to them.
- Write "say" and labels in the learner's language.

PLACEMENT
- The board is a grid of columns A-L by rows 1-7. Row 1 is the title row.
- Give EVERY figure an "at": a span such as "B3:E5" (preferred), or a slot: "title","left","center","right","full".
- Spans must not overlap each other, including spans of drawings kept with clear:false. Leave a free column between neighbours.
- Arrows, lines, tags and highlights take no span: they point at ids with "from"/"to"/"target".
- Give figures a short unique "id" (letters, digits, underscore) and draw them before anything that points at them.

INSIDE "group" parts, coordinates are 0..100 and "at" is the CENTRE of a rect, circle or ellipse.

BASIC ELEMENTS (colors: ink, blue, red, green, orange, purple)
- {"t":"text","text":"...","at":"B6:K6","size":"m"}   sizes s|m|l|xl
- {"t":"box","id":"a","at":"B3:D4","label":"Input","color":"blue"}   also "pill","circle","diamond","cylinder","cloud","ellipse"
- {"t":"icon","id":"sun","name":"sun","at":"B2:C3","label":"Sunlight"}
- {"t":"arrow","from":"a","to":"b","label":"sends","flow":true}
- {"t":"tag","to":"id.part","text":"Part name"}
- {"t":"highlight","target":"a","pulse":true}
- {"t":"erase","target":"a"}, {"t":"move","target":"a","to":"right"}, {"t":"zoom","target":"a","k":1.5}
- {"t":"equation","at":"C3:J5","lines":["F = m a","a = F / m"],"hl":1}

EXAMPLE (the "scenes" argument of draw_lesson)
[{"say":"Plants make their own food. Let's see what goes in.","clear":true,"draw":[
  {"t":"text","text":"Photosynthesis","at":"title","size":"xl"},
  {"t":"icon","id":"sun","name":"sun","at":"B3:C4","label":"Sunlight"},
  {"t":"box","id":"leaf","at":"F3:H5","label":"Leaf","color":"green"},
  {"t":"arrow","from":"sun","to":"leaf","label":"energy"}]},
 {"say":"Inside the leaf that energy turns water and carbon dioxide into sugar.","clear":false,"draw":[
  {"t":"box","id":"sugar","at":"J3:L5","label":"Sugar","color":"orange"},
  {"t":"arrow","from":"leaf","to":"sugar","label":"makes"}]}]`;

let cached: string | null = null;

export function whiteboardGuide(): string {
  if (cached) return cached;
  const icons = getEngine().ICON_NAMES;
  cached = [
    BASICS,
    FREEFORM_SPEC,
    WORKFLOW_SEQUENCE_SPEC,
    DS_SPEC,
    MATH_GEOMETRY_SPEC,
    CHEMISTRY_CIRCUIT_SPEC,
    ORGANIC_BIO_SPEC,
    DATA_SPEC,
    icons ? `ICON NAMES: ${icons}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
  return cached;
}
