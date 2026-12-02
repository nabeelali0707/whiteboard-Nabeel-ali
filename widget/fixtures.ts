// draw_lesson arguments as a chat model would write them, for the 5 test topics in PLUGIN_PLAN.md.
// Used by the local test host (/mcp/test-host?topic=rag) and by server/mcp/lesson.test.ts.
type El = Record<string, unknown> & { t: string };
const title = (text: string): El => ({ t: 'text', text, at: 'title', size: 'xl' });
const scene = (say: string, clear: boolean, ...draw: El[]) => ({ say, clear, draw });
const box = (id: string, at: string, label: string, color = 'blue'): El => ({ t: 'box', id, at, label, color });
const arrow = (from: string, to: string, label?: string): El => ({ t: 'arrow', from, to, ...(label ? { label } : {}) });

export const FIXTURES = {
  engine: {
    title: 'How a diesel engine ignites fuel',
    topic: 'why a diesel engine needs no spark plug',
    scenes: [
      scene('A diesel engine has no spark plug. So what lights the fuel?', true, title('Diesel ignition'), {
        t: 'group',
        id: 'cyl',
        at: 'D2:I7',
        label: 'Cylinder',
        parts: [
          { n: 'wall', s: 'path', d: 'M 25 10 L 25 90 M 75 10 L 75 90 M 25 10 L 75 10', c: 'ink' },
          { n: 'piston', s: 'rect', at: [50, 70], w: 44, h: 16, c: 'blue', fill: true },
          { n: 'rod', s: 'path', d: 'M 50 78 L 50 98', c: 'ink' },
        ],
      }),
      scene('First the piston squeezes only air into a very small space.', false, { t: 'tag', to: 'cyl.piston', text: 'Piston' }),
      scene('Squeezing air that hard makes it extremely hot, hot enough to light fuel.', true,
        box('air', 'B3:D5', 'Cool air'), box('hot', 'H3:K5', 'Hot air', 'red'), arrow('air', 'hot', 'compress')),
      scene('Then fuel is sprayed into the hot air and it ignites by itself.', true,
        box('fuel', 'B3:D5', 'Fuel spray', 'orange'), box('fire', 'H3:K5', 'Ignition', 'red'), arrow('fuel', 'fire', 'hot air')),
      scene('The expanding gas pushes the piston down, and that push turns the wheels.', true, {
        t: 'flowchart',
        id: 'cycle',
        at: 'B3:K5',
        dir: 'row',
        nodes: [
          { id: 'i', label: 'Intake' },
          { id: 'c', label: 'Compress' },
          { id: 'p', label: 'Power', c: 'red' },
          { id: 'e', label: 'Exhaust' },
        ],
        edges: [['i', 'c'], ['c', 'p'], ['p', 'e']],
      }),
    ],
  },
  rag: {
    title: 'How RAG works',
    topic: 'retrieval augmented generation',
    scenes: [
      scene('A language model only knows what it saw in training. RAG lets it look things up.', true,
        title('Retrieval augmented generation'), box('q', 'B3:D5', 'Question'), box('llm', 'H3:K5', 'Model', 'purple'), arrow('q', 'llm')),
      scene('First your documents are cut into small chunks and stored as vectors.', true,
        box('docs', 'A3:C5', 'Documents'), box('chunks', 'E3:H5', 'Chunks', 'orange'),
        { t: 'cylinder', id: 'db', at: 'J3:L5', label: 'Vector store' }, arrow('docs', 'chunks', 'split'), arrow('chunks', 'db', 'embed')),
      scene('When you ask something, the closest chunks are fetched from the store.', true,
        box('q2', 'A3:C5', 'Question'), { t: 'cylinder', id: 'db2', at: 'E3:G5', label: 'Vector store' },
        box('top', 'J3:L5', 'Top chunks', 'green'), arrow('q2', 'db2', 'search'), arrow('db2', 'top')),
      scene('The model gets your question and those chunks together, then answers.', true,
        box('ctx', 'A3:C5', 'Chunks and question', 'green'), box('m2', 'E3:H5', 'Model', 'purple'),
        box('ans', 'J3:L5', 'Grounded answer', 'blue'), arrow('ctx', 'm2'), arrow('m2', 'ans')),
      scene('So RAG is: search first, then write using what you found.', true, {
        t: 'equation',
        at: 'C3:J5',
        lines: ['RAG = retrieve + generate'],
      }),
    ],
  },
  parabola: {
    title: 'The graph of y = x²',
    topic: 'why y = x squared makes a U shape',
    scenes: [
      scene('Let us see why y equals x squared makes a U shape.', true, title('y = x squared'), {
        t: 'table',
        at: 'C3:J5',
        rows: [['x', '-2', '-1', '0', '1', '2'], ['y', '4', '1', '0', '1', '4']],
        header: true,
      }),
      scene('Plot those points and join them with a smooth curve.', true, {
        t: 'graph', id: 'g', at: 'C2:J7', fn: 'x^2', xrange: [-3, 3], yrange: [-1, 9], xlabel: 'x', ylabel: 'y',
      }),
      scene('The lowest point is zero, because a square is never negative.', false, { t: 'tag', to: 'g.origin', text: 'Lowest point' }),
      scene('Minus two and two give the same height, so the curve is symmetric.', true, {
        t: 'equation', at: 'C3:J5', lines: ['(-2)² = 4', '2² = 4'],
      }),
    ],
  },
  photosynthesis: {
    title: 'Photosynthesis',
    topic: 'how plants make food',
    scenes: [
      scene('Plants make their own food. Let us see what goes in.', true, title('Photosynthesis'),
        { t: 'icon', id: 'sun', name: 'sun', at: 'B3:C4', label: 'Sunlight' }, box('leaf', 'F3:H5', 'Leaf', 'green'), arrow('sun', 'leaf', 'energy')),
      scene('The leaf also takes in water from the roots and carbon dioxide from air.', false,
        box('co2', 'B6:C7', 'CO2'), box('water', 'J6:K7', 'Water'), arrow('co2', 'leaf'), arrow('water', 'leaf')),
      scene('Inside chloroplasts those ingredients become sugar, and oxygen is released.', true, {
        t: 'chemistry', id: 'rx', at: 'B3:K5', kind: 'reaction', reactants: ['6CO₂', '6H₂O'], products: ['C₆H₁₂O₆', '6O₂'], reagent: 'Sunlight',
      }),
      scene('The sugar feeds the plant, and the oxygen is what we breathe.', true,
        box('sugar', 'B3:D5', 'Sugar: plant food', 'orange'), box('o2', 'H3:K5', 'Oxygen: our air', 'blue')),
    ],
  },
  binary: {
    title: 'Binary search',
    topic: 'finding 16 in a sorted list',
    scenes: [
      scene('We want to find sixteen in a sorted list without checking every item.', true, title('Binary search'), {
        t: 'array', id: 'arr', at: 'B3:K5', items: [2, 5, 8, 12, 16, 23, 38], ptr: { lo: 0, hi: 6 },
      }),
      scene('Look at the middle item, twelve. Sixteen is bigger.', false, {
        t: 'arrayState', target: 'arr', range: [0, 6], probe: 3, found: false,
      }),
      scene('So throw away the left half and keep only the right side.', false, {
        t: 'arrayState', target: 'arr', range: [4, 6], probe: 5, found: false,
      }),
      scene('The new middle is twenty three, too big, so we land on sixteen.', false, {
        t: 'arrayState', target: 'arr', range: [4, 4], probe: 4, found: true,
      }),
      scene('Each step halves the list, so even a million items take about twenty steps.', true, {
        t: 'equation', at: 'C3:J5', lines: ['steps ≈ log₂(n)', 'n = 1,000,000 → 20'],
      }),
    ],
  },
};

// quiz_me arguments, for /mcp/test-host?topic=quiz
export const QUIZ = {
  title: 'Binary search check',
  questions: [
    {
      question: 'The middle item is smaller than the target. What moves?',
      options: ['low moves to mid + 1', 'high moves to mid - 1', 'nothing moves'],
      correctIndex: 0,
      explanation: 'Everything up to mid is too small, so low jumps past it.',
    },
    {
      question: 'What must be true of the list first?',
      options: ['It is short', 'It is sorted'],
      correctIndex: 1,
      explanation: 'Throwing away half only works when the order is known.',
    },
  ],
};
