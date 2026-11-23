import { GoogleGenAI } from '@google/genai';

export type DecisionEngineChoice = 'auto' | 'gemini' | 'jev';
export type SubjectScope =
  | 'auto'
  | 'math'
  | 'chemistry'
  | 'physics'
  | 'cs'
  | 'biology'
  | 'data'
  | 'humanities';

export type FigureModule =
  | 'flowchart'
  | 'chemistry'
  | 'math_geometry'
  | 'organic_bio'
  | 'cs_traces'
  | 'data_charts';

export interface GenericDecisionQuestion {
  key?: string;
  id?: string;
  type?: 'noul' | 'choice' | 'score';
  instructions?: string;
  question?: string;
  criteria?: unknown;
  options?: string[];
}

export interface UnifiedDecisionAnswer {
  key: string;
  type: 'noul' | 'choice' | 'score';
  answer: string | number | boolean;
  choice?: string;
  noul?: number;
  score?: number;
  confidence: number;
  probabilities?: Record<string, number>;
  legend?: Record<string, string>;
  verdict: 'act' | 'ask' | 'escalate';
}

export interface UnifiedDecisionResponse {
  engineUsed: 'gemini-decision-1' | 'jev-latest';
  latencyMs: number;
  answers: UnifiedDecisionAnswer[];
  answersByKey: Record<string, UnifiedDecisionAnswer>;
}

export interface PreflightRoutingDecision {
  engineUsed: 'gemini-decision-1' | 'jev-latest' | 'manual';
  subject: Exclude<SubjectScope, 'auto'>;
  modules: FigureModule[];
  needsNotes: boolean;
  needsFormulas: boolean;
  needsFlashcards: boolean;
  needsMidCheckpoints: boolean;
  confidence: number;
  latencyMs: number;
}

const SUBJECT_TO_MODULES: Record<Exclude<SubjectScope, 'auto'>, FigureModule[]> = {
  math: ['math_geometry', 'data_charts'],
  chemistry: ['chemistry', 'math_geometry'],
  physics: ['chemistry', 'math_geometry'],
  cs: ['flowchart', 'cs_traces', 'data_charts'],
  biology: ['organic_bio', 'flowchart'],
  data: ['data_charts', 'math_geometry'],
  humanities: ['flowchart', 'data_charts'],
};

function getDecisionsGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function getDecisionAvailability() {
  return {
    geminiDecisions: Boolean(process.env.GEMINI_API_KEY),
    typesafeJev: Boolean(process.env.TYPESAFE_API_KEY),
  };
}

function verdictFromConfidence(conf: number): 'act' | 'ask' | 'escalate' {
  return conf >= 0.8 ? 'act' : conf >= 0.58 ? 'ask' : 'escalate';
}

export async function evaluateWithGeminiDecisions(params: {
  input: string;
  questions: Record<
    string,
    | { type: 'noul'; instructions: string; criteria?: { true_description: string; false_description: string } }
    | { type: 'choice'; instructions: string; criteria: Record<string, string> }
    | { type: 'score'; instructions: string; criteria: string[] }
  >;
}): Promise<UnifiedDecisionResponse> {
  const ai = getDecisionsGeminiClient();
  if (!ai) {
    const err = new Error('GEMINI_API_KEY is not configured on the server for Gemini Decisions API.') as Error & {
      status?: number;
      code?: string;
    };
    err.status = 503;
    err.code = 'not_granted';
    throw err;
  }

  const started = Date.now();
  const result = await ai.decisions.create({
    model: 'gemini-decision-1',
    input: params.input,
    questions: params.questions,
  });

  if (!result.answers) {
    const blockedReason = JSON.stringify(
      (result as unknown as { prompt_feedback?: unknown }).prompt_feedback || 'empty answers'
    );
    const err = new Error(`Gemini Decisions did not return answers (${blockedReason}).`) as Error & {
      status?: number;
    };
    err.status = 400;
    throw err;
  }

  const answers: UnifiedDecisionAnswer[] = [];
  const answersByKey: Record<string, UnifiedDecisionAnswer> = {};

  for (const [key, ans] of Object.entries(result.answers)) {
    if (!ans) continue;
    if (ans.type === 'noul') {
      const item: UnifiedDecisionAnswer = {
        key,
        type: 'noul',
        answer: ans.noul >= 0.5,
        noul: ans.noul,
        confidence: ans.confidence,
        probabilities: { true: ans.noul, false: Math.round((1 - ans.noul) * 10000) / 10000 },
        verdict: verdictFromConfidence(ans.confidence),
      };
      answers.push(item);
      answersByKey[key] = item;
    } else if (ans.type === 'choice') {
      const item: UnifiedDecisionAnswer = {
        key,
        type: 'choice',
        answer: ans.choice,
        choice: ans.choice,
        confidence: ans.confidence,
        probabilities: ans.probabilities,
        verdict: verdictFromConfidence(ans.confidence),
      };
      answers.push(item);
      answersByKey[key] = item;
    } else if (ans.type === 'score') {
      const item: UnifiedDecisionAnswer = {
        key,
        type: 'score',
        answer: ans.score,
        score: ans.score,
        legend: ans.legend,
        confidence: ans.confidence,
        probabilities: ans.probabilities,
        verdict: verdictFromConfidence(ans.confidence),
      };
      answers.push(item);
      answersByKey[key] = item;
    }
  }

  return {
    engineUsed: 'gemini-decision-1',
    latencyMs: Date.now() - started,
    answers,
    answersByKey,
  };
}

export async function evaluateWithTypesafeJev(params: {
  state: string;
  questions: GenericDecisionQuestion[];
}): Promise<UnifiedDecisionResponse> {
  const apiKey = process.env.TYPESAFE_API_KEY;
  if (!apiKey) {
    const err = new Error('TYPESAFE_API_KEY is not configured on the server for TypeSafe JEV.') as Error & {
      status?: number;
      code?: string;
    };
    err.status = 503;
    err.code = 'not_granted';
    throw err;
  }

  const started = Date.now();
  const payloadQuestions = params.questions.map((q, idx) => ({
    id: q.key || q.id || `q_${idx}`,
    type: q.type || (Array.isArray(q.options) ? 'choice' : 'noul'),
    question: q.instructions || q.question || '',
    options:
      q.options ||
      (q.criteria && !Array.isArray(q.criteria) && typeof q.criteria === 'object'
        ? Object.keys(q.criteria as Record<string, string>)
        : undefined),
    criteria: q.criteria,
  }));

  const up = await fetch('https://api.typesafe.ai/v1/systemone', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      state: params.state,
      model: 'jev-latest',
      questions: payloadQuestions,
    }),
    signal: AbortSignal.timeout(5000),
  });

  if (!up.ok) {
    const msg = await up.text().catch(() => `TypeSafe JEV HTTP ${up.status}`);
    const err = new Error(msg.slice(0, 240)) as Error & { status?: number };
    err.status = up.status;
    throw err;
  }

  const raw = (await up.json()) as {
    answers?: Array<{
      id?: string;
      key?: string;
      answer?: string | boolean | number;
      choice?: string;
      noul?: number;
      score?: number;
      confidence?: number;
      probabilities?: Record<string, number>;
      verdict?: 'act' | 'ask' | 'escalate';
    }>;
  };

  const answers: UnifiedDecisionAnswer[] = [];
  const answersByKey: Record<string, UnifiedDecisionAnswer> = {};

  (raw.answers || []).forEach((a, idx) => {
    const qMeta = payloadQuestions[idx];
    const key = String(a.key || a.id || qMeta?.id || `q_${idx}`);
    const conf = typeof a.confidence === 'number' ? a.confidence : 0.85;
    const rawVal = a.choice ?? a.answer ?? '';
    const noulNum =
      typeof a.noul === 'number'
        ? a.noul
        : typeof rawVal === 'boolean'
          ? rawVal
            ? conf
            : 1 - conf
          : rawVal === 'yes' || rawVal === 'true'
            ? conf
            : rawVal === 'no' || rawVal === 'false'
              ? 1 - conf
              : undefined;
    const qType = qMeta?.type === 'score' ? 'score' : qMeta?.type === 'noul' ? 'noul' : 'choice';
    const item: UnifiedDecisionAnswer = {
      key,
      type: qType,
      answer: rawVal,
      choice: typeof a.choice === 'string' ? a.choice : typeof rawVal === 'string' ? rawVal : undefined,
      noul: noulNum,
      score: typeof a.score === 'number' ? a.score : undefined,
      confidence: conf,
      probabilities: a.probabilities,
      verdict: a.verdict || verdictFromConfidence(conf),
    };
    answers.push(item);
    answersByKey[key] = item;
  });

  return {
    engineUsed: 'jev-latest',
    latencyMs: Date.now() - started,
    answers,
    answersByKey,
  };
}

export async function evaluateUnifiedDecision(params: {
  engine: DecisionEngineChoice;
  state: string;
  questions: GenericDecisionQuestion[];
}): Promise<UnifiedDecisionResponse> {
  const avail = getDecisionAvailability();

  const convertToGeminiQuestions = () => {
    const record: Record<
      string,
      | { type: 'noul'; instructions: string; criteria?: { true_description: string; false_description: string } }
      | { type: 'choice'; instructions: string; criteria: Record<string, string> }
      | { type: 'score'; instructions: string; criteria: string[] }
    > = {};
    params.questions.forEach((q, idx) => {
      const rawKey = (q.key || q.id || `q_${idx}`).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64) || `q_${idx}`;
      const instructions = String(q.instructions || q.question || '').trim() || `Evaluate item ${idx + 1}`;
      if (q.type === 'score' && Array.isArray(q.criteria)) {
        record[rawKey] = { type: 'score', instructions, criteria: q.criteria.map(String) };
      } else if (
        q.type === 'choice' ||
        Array.isArray(q.options) ||
        (q.criteria && !Array.isArray(q.criteria) && typeof q.criteria === 'object' && !('true_description' in q.criteria))
      ) {
        const criteria: Record<string, string> = {};
        if (q.criteria && typeof q.criteria === 'object' && !Array.isArray(q.criteria)) {
          for (const [k, v] of Object.entries(q.criteria as Record<string, unknown>)) {
            criteria[k] = String(v ?? '');
          }
        } else if (Array.isArray(q.options)) {
          for (const opt of q.options) {
            criteria[String(opt)] = '';
          }
        }
        if (Object.keys(criteria).length >= 2) {
          record[rawKey] = { type: 'choice', instructions, criteria };
          return;
        }
      }
      const noulCrit =
        q.criteria && typeof q.criteria === 'object' && 'true_description' in (q.criteria as Record<string, unknown>)
          ? (q.criteria as { true_description: string; false_description: string })
          : undefined;
      record[rawKey] = { type: 'noul', instructions, ...(noulCrit ? { criteria: noulCrit } : {}) };
    });
    return record;
  };

  if (params.engine === 'jev') {
    return evaluateWithTypesafeJev({ state: params.state, questions: params.questions });
  }
  if (params.engine === 'gemini') {
    return evaluateWithGeminiDecisions({ input: params.state, questions: convertToGeminiQuestions() });
  }

  // Auto mode: prefer Gemini Decisions when configured, or TypeSafe JEV if configured; fall through cleanly on transient error
  if (avail.geminiDecisions) {
    try {
      return await evaluateWithGeminiDecisions({ input: params.state, questions: convertToGeminiQuestions() });
    } catch (err) {
      if (avail.typesafeJev) {
        return evaluateWithTypesafeJev({ state: params.state, questions: params.questions });
      }
      throw err;
    }
  }

  if (avail.typesafeJev) {
    return evaluateWithTypesafeJev({ state: params.state, questions: params.questions });
  }

  const err = new Error('No decision engine configured (set GEMINI_API_KEY or TYPESAFE_API_KEY).') as Error & {
    status?: number;
    code?: string;
  };
  err.status = 503;
  err.code = 'not_granted';
  throw err;
}

function heuristicFallbackRouting(topic: string, subjectOverride: SubjectScope, gradeLevel: string): PreflightRoutingDecision {
  const started = Date.now();
  // "graph" alone is usually a plot of a function; it only means the data structure next to words like node/edge/bfs.
  const isCs = /\b(binary search|quicksort|merge sort|stack|queue|tree|algorithm|code|loop|array|api|oauth|http|workflow|pipeline|graph (?:traversal|algorithm|theory|node|edge)s?|bfs|dfs|dijkstra|breadth.first|depth.first|nodes?|edges?|vertices)\b/i.test(
    topic
  );
  const isChem = /\b(chem|molecule|bond|reaction|acid|base|benzene|atom|orbital|titration|molar|valence)\w*/i.test(topic);
  const isPhysics = /\b(circuit|resistor|capacitor|battery|voltage|current|ohm|force|gravity|wave|optics|pendulum|engine|piston|motor|gear|pump|turbine|lever|pulley)\w*/i.test(
    topic
  );
  const isBio = /\b(cell|dna|mitochondria|neuron|membrane|osmosis|photosynthesis|mitosis|organelle|enzyme)\w*/i.test(topic);
  const isMath = /\b(math|derivative|integral|geometry|triangle|circle|tangent|pythagor|equation|formula|fraction|calculus|graph|plot|curve|slope|parabola|function|squared|sine|cosine|trigonometr|algebra|matri|vector|probability|limit)\w*|\by\s*=/i.test(
    topic
  );
  const isData = /\b(chart|data|statistic|market|supply|demand|timeline|history|revolution)\w*/i.test(topic);

  const subject: Exclude<SubjectScope, 'auto'> =
    subjectOverride !== 'auto'
      ? subjectOverride
      : isChem
        ? 'chemistry'
        : isBio
          ? 'biology'
          : isPhysics
            ? 'physics'
            : isCs
              ? 'cs'
              : isMath
                ? 'math'
                : isData
                  ? 'data'
                  : 'humanities';

  const modules = new Set<FigureModule>(SUBJECT_TO_MODULES[subject]);
  if (isCs && /\b(workflow|pipeline|http|oauth|sequence|request|protocol)\b/i.test(topic)) modules.add('flowchart');
  if (isMath) modules.add('math_geometry');
  if (isBio) modules.add('organic_bio');
  if (isChem) modules.add('chemistry');
  if (isPhysics) modules.add('chemistry');

  const isQuickSimple = topic.trim().split(/\s+/).length <= 5 && gradeLevel === 'elementary';

  return {
    engineUsed: 'manual',
    subject,
    modules: [...modules],
    needsNotes: !isQuickSimple,
    needsFormulas: isMath || isChem || isPhysics || isCs,
    needsFlashcards: !isQuickSimple && (isBio || isChem || isCs || subject === 'humanities'),
    needsMidCheckpoints: topic.trim().split(/\s+/).length >= 3,
    confidence: 0.72,
    latencyMs: Date.now() - started,
  };
}

export async function routeTopicWithDecisionEngine(params: {
  topic: string;
  gradeLevel: string;
  subjectOverride?: SubjectScope;
  decisionEngine?: DecisionEngineChoice;
  hasAttachment?: boolean;
}): Promise<PreflightRoutingDecision> {
  const { topic, gradeLevel, subjectOverride = 'auto', decisionEngine = 'auto', hasAttachment = false } = params;
  // Free-tier friendly: "auto" uses the local keyword router (0 model calls, no added latency).
  // The AI router only runs when explicitly chosen in Settings, or with WT_AI_ROUTER=1.
  if (decisionEngine === 'auto' && process.env.WT_AI_ROUTER !== '1') {
    return heuristicFallbackRouting(topic, subjectOverride, gradeLevel);
  }
  const avail = getDecisionAvailability();

  const canCallGemini = (decisionEngine === 'auto' || decisionEngine === 'gemini') && avail.geminiDecisions;
  const canCallJev = (decisionEngine === 'auto' || decisionEngine === 'jev') && avail.typesafeJev;

  if (!canCallGemini && !canCallJev) {
    if (decisionEngine === 'jev') {
      const err = new Error('TypeSafe JEV selected, but TYPESAFE_API_KEY is not configured.') as Error & { status?: number };
      err.status = 503;
      throw err;
    }
    return heuristicFallbackRouting(topic, subjectOverride, gradeLevel);
  }

  const started = Date.now();
  const statePayload = JSON.stringify({
    topic,
    gradeLevel,
    subjectOverride,
    hasAttachment,
  });

  const questions: GenericDecisionQuestion[] = [
    {
      key: 'primary_subject',
      type: 'choice',
      instructions:
        'Classify the primary academic subject of `topic` so the whiteboard loads the matching diagram library module.',
      criteria: {
        biology: 'Cells, DNA, anatomy, physiology, ecology, evolution, botany.',
        chemistry: 'Molecules, chemical bonds, stoichiometry, reactions, acids/bases, orbitals.',
        cs: 'Algorithms, data structures, code execution, networking, databases, system workflows.',
        data: 'Statistics, probability charts, economics curves, budgets, comparisons.',
        humanities: 'History timelines, literature, geography, civics, philosophy, concepts.',
        math: 'Algebra, equations, calculus, graphs, fractions, Euclidean geometry.',
        physics: 'Mechanics, forces, waves, optics, thermodynamics, electricity, circuits.',
      },
    },
    {
      key: 'use_flowchart',
      type: 'noul',
      instructions:
        'Would a flowchart, state workflow, or actor sequence diagram clearly illustrate processes or steps in `topic`?',
    },
    {
      key: 'use_chemistry',
      type: 'noul',
      instructions:
        'Does `topic` need molecular structures, chemical reactions, chemical formulas, or electrical circuit diagrams?',
    },
    {
      key: 'use_math_geometry',
      type: 'noul',
      instructions:
        'Does `topic` benefit from plotted math curves, geometric triangle/circle constructions, or stacked fraction equations?',
    },
    {
      key: 'use_organic_bio',
      type: 'noul',
      instructions:
        'Does `topic` benefit from biological/organic diagrams such as cells, mitochondria, DNA strands, neurons, or membranes?',
    },
    {
      key: 'use_cs_traces',
      type: 'noul',
      instructions:
        'Does `topic` need code step tracing or live array, linked list, tree, stack, queue, or graph data structures?',
    },
    {
      key: 'use_data_charts',
      type: 'noul',
      instructions: 'Would quantitative bar/pie charts, tables, or historical timelines strengthen the explanation?',
    },
    {
      key: 'needs_notes',
      type: 'noul',
      instructions:
        'Should this lesson generate structured bullet takeaways alongside the whiteboard animation? Answer false only for very trivial one-step questions.',
    },
    {
      key: 'needs_formulas',
      type: 'noul',
      instructions:
        'Does `topic` involve mathematical equations, formal laws, time complexity formulas, or quantitative rules worth saving in a formula sheet?',
    },
    {
      key: 'needs_flashcards',
      type: 'noul',
      instructions:
        'Does `topic` introduce key vocabulary, mechanisms, or multi-part concepts that benefit from active-recall flashcards?',
    },
    {
      key: 'needs_mid_checkpoints',
      type: 'noul',
      instructions:
        'Would pausing mid-lesson for 1 or 2 quick multiple-choice comprehension checkpoints meaningfully improve understanding of `topic`?',
    },
  ];

  // The router is an extra model call before planning: cap its wait and fall back to heuristics.
  const ROUTER_TIMEOUT_MS = 4000;
  let response: Awaited<ReturnType<typeof evaluateUnifiedDecision>>;
  try {
    response = await Promise.race([
      evaluateUnifiedDecision({ engine: decisionEngine, state: statePayload, questions }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('router timeout')), ROUTER_TIMEOUT_MS)
      ),
    ]);
  } catch {
    return heuristicFallbackRouting(topic, subjectOverride, gradeLevel);
  }

  const byKey = response.answersByKey;
  const subRaw = String(byKey.primary_subject?.choice || 'math') as Exclude<SubjectScope, 'auto'>;
  const subject: Exclude<SubjectScope, 'auto'> =
    subjectOverride !== 'auto'
      ? subjectOverride
      : ['math', 'chemistry', 'physics', 'cs', 'biology', 'data', 'humanities'].includes(subRaw)
        ? subRaw
        : 'math';

  const modules = new Set<FigureModule>(SUBJECT_TO_MODULES[subject]);
  if ((byKey.use_flowchart?.noul ?? 0) >= 0.55) modules.add('flowchart');
  if ((byKey.use_chemistry?.noul ?? 0) >= 0.55) modules.add('chemistry');
  if ((byKey.use_math_geometry?.noul ?? 0) >= 0.55) modules.add('math_geometry');
  if ((byKey.use_organic_bio?.noul ?? 0) >= 0.55) modules.add('organic_bio');
  if ((byKey.use_cs_traces?.noul ?? 0) >= 0.55) modules.add('cs_traces');
  if ((byKey.use_data_charts?.noul ?? 0) >= 0.55) modules.add('data_charts');

  const needsNotes = (byKey.needs_notes?.noul ?? 0.8) >= 0.45;
  const needsFormulas = (byKey.needs_formulas?.noul ?? 0.6) >= 0.52;
  const needsFlashcards = (byKey.needs_flashcards?.noul ?? 0.65) >= 0.5;
  const needsMidCheckpoints = (byKey.needs_mid_checkpoints?.noul ?? 0.78) >= 0.48;

  return {
    engineUsed: subjectOverride !== 'auto' && !avail.geminiDecisions && !avail.typesafeJev ? 'manual' : response.engineUsed,
    subject,
    modules: [...modules],
    needsNotes,
    needsFormulas,
    needsFlashcards,
    needsMidCheckpoints,
    confidence: byKey.primary_subject?.confidence ?? 0.85,
    latencyMs: Date.now() - started,
  };
}
