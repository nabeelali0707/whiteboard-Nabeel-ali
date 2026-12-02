import crypto from 'node:crypto';
import { geminiLimiter } from './limiter.ts';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  buildLessonCacheKey,
  getCachedLesson,
  getExampleScenes,
  setCachedLesson,
} from './cache.ts';
import {
  routeTopicWithDecisionEngine,
  type DecisionEngineChoice,
  type PreflightRoutingDecision,
  type SubjectScope,
} from './decision.ts';
import {
  buildBatchRepairPrompt,
  buildServerLessonPromptParts,
  buildServerPlanPrompt,
  buildVariationScenePrompt,
  extractJsonLinesFromBuffer,
  getEngine,
  repairSceneWithEngine,
  type RepairSummary,
  type SceneElement,
  type SceneRecord,
} from './engineBridge.ts';

export interface MultimodalAttachment {
  name: string;
  mimeType: string;
  base64Data: string;
}

export interface CustomEndpointConfig {
  id?: string;
  label?: string;
  kind?: string;
  baseUrl: string;
  modelId: string;
  deepModelId?: string;
}

export interface ProviderRequestConfig {
  provider: string;
  model?: string;
  tier: 'quick' | 'default' | 'complex';
  customEndpoint?: CustomEndpointConfig;
}

export interface EnvProviderDef {
  id: string;
  label: string;
  envKey?: string;
  base?: string;
  models: Array<{ id: string; label: string; description: string }>;
}

export const GEMINI_MODELS = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    description: 'Fast, expressive reasoning for diagrams, STEM, and live narration.',
    tiers: { quick: 'gemini-4-hydrogen', default: 'gemini-4-hydrogen', complex: 'gemini-4-hydrogen' },
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash Lite',
    description: 'Ultra-lightweight model for rapid drafts and quick clarifications.',
    tiers: { quick: 'gemini-3.1-flash-lite', default: 'gemini-3.1-flash-lite', complex: 'gemini-4-hydrogen' },
  },
];

export const OPTIONAL_ENV_PROVIDERS: EnvProviderDef[] = [
  {
    id: 'anthropic',
    label: 'Anthropic Claude',
    envKey: 'ANTHROPIC_API_KEY',
    models: [
      { id: 'claude-sonnet-4-5', label: 'Claude Sonnet 4.5', description: 'Balanced reasoning and visual planning' },
      { id: 'claude-haiku-4-5', label: 'Claude Haiku 4.5', description: 'Low-latency lesson generation' },
    ],
  },
  {
    id: 'openai',
    label: 'OpenAI',
    envKey: 'OPENAI_API_KEY',
    base: 'https://api.openai.com/v1',
    models: [
      { id: 'gpt-4o', label: 'GPT-4o', description: 'Multimodal general teaching model' },
      { id: 'gpt-4o-mini', label: 'GPT-4o Mini', description: 'Fast responses and quick checks' },
    ],
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    envKey: 'OPENROUTER_API_KEY',
    base: 'https://openrouter.ai/api/v1',
    models: [
      { id: 'google/gemini-2.5-flash', label: 'OpenRouter Gemini Flash', description: 'Fast routed lesson writer' },
    ],
  },
  {
    id: 'ollama',
    label: 'Ollama (Local Server)',
    base: process.env.OLLAMA_HOST ? `${process.env.OLLAMA_HOST.replace(/\/$/, '')}/v1` : '',
    models: process.env.OLLAMA_MODEL
      ? [{ id: process.env.OLLAMA_MODEL, label: process.env.OLLAMA_MODEL, description: 'Local Ollama model' }]
      : [],
  },
];

export function isValidHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const msg = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number; code?: number }).status || (err as { code?: number }).code;
  return status === 429 || /\b429\b|RESOURCE_EXHAUSTED|quota|rate limit/i.test(msg);
}

/** Seconds the API asks us to wait ("retryDelay":"23s" or "retry in 23.4s"), or null. */
export function quotaRetryDelaySeconds(err: unknown): number | null {
  const msg = err instanceof Error ? err.message : String(err);
  const m = /retryDelay"?\s*[:=]\s*"?(\d+(?:\.\d+)?)s|retry in (\d+(?:\.\d+)?)s/i.exec(msg);
  return m ? Number(m[1] || m[2]) : null;
}

function isTransientError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  // Quota errors are handled separately in withRetry: blind retries only burn more of the free-tier quota.
  if (isQuotaError(err)) return false;
  const msg = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number; code?: number }).status || (err as { code?: number }).code;
  if (typeof status === 'number' && status >= 500) return true;
  return /500|502|503|504|timeout|ECONNRESET|ETIMEDOUT|fetch failed/i.test(msg);
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  signal?: AbortSignal,
  maxAttempts = 3
): Promise<T> {
  let lastErr: unknown;
  let quotaWaited = false;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (signal?.aborted) throw new Error('Request cancelled.');
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (signal?.aborted) throw err;
      if (isQuotaError(err)) {
        // Wait out a short server-provided delay once; otherwise fail fast and say so.
        const wait = quotaRetryDelaySeconds(err);
        if (quotaWaited || wait === null || wait > 20) throw err;
        quotaWaited = true;
        await new Promise((r) => setTimeout(r, Math.ceil(wait * 1000) + 250));
        continue;
      }
      if (attempt >= maxAttempts || !isTransientError(err)) throw err;
      const backoff = Math.min(6000, 500 * Math.pow(2, attempt - 1)) + Math.floor(Math.random() * 180);
      await new Promise((r) => setTimeout(r, backoff));
    }
  }
  throw lastErr;
}

function resolveGeminiModel(model?: string): 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite' {
  return model === 'gemini-3.1-flash-lite' ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen';
}

function buildGeminiContents(prompt: string, attachment?: MultimodalAttachment | null) {
  if (!attachment || !attachment.base64Data) return prompt;
  if (attachment.mimeType.startsWith('text/')) {
    try {
      const decoded = Buffer.from(attachment.base64Data, 'base64').toString('utf8').slice(0, 16000);
      return `${prompt}\n\nATTACHED NOTES (${attachment.name}):\n${decoded}`;
    } catch {
      return prompt;
    }
  }
  return [
    {
      role: 'user',
      parts: [
        { inlineData: { mimeType: attachment.mimeType, data: attachment.base64Data } },
        { text: prompt },
      ],
    },
  ];
}

function buildOpenAIMessages(prompt: string, attachment?: MultimodalAttachment | null) {
  if (!attachment || !attachment.base64Data) {
    return [{ role: 'user', content: prompt }];
  }
  if (attachment.mimeType.startsWith('text/')) {
    const decoded = Buffer.from(attachment.base64Data, 'base64').toString('utf8').slice(0, 16000);
    return [{ role: 'user', content: `${prompt}\n\nATTACHED NOTES (${attachment.name}):\n${decoded}` }];
  }
  if (attachment.mimeType.startsWith('image/')) {
    return [
      {
        role: 'user',
        content: [
          { type: 'image_url', image_url: { url: `data:${attachment.mimeType};base64,${attachment.base64Data}` } },
          { type: 'text', text: prompt },
        ],
      },
    ];
  }
  return [{ role: 'user', content: prompt }];
}

export async function streamModelText(params: {
  cfg: ProviderRequestConfig;
  prompt: string;
  /** Static, request-independent prefix. Gemini gets it as systemInstruction (cache-friendly); other providers get it prepended. */
  system?: string;
  attachment?: MultimodalAttachment | null;
  signal: AbortSignal;
  onText?: (fullText: string) => void;
}): Promise<string> {
  const { cfg, system, attachment, signal, onText } = params;
  const geminiPrompt = params.prompt;
  const prompt = (system || '') + params.prompt;

  // 1. Custom OpenAI-compatible or Ollama endpoint
  if (cfg.provider === 'custom' && cfg.customEndpoint) {
    const baseUrl = String(cfg.customEndpoint.baseUrl || '').replace(/\/$/, '');
    const customModel = String(cfg.model || cfg.customEndpoint.modelId || '').trim();
    if (!isValidHttpUrl(baseUrl) || !customModel) {
      throw new Error('Custom provider requires a valid http(s) Base URL and Model ID.');
    }
    const endpointUrl = baseUrl.endsWith('/chat/completions') ? baseUrl : `${baseUrl}/chat/completions`;
    return withRetry(async () => {
      const upstreamRes = await fetch(endpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: customModel,
          stream: true,
          messages: buildOpenAIMessages(prompt, attachment),
        }),
        signal,
      });
      if (!upstreamRes.ok || !upstreamRes.body) {
        const msg = await upstreamRes.text().catch(() => `HTTP ${upstreamRes.status}`);
        const err = new Error(msg.slice(0, 300)) as Error & { status?: number };
        err.status = upstreamRes.status;
        throw err;
      }
      const decoder = new TextDecoder();
      let sseBuf = '';
      let full = '';
      for await (const chunk of upstreamRes.body as unknown as AsyncIterable<Uint8Array>) {
        if (signal.aborted) break;
        sseBuf += decoder.decode(chunk, { stream: true });
        let idx: number;
        while ((idx = sseBuf.indexOf('\n')) >= 0) {
          const line = sseBuf.slice(0, idx).trim();
          sseBuf = sseBuf.slice(idx + 1);
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          try {
            const parsed = JSON.parse(payload) as { choices?: Array<{ delta?: { content?: string } }> };
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) {
              full += delta;
              onText?.(full);
            }
          } catch {
            // skip partial chunk
          }
        }
      }
      return full;
    }, signal);
  }

  // 2. Optional env-configured provider
  if (cfg.provider !== 'gemini') {
    const envDef = OPTIONAL_ENV_PROVIDERS.find((p) => p.id === cfg.provider);
    const envKey = envDef?.envKey ? process.env[envDef.envKey] : '';
    if (!envDef || (envDef.envKey && !envKey)) {
      throw new Error(`Provider "${cfg.provider}" is not configured on the server.`);
    }
    const selectedModel = String(cfg.model || envDef.models[0]?.id || '');

    if (cfg.provider === 'anthropic') {
      return withRetry(async () => {
        const up = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': envKey || '',
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model: selectedModel,
            max_tokens: 8192,
            stream: true,
            messages: [{ role: 'user', content: prompt }],
          }),
          signal,
        });
        if (!up.ok || !up.body) {
          const err = new Error(`Anthropic HTTP ${up.status}`) as Error & { status?: number };
          err.status = up.status;
          throw err;
        }
        const dec = new TextDecoder();
        let buf = '';
        let full = '';
        for await (const chunk of up.body as unknown as AsyncIterable<Uint8Array>) {
          if (signal.aborted) break;
          buf += dec.decode(chunk, { stream: true });
          let idx: number;
          while ((idx = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, idx).trim();
            buf = buf.slice(idx + 1);
            if (!line.startsWith('data:')) continue;
            try {
              const ev = JSON.parse(line.slice(5).trim()) as { type?: string; delta?: { type?: string; text?: string } };
              if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta' && ev.delta.text) {
                full += ev.delta.text;
                onText?.(full);
              }
            } catch {
              // ignore
            }
          }
        }
        return full;
      }, signal);
    }

    const base = envDef.base || '';
    return withRetry(async () => {
      const up = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(envKey ? { Authorization: `Bearer ${envKey}` } : {}),
        },
        body: JSON.stringify({
          model: selectedModel,
          stream: true,
          messages: buildOpenAIMessages(prompt, attachment),
        }),
        signal,
      });
      if (!up.ok || !up.body) {
        const err = new Error(`${envDef.label} HTTP ${up.status}`) as Error & { status?: number };
        err.status = up.status;
        throw err;
      }
      const dec = new TextDecoder();
      let buf = '';
      let full = '';
      for await (const chunk of up.body as unknown as AsyncIterable<Uint8Array>) {
        if (signal.aborted) break;
        buf += dec.decode(chunk, { stream: true });
        let idx: number;
        while ((idx = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, idx).trim();
          buf = buf.slice(idx + 1);
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          try {
            const ev = JSON.parse(payload) as { choices?: Array<{ delta?: { content?: string } }> };
            const delta = ev.choices?.[0]?.delta?.content;
            if (delta) {
              full += delta;
              onText?.(full);
            }
          } catch {
            // ignore
          }
        }
      }
      return full;
    }, signal);
  }

  // 3. Server-side Google Gemini via @google/genai
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets. Curated library lessons remain ready to play.');
  }

  const runGemini = (modelId: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite') => {
    const thinkingLevel =
      modelId === 'gemini-3.1-flash-lite'
        ? ThinkingLevel.MINIMAL
        : cfg.tier === 'complex'
          ? ThinkingLevel.HIGH
          : cfg.tier === 'quick'
            ? ThinkingLevel.LOW
            : ThinkingLevel.MEDIUM;
    return withRetry(
      async () => {
        await geminiLimiter.acquire(); // queue instead of hitting the free-tier per-minute limit
        const startedAt = Date.now();
        const stream = await ai.models.generateContentStream({
          model: modelId,
          contents: buildGeminiContents(geminiPrompt, attachment),
          config: { thinkingConfig: { thinkingLevel }, ...(system ? { systemInstruction: system } : {}) },
        });
        let full = '';
        let cachedTokens: number | undefined;
        for await (const chunk of stream) {
          if (signal.aborted) break;
          cachedTokens = chunk.usageMetadata?.cachedContentTokenCount ?? cachedTokens;
          const text = chunk.text || '';
          if (!text) continue;
          full += text;
          onText?.(full);
        }
        console.log(
          `[gemini] ${JSON.stringify({ model: modelId, tier: cfg.tier, promptChars: prompt.length, systemChars: system?.length ?? 0, outputChars: full.length, ms: Date.now() - startedAt, cachedTokens })}`
        );
        return full;
      },
      signal,
      3
    );
  };

  const allowedModel = resolveGeminiModel(cfg.model);
  try {
    return await runGemini(allowedModel);
  } catch (err) {
    // The chosen model stayed overloaded after several retries: fall back to the other Gemini model once.
    // Never switch models on a quota error: the other model's quota would be spent for nothing.
    if (signal.aborted || isQuotaError(err) || !isTransientError(err)) throw err;
    const other = allowedModel === 'gemini-4-hydrogen' ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen';
    console.warn(`Gemini ${allowedModel} unavailable, falling back to ${other}.`);
    return runGemini(other);
  }
}

export interface StudyPackSections {
  notes?: boolean;
  formulas?: boolean;
  flashcards?: boolean;
  quiz?: boolean;
}

async function generateStudyPackUncached(params: {
  title: string;
  topic: string;
  scenes: Array<{ say?: string }>;
  plan?: Record<string, unknown> | null;
  gradeLevel?: string;
  model?: string;
  sections?: StudyPackSections;
}): Promise<Record<string, unknown> | null> {
  const ai = getGeminiClient();
  if (!ai || !params.scenes.length) return null;

  const sec: Required<StudyPackSections> = {
    notes: params.sections?.notes ?? true,
    formulas: params.sections?.formulas ?? true,
    flashcards: params.sections?.flashcards ?? true,
    quiz: params.sections?.quiz ?? true,
  };

  const allowedModel = resolveGeminiModel(params.model);
  // Trimmed transcript: study materials only need the gist, and every token counts against the free tier.
  const narrationSummary = params.scenes
    .slice(0, 18)
    .map((s, idx) => `Scene ${idx + 1}: ${String(s?.say || '').slice(0, 160)}`)
    .join('\n')
    .slice(0, 2200);

  const prompt = `Create targeted study materials for a student (${params.gradeLevel || 'high_school'} level) from this whiteboard lesson. Only include items requested below—leave unrequested arrays empty [].
Lesson Title: ${String(params.title || params.topic || 'Lesson')}
Learning Goal: ${String(params.plan?.goal || '')}
Key Terms: ${Array.isArray(params.plan?.terms) ? params.plan.terms.join(', ') : ''}
Narration Transcript:
${narrationSummary}

Sections requested:
1. takeaways: ${sec.notes ? '3 to 5 crisp Key Takeaways.' : 'Return [] (not needed for this brief lesson).'}
2. formulas: ${sec.formulas ? '2 to 4 Formulas, Core Principles, or Formal Rules.' : 'Return [] (not needed here).'}
3. flashcards: ${sec.flashcards ? '4 to 6 Active-Recall Flashcards (front, back, beatRef).' : 'Return [] (not needed here).'}
4. practiceQuiz: ${sec.quiz ? '3 to 4 Multiple-Choice Mastery Quiz questions with 4 options each, 0-based correctIndex, and concise explanation.' : 'Return [] (not needed here).'}`;

  const response = await withRetry(async () => {
    await geminiLimiter.acquire();
    return ai.models.generateContent({
      model: allowedModel,
      contents: prompt,
      config: {
        thinkingConfig: {
          thinkingLevel: allowedModel === 'gemini-3.1-flash-lite' ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW,
        },
        responseMimeType: 'application/json',
        maxOutputTokens: 2500,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            takeaways: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            formulas: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  label: { type: Type.STRING },
                  expression: { type: Type.STRING },
                  variables: { type: Type.STRING },
                  note: { type: Type.STRING },
                },
                required: ['label', 'expression', 'variables', 'note'],
              },
            },
            flashcards: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  front: { type: Type.STRING },
                  back: { type: Type.STRING },
                  beatRef: { type: Type.INTEGER },
                },
                required: ['id', 'front', 'back', 'beatRef'],
              },
            },
            practiceQuiz: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  question: { type: Type.STRING },
                  options: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  correctIndex: { type: Type.INTEGER },
                  explanation: { type: Type.STRING },
                },
                required: ['id', 'question', 'options', 'correctIndex', 'explanation'],
              },
            },
          },
          required: ['takeaways', 'formulas', 'flashcards', 'practiceQuiz'],
        },
      },
    });
  });

  return JSON.parse((response.text || '{}').trim()) as Record<string, unknown>;
}

type StudyPackParams = Parameters<typeof generateStudyPackUncached>[0];
const studyPackDone = new Map<string, Record<string, unknown>>();
const studyPackInFlight = new Map<string, Promise<Record<string, unknown> | null>>();

/** Same lesson + sections + model never calls the model twice (finished packs are remembered, running ones are shared). */
export function generateStudyPackServer(params: StudyPackParams): Promise<Record<string, unknown> | null> {
  const key = crypto
    .createHash('sha256')
    .update(
      JSON.stringify([
        params.title,
        params.topic,
        params.gradeLevel,
        params.model,
        params.sections,
        params.scenes.slice(0, 18).map((s) => s?.say || ''),
      ])
    )
    .digest('hex');
  const done = studyPackDone.get(key);
  if (done) return Promise.resolve(done);
  const running = studyPackInFlight.get(key);
  if (running) return running;
  const p = generateStudyPackUncached(params)
    .then((pack) => {
      if (pack) {
        studyPackDone.set(key, pack);
        if (studyPackDone.size > 50) studyPackDone.delete(studyPackDone.keys().next().value as string);
      }
      return pack;
    })
    .finally(() => studyPackInFlight.delete(key));
  studyPackInFlight.set(key, p);
  return p;
}

export type OrchestratorEvent =
  | { type: 'status'; stage: string; message: string }
  | { type: 'routing'; routing: PreflightRoutingDecision }
  | { type: 'cache_hit'; key: string; title: string; lang: string }
  | { type: 'meta'; title: string; lang: string }
  | { type: 'plan'; plan: Record<string, unknown> }
  | { type: 'scene'; index: number; scene: SceneRecord; repair: RepairSummary }
  | { type: 'scene_update'; index: number; scene: SceneRecord; repair: RepairSummary }
  | { type: 'study_pack'; studyPack: Record<string, unknown> }
  | { type: 'study_pack_skipped'; reason: string }
  | { type: 'done'; totalScenes: number; nudgedCount: number; repairedCount: number; fromCache: boolean }
  | { type: 'error'; message: string };

function tryParseSingleSceneJson(raw: string): Record<string, unknown> | null {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
  const a = cleaned.indexOf('{');
  const b = cleaned.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try {
    const obj = JSON.parse(cleaned.slice(a, b + 1)) as Record<string, unknown>;
    return typeof obj.say === 'string' ? obj : null;
  } catch {
    return null;
  }
}

/** Grid cells (A-L x 1-7) taken by earlier clear:false elements placed with an `at` cell or span. */
function occupiedCellsOf(draws: SceneElement[]): string[] {
  const cells = new Set<string>();
  const re = /^([A-La-l])([1-7])(?::([A-La-l])([1-7]))?$/;
  for (const el of draws as Array<{ at?: unknown }>) {
    const m = typeof el.at === 'string' ? re.exec(el.at.trim()) : null;
    if (!m) continue;
    const c0 = m[1].toUpperCase().charCodeAt(0), r0 = Number(m[2]);
    const c1 = m[3] ? m[3].toUpperCase().charCodeAt(0) : c0, r1 = m[4] ? Number(m[4]) : r0;
    for (let c = Math.min(c0, c1); c <= Math.max(c0, c1); c++)
      for (let r = Math.min(r0, r1); r <= Math.max(r0, r1); r++) cells.add(String.fromCharCode(c) + r);
  }
  return [...cells];
}

const lessonInFlight = new Map<string, Promise<void>>();

/** A second request for the same lesson (double click, second tab) waits for the first and then reads the cache. */
export async function orchestrateLessonGeneration(
  params: Parameters<typeof orchestrateLessonGenerationInner>[0]
): Promise<void> {
  const key = buildLessonCacheKey({
    topic: params.topic,
    gradeLevel: params.gradeLevel,
    lang: params.lang,
    tier: params.tier,
    subjectScope: params.subjectScope,
  });
  const shareable = !params.attachment && !params.bypassCache;
  const running = shareable ? lessonInFlight.get(key) : undefined;
  if (running) await running.catch(() => {});
  if (params.signal.aborted) return;
  const mine = orchestrateLessonGenerationInner(params);
  if (!shareable) return mine;
  const tracked = mine.catch(() => {}).finally(() => {
    if (lessonInFlight.get(key) === tracked) lessonInFlight.delete(key);
  });
  lessonInFlight.set(key, tracked);
  return mine;
}

async function orchestrateLessonGenerationInner(params: {
  topic: string;
  gradeLevel: string;
  lang: string;
  tier: 'quick' | 'default' | 'complex';
  provider: string;
  model?: string;
  subjectScope?: SubjectScope;
  decisionEngine?: DecisionEngineChoice;
  customEndpoint?: CustomEndpointConfig;
  attachment?: MultimodalAttachment | null;
  bypassCache?: boolean;
  signal: AbortSignal;
  emit: (event: OrchestratorEvent) => void;
}): Promise<void> {
  const {
    topic,
    gradeLevel,
    lang,
    tier,
    provider,
    model,
    subjectScope = 'auto',
    decisionEngine = 'auto',
    customEndpoint,
    attachment,
    bypassCache,
    signal,
    emit,
  } = params;

  const cacheKey = buildLessonCacheKey({ topic, gradeLevel, lang, tier, subjectScope });
  const canUseCache = !attachment && !bypassCache;

  if (canUseCache) {
    const cached = await getCachedLesson(cacheKey);
    if (cached && cached.scenes.length > 0) {
      emit({ type: 'cache_hit', key: cacheKey, title: cached.title, lang: cached.lang });
      if (cached.routing) {
        emit({ type: 'routing', routing: cached.routing as unknown as PreflightRoutingDecision });
      }
      if (cached.plan) emit({ type: 'plan', plan: cached.plan });
      cached.scenes.forEach((sc, index) => {
        emit({
          type: 'scene',
          index,
          scene: sc as unknown as SceneRecord,
          repair: { nudged: 0, moved: 0, renamed: 0, removedCount: 0, remainingErrorCount: 0, remainingErrors: [] },
        });
      });
      if (cached.studyPack) emit({ type: 'study_pack', studyPack: cached.studyPack });
      else emit({ type: 'study_pack_skipped', reason: 'Quick focused lesson — generate extra study cards on demand.' });
      emit({
        type: 'done',
        totalScenes: cached.scenes.length,
        nudgedCount: 0,
        repairedCount: 0,
        fromCache: true,
      });
      return;
    }
  }

  const attachmentNote = attachment ? `${attachment.name} (${attachment.mimeType})` : undefined;

  // Step 0: Fast Pre-Flight Dual Decision Routing (Gemini Decisions / TypeSafe JEV)
  emit({ type: 'status', stage: 'routing', message: 'Selecting subject modules & figure library...' });
  const routing = await routeTopicWithDecisionEngine({
    topic,
    gradeLevel,
    subjectOverride: subjectScope,
    decisionEngine,
    hasAttachment: Boolean(attachment),
  });
  if (signal.aborted) return;
  emit({ type: 'routing', routing });

  // Step 1: Plan beats (using scoped domain modules)
  emit({ type: 'status', stage: 'planning', message: `Planning ${routing.subject} beats & spatial storyboard...` });
  let plan: Record<string, unknown> | null = null;
  let lessonTitle = topic.slice(0, 72);
  let lessonLang = lang || 'en';

  // One call per lesson by default: the plan comes back as the first line of the lesson stream.
  // WT_SEPARATE_PLAN=1 restores the old two-call flow (plan first, then scenes).
  const separatePlan = process.env.WT_SEPARATE_PLAN === '1';
  try {
    if (!separatePlan) throw new Error('inline plan');
    const planText = await streamModelText({
      cfg: { provider, model, tier: 'quick', customEndpoint },
      prompt: buildServerPlanPrompt({ topic, gradeLevel, lang, attachmentNote, routing }),
      attachment,
      signal,
    });
    if (signal.aborted) return;
    const a = planText.indexOf('{');
    const b = planText.lastIndexOf('}');
    if (a >= 0 && b > a) {
      const parsed = JSON.parse(planText.slice(a, b + 1)) as Record<string, unknown>;
      if (Array.isArray(parsed.beats) && parsed.beats.length >= 3) {
        plan = parsed;
        if (typeof parsed.title === 'string' && parsed.title.trim()) lessonTitle = parsed.title.slice(0, 80);
        if (typeof parsed.lang === 'string' && parsed.lang.trim()) lessonLang = parsed.lang;
        emit({ type: 'meta', title: lessonTitle, lang: lessonLang });
        emit({ type: 'plan', plan });
      }
    }
  } catch (err) {
    if (signal.aborted) return;
    if (separatePlan) console.warn('Plan step fallback:', err instanceof Error ? err.message : err);
  }

  if (signal.aborted) return;
  emit({ type: 'status', stage: 'drawing', message: 'Composing scoped figures & verifying geometry...' });

  // Step 2: Stream scene lines and verify/repair incrementally
  const bufferState = { seen: 0 };
  const verifiedScenes: SceneRecord[] = [];
  let knownBoard = new Map<string, Set<string> | null>();
  let priorDraws: SceneElement[] = [];
  let totalNudged = 0;
  let totalRepairedByModel = 0;

  const pendingRepairs: Array<{
    index: number;
    isFirst: boolean;
    errors: string[];
    knownBefore: typeof knownBoard;
    priorBefore: SceneElement[];
    drawCount: number;
  }> = [];
  const MAX_BATCH_REPAIRS = 4;

  let queue: Promise<void> = Promise.resolve();
  const enqueueObject = (obj: Record<string, unknown>) => {
    queue = queue.then(async () => {
      if (signal.aborted) return;

      if (obj.plan && typeof obj.plan === 'object' && !obj.say) {
        const parsed = obj.plan as Record<string, unknown>;
        if (Array.isArray(parsed.beats) && parsed.beats.length >= 3) {
          plan = parsed;
          if (typeof parsed.title === 'string' && parsed.title.trim()) lessonTitle = parsed.title.slice(0, 80);
          if (typeof parsed.lang === 'string' && parsed.lang.trim()) lessonLang = parsed.lang;
          emit({ type: 'meta', title: lessonTitle, lang: lessonLang });
          emit({ type: 'plan', plan });
        }
        return;
      }
      if (typeof obj.title === 'string' && !obj.say) {
        lessonTitle = obj.title.slice(0, 80);
        if (typeof obj.lang === 'string' && obj.lang.trim()) lessonLang = obj.lang;
        emit({ type: 'meta', title: lessonTitle, lang: lessonLang });
        return;
      }
      if (typeof obj.say !== 'string' || !obj.say.trim()) return;

      const isFirst = verifiedScenes.length === 0;
      let checked = repairSceneWithEngine({
        rawScene: obj,
        isFirst,
        knownBefore: knownBoard,
        priorDraws,
        terms: Array.isArray(plan?.terms) ? (plan.terms as string[]) : undefined,
      });

      const needsModelRepair =
        (checked.lintErrors.length > 0 && (checked.summary.removedCount > 0 || checked.scene.draw.length === 0)) ||
        (Array.isArray(obj.draw) && obj.draw.length > 0 && checked.scene.draw.length === 0);
      // ponytail: leftover overlaps ship as-is (no extra model call); the local pass in repairGeometry shrinks/moves first
      if (!needsModelRepair && checked.summary.localFixed) {
        console.log(`[repair] model repair avoided: ${checked.summary.localFixed} overlap/bounds fix(es) made locally`);
      }

      if (needsModelRepair) {
        // Do not spend a model call per broken scene: keep the engine-repaired scene and fix all of them in one call below.
        pendingRepairs.push({
          index: verifiedScenes.length,
          isFirst,
          errors: checked.lintErrors.length ? checked.lintErrors : ['scene draw array had invalid geometry'],
          knownBefore: knownBoard,
          priorBefore: priorDraws,
          drawCount: checked.scene.draw.length,
        });
      }

      knownBoard = checked.knownAfter;
      priorDraws = checked.nextPriorDraws;
      totalNudged += checked.summary.nudged;
      const idx = verifiedScenes.length;
      verifiedScenes.push(checked.scene);

      emit({
        type: 'scene',
        index: idx,
        scene: checked.scene,
        repair: checked.summary,
      });
    });
  };

  const examples = await getExampleScenes(routing.subject, lessonLang, cacheKey);
  const exampleNote = examples.length
    ? `\n\nGOOD SCENES from earlier lessons (layout and drawing style only; do not copy their content):\n${examples.join('\n')}`
    : '';
  await streamModelText({
    cfg: { provider, model, tier, customEndpoint },
    ...(({ system, user }) => ({ system, prompt: user + exampleNote }))(buildServerLessonPromptParts({
      topic,
      plan,
      inlinePlan: !plan,
      gradeLevel,
      lang: lessonLang,
      attachmentNote,
      routing,
    })),
    attachment,
    signal,
    onText: (full) => {
      const objs = extractJsonLinesFromBuffer(bufferState, full);
      for (const obj of objs) {
        enqueueObject(obj);
      }
    },
  });

  await queue;
  if (signal.aborted) return;

  if (!verifiedScenes.length) {
    throw new Error('The model finished without returning whiteboard scenes. Try a clearer prompt or another model.');
  }

  // One batched repair call for every scene the engine could not fully fix (instead of one call per scene).
  if (pendingRepairs.length && !signal.aborted) {
    const batch = pendingRepairs.slice(0, MAX_BATCH_REPAIRS);
    emit({ type: 'status', stage: 'repairing', message: `Refining ${batch.length} scene${batch.length > 1 ? 's' : ''}...` });
    try {
      const text = await streamModelText({
        cfg: { provider, model, tier: 'quick', customEndpoint },
        prompt: buildBatchRepairPrompt({
          scenes: batch.map((p) => ({ index: p.index, scene: verifiedScenes[p.index], errors: p.errors })),
          lang: lessonLang,
        }),
        signal,
      });
      const repairedObjs = extractJsonLinesFromBuffer({ seen: 0 }, text).filter(
        (o) => typeof o.say === 'string' && Number.isInteger(o.index)
      );
      for (const repObj of repairedObjs) {
        const job = batch.find((p) => p.index === repObj.index);
        if (!job) continue;
        const rechecked = repairSceneWithEngine({
          rawScene: repObj,
          isFirst: job.isFirst,
          knownBefore: job.knownBefore,
          priorDraws: job.priorBefore,
        });
        if (rechecked.scene.draw.length >= job.drawCount) {
          rechecked.summary.repairedByModel = true;
          verifiedScenes[job.index] = rechecked.scene;
          totalRepairedByModel++;
          emit({ type: 'scene_update', index: job.index, scene: rechecked.scene, repair: rechecked.summary });
        }
      }
    } catch {
      // keep the engine-repaired scenes
    }
  }

  // Video first: the study pack (notes, formulas, flashcards, quiz) is generated on demand via /api/study-pack.
  const studyPack: Record<string, unknown> | null = null;
  emit({
    type: 'study_pack_skipped',
    reason: 'Generate notes, formulas, flashcards or a quiz anytime from the companion drawer.',
  });

  if (!attachment) {
    await setCachedLesson(cacheKey, {
      topic,
      title: lessonTitle,
      gradeLevel,
      lang: lessonLang,
      tier,
      plan,
      routing: routing as unknown as Record<string, unknown>,
      scenes: verifiedScenes as unknown as Array<Record<string, unknown>>,
      studyPack,
    });
  }

  emit({
    type: 'done',
    totalScenes: verifiedScenes.length,
    nudgedCount: totalNudged,
    repairedCount: totalRepairedByModel,
    fromCache: false,
  });
}

export async function regenerateSceneVariation(params: {
  topic: string;
  scenes: SceneRecord[];
  sceneIndex: number;
  mode: 'simpler' | 'deeper' | 'example' | 'relayout';
  gradeLevel: string;
  lang: string;
  provider: string;
  model?: string;
  customEndpoint?: CustomEndpointConfig;
  signal: AbortSignal;
}): Promise<{ scene: SceneRecord; repair: RepairSummary }> {
  const { topic, scenes, sceneIndex, mode, gradeLevel, lang, provider, model, customEndpoint, signal } = params;
  const target = scenes[sceneIndex];
  if (!target) {
    throw new Error('Scene index out of range.');
  }

  const eng = getEngine();
  // Reconstruct known ids and prior draws from preceding scenes up to sceneIndex
  let knownBefore = new Map<string, Set<string> | null>();
  let priorDraws: SceneElement[] = [];
  for (let i = 0; i < sceneIndex; i++) {
    const s = scenes[i];
    if (s.clear) {
      knownBefore = new Map();
      priorDraws = [];
    }
    const draw = Array.isArray(s.draw) ? s.draw : [];
    knownBefore = eng.Lint.knownAfter(draw, knownBefore);
    priorDraws = priorDraws.concat(draw);
  }
  if (target.clear) {
    knownBefore = new Map();
    priorDraws = [];
  }

  const prompt = buildVariationScenePrompt({
    topic,
    scene: target,
    mode,
    knownIds: [...knownBefore.keys()],
    gradeLevel,
    lang,
  });

  const text = await streamModelText({
    cfg: { provider, model, tier: mode === 'deeper' ? 'complex' : 'default', customEndpoint },
    prompt,
    signal,
  });

  const parsed = tryParseSingleSceneJson(text);
  if (!parsed) {
    throw new Error('Could not parse regenerated scene JSON from the model.');
  }

  const repaired = repairSceneWithEngine({
    rawScene: {
      ...parsed,
      clear: target.clear,
      beat: target.beat ?? sceneIndex + 1,
    },
    isFirst: sceneIndex === 0,
    knownBefore,
    priorDraws,
  });

  return {
    scene: repaired.scene,
    repair: repaired.summary,
  };
}
