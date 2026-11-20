import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);

function getGeminiClient() {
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

const GEMINI_MODELS = [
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

interface EnvProviderDef {
  id: string;
  label: string;
  envKey?: string;
  base?: string;
  models: Array<{ id: string; label: string; description: string }>;
}

const OPTIONAL_ENV_PROVIDERS: EnvProviderDef[] = [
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

function isValidHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function getConfiguredProviders() {
  const list: Array<{
    id: string;
    label: string;
    kind: string;
    configured: boolean;
    models: Array<{ id: string; label: string; description: string }>;
  }> = [];

  list.push({
    id: 'gemini',
    label: 'Google Gemini',
    kind: 'gemini',
    configured: Boolean(process.env.GEMINI_API_KEY),
    models: GEMINI_MODELS.map(({ id, label, description }) => ({ id, label, description })),
  });

  for (const p of OPTIONAL_ENV_PROVIDERS) {
    const active = p.envKey ? Boolean(process.env[p.envKey]) : Boolean(p.base && p.models.length);
    if (active) {
      list.push({
        id: p.id,
        label: p.label,
        kind: p.id,
        configured: true,
        models: p.models,
      });
    }
  }

  return list;
}

const app = express();
app.use(express.json({ limit: '2mb' }));

app.get('/healthz', (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

app.get('/api/config', async (_req, res) => {
  const llm = getConfiguredProviders();
  const tts: Array<{ id: string; label: string; voices?: Array<[string, string]>; langVoices?: Record<string, string> }> = [];

  if (process.env.ELEVENLABS_API_KEY) {
    let voices: Array<[string, string]> = [];
    try {
      const r = await fetch('https://api.elevenlabs.io/v2/voices?page_size=30', {
        headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY },
        signal: AbortSignal.timeout(4000),
      });
      if (r.ok) {
        const data = (await r.json()) as { voices?: Array<{ voice_id: string; name: string }> };
        voices = (data.voices || []).map((v) => [v.voice_id, v.name]);
      }
    } catch {
      // ignore upstream voice fetch timeout
    }
    const enVoice = process.env.ELEVENLABS_VOICE_EN || voices[0]?.[0] || '';
    const hiVoice = process.env.ELEVENLABS_VOICE_HI || enVoice;
    tts.push({
      id: 'elevenlabs',
      label: 'ElevenLabs Studio Voice',
      voices,
      langVoices: { en: enVoice, hi: hiVoice },
    });
  }

  res.json({
    llm,
    tts,
    jev: Boolean(process.env.TYPESAFE_API_KEY),
    dev: process.env.NODE_ENV !== 'production',
  });
});

app.post('/api/llm', async (req, res) => {
  const { provider = 'gemini', model, tier = 'default', prompt, customEndpoint } = req.body || {};

  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 50000) {
    res.status(400).json({ code: 'bad_request', message: 'Invalid prompt payload.' });
    return;
  }

  const controller = new AbortController();
  res.on('close', () => controller.abort());

  // 1. User-added custom OpenAI-compatible or Ollama endpoint (no API key fields in UI)
  if (provider === 'custom' && customEndpoint && typeof customEndpoint === 'object') {
    const baseUrl = String(customEndpoint.baseUrl || '').replace(/\/$/, '');
    const customModel = String(model || customEndpoint.modelId || '').trim();
    if (!isValidHttpUrl(baseUrl) || !customModel) {
      res.status(400).json({ code: 'bad_request', message: 'Custom provider requires a valid http(s) Base URL and Model ID.' });
      return;
    }

    try {
      const endpointUrl = baseUrl.endsWith('/chat/completions') ? baseUrl : `${baseUrl}/chat/completions`;
      const upstreamRes = await fetch(endpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: customModel,
          stream: true,
          messages: [{ role: 'user', content: prompt }],
        }),
        signal: controller.signal,
      });

      if (!upstreamRes.ok || !upstreamRes.body) {
        const msg = await upstreamRes.text().catch(() => `HTTP ${upstreamRes.status}`);
        res.status(upstreamRes.status || 502).json({ code: 'upstream', message: msg.slice(0, 300) });
        return;
      }

      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      const decoder = new TextDecoder();
      let sseBuf = '';
      for await (const chunk of upstreamRes.body as AsyncIterable<Uint8Array>) {
        if (controller.signal.aborted) break;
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
            if (delta) res.write(delta);
          } catch {
            // skip malformed SSE chunk
          }
        }
      }
      res.end();
      return;
    } catch (err) {
      if (controller.signal.aborted) return;
      const message = err instanceof Error ? err.message : 'Could not reach custom model endpoint.';
      if (!res.headersSent) {
        res.status(502).json({ code: 'network', message });
      } else {
        res.end();
      }
      return;
    }
  }

  // 2. Optional env-configured OpenAI / OpenRouter / Anthropic / Ollama
  if (provider !== 'gemini') {
    const envDef = OPTIONAL_ENV_PROVIDERS.find((p) => p.id === provider);
    const envKey = envDef?.envKey ? process.env[envDef.envKey] : '';
    if (!envDef || (envDef.envKey && !envKey)) {
      res.status(400).json({ code: 'not_granted', message: `Provider "${provider}" is not configured on the server.` });
      return;
    }

    try {
      const selectedModel = String(model || envDef.models[0]?.id || '');
      if (provider === 'anthropic') {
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
          signal: controller.signal,
        });
        if (!up.ok || !up.body) {
          res.status(up.status || 502).json({ code: 'upstream', message: `Anthropic HTTP ${up.status}` });
          return;
        }
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        const dec = new TextDecoder();
        let buf = '';
        for await (const chunk of up.body as AsyncIterable<Uint8Array>) {
          if (controller.signal.aborted) break;
          buf += dec.decode(chunk, { stream: true });
          let idx: number;
          while ((idx = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, idx).trim();
            buf = buf.slice(idx + 1);
            if (!line.startsWith('data:')) continue;
            try {
              const ev = JSON.parse(line.slice(5).trim()) as { type?: string; delta?: { type?: string; text?: string } };
              if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta' && ev.delta.text) {
                res.write(ev.delta.text);
              }
            } catch {
              // skip
            }
          }
        }
        res.end();
        return;
      }

      const base = envDef.base || '';
      const up = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(envKey ? { Authorization: `Bearer ${envKey}` } : {}),
        },
        body: JSON.stringify({
          model: selectedModel,
          stream: true,
          messages: [{ role: 'user', content: prompt }],
        }),
        signal: controller.signal,
      });
      if (!up.ok || !up.body) {
        res.status(up.status || 502).json({ code: 'upstream', message: `${envDef.label} HTTP ${up.status}` });
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      const dec = new TextDecoder();
      let buf = '';
      for await (const chunk of up.body as AsyncIterable<Uint8Array>) {
        if (controller.signal.aborted) break;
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
            if (delta) res.write(delta);
          } catch {
            // skip
          }
        }
      }
      res.end();
      return;
    } catch (err) {
      if (controller.signal.aborted) return;
      const message = err instanceof Error ? err.message : 'Upstream provider error';
      if (!res.headersSent) res.status(502).json({ code: 'upstream', message });
      else res.end();
      return;
    }
  }

  // 3. Default Server-Side Gemini via @google/genai
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      code: 'not_granted',
      message: 'GEMINI_API_KEY is not configured in Settings > Secrets. Curated library lessons remain ready to play.',
    });
    return;
  }

  const allowedModel = model === 'gemini-3.1-flash-lite' ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen';
  const thinkingLevel =
    allowedModel === 'gemini-3.1-flash-lite'
      ? ThinkingLevel.MINIMAL
      : tier === 'complex'
        ? ThinkingLevel.HIGH
        : tier === 'quick'
          ? ThinkingLevel.LOW
          : ThinkingLevel.MEDIUM;

  try {
    const stream = await ai.models.generateContentStream({
      model: allowedModel,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel },
      },
    });

    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    let buffer = '';
    for await (const chunk of stream) {
      if (controller.signal.aborted) break;
      const text = chunk.text || '';
      if (!text) continue;
      buffer += text;
      let idx: number;
      while ((idx = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, idx + 1);
        buffer = buffer.slice(idx + 1);
        res.write(line);
      }
    }
    if (buffer.trim() && !controller.signal.aborted) {
      res.write(buffer);
    }
    res.end();
  } catch (err) {
    if (controller.signal.aborted) return;
    const message = err instanceof Error ? err.message : 'Gemini streaming failed.';
    if (!res.headersSent) {
      res.status(502).json({ code: 'upstream', message });
    } else {
      res.end();
    }
  }
});

app.post('/api/study-pack', async (req, res) => {
  const { title, topic, scenes = [], plan, gradeLevel = 'high_school', model } = req.body || {};
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      code: 'not_granted',
      message: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
    });
    return;
  }

  const allowedModel = model === 'gemini-3.1-flash-lite' ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen';

  const narrationSummary = Array.isArray(scenes)
    ? scenes
        .slice(0, 18)
        .map((s: { say?: string }, idx: number) => `Scene ${idx + 1}: ${String(s?.say || '')}`)
        .join('\n')
    : '';

  const prompt = `Create a structured educational Study Companion Pack for a student (${gradeLevel} level) who just watched a whiteboard lesson.
Lesson Title: ${String(title || topic || 'Lesson')}
Learning Goal: ${String(plan?.goal || '')}
Key Terms: ${Array.isArray(plan?.terms) ? plan.terms.join(', ') : ''}
Narration Transcript:
${narrationSummary}

Generate concise, accurate study materials grounded strictly in this lesson:
1. 4 to 5 crisp Key Takeaways.
2. 2 to 4 Formulas, Core Principles, or Complexity Rules (use clean readable math/code notation).
3. 5 to 6 Active-Recall Flashcards (front question/prompt, concise back answer, and beatRef number).
4. 4 Multiple-Choice Mastery Quiz questions with 4 options each, the 0-based correctIndex, and a short explanation.`;

  try {
    const response = await ai.models.generateContent({
      model: allowedModel,
      contents: prompt,
      config: {
        thinkingConfig: {
          thinkingLevel: allowedModel === 'gemini-3.1-flash-lite' ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW,
        },
        responseMimeType: 'application/json',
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

    const parsed = JSON.parse((response.text || '{}').trim());
    res.json(parsed);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to build study pack.';
    res.status(502).json({ code: 'upstream', message });
  }
});

app.post('/api/decide', async (req, res) => {
  const { state, questions } = req.body || {};
  if (typeof state !== 'string' || !Array.isArray(questions) || !questions.length) {
    res.status(400).json({ code: 'bad_request', message: 'Invalid decide request.' });
    return;
  }

  if (process.env.TYPESAFE_API_KEY) {
    try {
      const up = await fetch('https://api.typesafe.ai/v1/systemone', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.TYPESAFE_API_KEY}`,
        },
        body: JSON.stringify({ state, model: 'jev-latest', questions }),
        signal: AbortSignal.timeout(4000),
      });
      if (up.ok) {
        const data = await up.json();
        res.json(data);
        return;
      }
    } catch {
      // fall through to Gemini classifier
    }
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({ code: 'not_granted', message: 'No decision backend available.' });
    return;
  }

  try {
    const prompt = `Classify each question against this state. Return JSON array of answers matching the exact order of questions.
State:
${state}

Questions:
${JSON.stringify(questions)}`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            answers: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  choice: { type: Type.STRING },
                  confidence: { type: Type.NUMBER },
                },
                required: ['choice', 'confidence'],
              },
            },
          },
          required: ['answers'],
        },
      },
    });
    const parsed = JSON.parse((response.text || '{"answers":[]}').trim()) as {
      answers: Array<{ choice: string; confidence: number }>;
    };
    res.json({
      answers: parsed.answers.map((a) => ({
        answer: a.choice,
        choice: a.choice,
        confidence: a.confidence,
        probabilities: { [a.choice]: a.confidence },
        verdict: a.confidence >= 0.85 ? 'act' : a.confidence >= 0.6 ? 'ask' : 'escalate',
      })),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Decision evaluation failed.';
    res.status(502).json({ code: 'upstream', message });
  }
});

app.post('/api/tts', async (req, res) => {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    res.status(400).json({ code: 'not_granted', message: 'ElevenLabs TTS is not configured.' });
    return;
  }

  const { voice, text } = req.body || {};
  if (typeof text !== 'string' || !text.trim() || text.length > 2000) {
    res.status(400).json({ code: 'bad_request', message: 'Invalid TTS text.' });
    return;
  }

  const voiceId = String(voice || process.env.ELEVENLABS_VOICE_EN || '21m00Tcm4TlvDq8ikWAM');
  const modelId = process.env.ELEVENLABS_MODEL || 'eleven_flash_v2_5';

  try {
    const up = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'xi-api-key': apiKey,
      },
      body: JSON.stringify({ text, model_id: modelId }),
      signal: AbortSignal.timeout(12000),
    });

    if (!up.ok) {
      res.status(up.status).json({ code: 'upstream', message: `ElevenLabs HTTP ${up.status}` });
      return;
    }

    const data = (await up.json()) as {
      audio_base64?: string;
      alignment?: { character_start_times_seconds?: number[] };
    };
    res.json({
      mime: 'audio/mpeg',
      audio: data.audio_base64 || '',
      times: data.alignment?.character_start_times_seconds || null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'TTS request failed.';
    res.status(502).json({ code: 'upstream', message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Whiteboard Teacher server listening on http://localhost:${PORT}`);
  });
}

startServer();
