import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

// Every generated lesson is stored in Supabase (table: supabase/001_lesson_cache.sql) through its REST API.
// Server-side only: SUPABASE_SERVICE_ROLE_KEY bypasses RLS and must never reach the browser.
// Unconfigured or unreachable Supabase just means "not cached"; generation never fails because of it.
const TABLE = 'wt_lesson_cache';

// Without Supabase, lessons are kept as JSON files (plus a small in-memory layer) so a repeated topic costs zero model calls.
const localDir = () => process.env.WT_CACHE_DIR || path.resolve(process.cwd(), '.cache', 'lessons');
const memory = new Map<string, CachedLessonRecord>();
const MEMORY_MAX = 100;
const localFile = (key: string) => path.join(localDir(), `${key.replace(/[^a-z0-9_-]/gi, '')}.json`);

function remember(key: string, rec: CachedLessonRecord) {
  memory.delete(key);
  memory.set(key, rec);
  if (memory.size > MEMORY_MAX) memory.delete(memory.keys().next().value as string);
}

async function getLocal(key: string): Promise<CachedLessonRecord | null> {
  let rec = memory.get(key) || null;
  if (!rec) {
    try {
      rec = JSON.parse(await fs.readFile(localFile(key), 'utf8')) as CachedLessonRecord;
    } catch {
      return null;
    }
  }
  if (!rec || !Array.isArray(rec.scenes) || !rec.scenes.length) return null;
  rec = { ...rec, hits: (rec.hits || 0) + 1, lastAccessedAt: Date.now() };
  remember(key, rec);
  void fs.writeFile(localFile(key), JSON.stringify(rec)).catch(() => {});
  return rec;
}

async function setLocal(key: string, record: Omit<CachedLessonRecord, 'key' | 'createdAt' | 'lastAccessedAt' | 'hits'>) {
  const now = Date.now();
  const rec: CachedLessonRecord = { ...record, key, createdAt: now, lastAccessedAt: now, hits: 0 };
  remember(key, rec);
  try {
    await fs.mkdir(localDir(), { recursive: true });
    await fs.writeFile(localFile(key), JSON.stringify(rec));
  } catch (err) {
    console.warn('[lesson-cache] local write failed:', (err as Error).message);
  }
}

export interface CachedLessonRecord {
  key: string;
  topic: string;
  title: string;
  gradeLevel: string;
  lang: string;
  tier: string;
  plan: Record<string, unknown> | null;
  routing?: Record<string, unknown> | null;
  scenes: Array<Record<string, unknown>>;
  studyPack: Record<string, unknown> | null;
  createdAt: number;
  lastAccessedAt: number;
  hits: number;
}

type Row = {
  key: string;
  topic: string;
  title: string;
  grade_level: string;
  lang: string;
  tier: string;
  plan: Record<string, unknown> | null;
  routing: Record<string, unknown> | null;
  scenes: Array<Record<string, unknown>>;
  study_pack: Record<string, unknown> | null;
  created_at: string;
  last_accessed_at: string;
  hits: number;
};

function config(): { url: string; key: string } | null {
  const url = process.env.SUPABASE_URL?.replace(/\/+$/, '');
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE || process.env.SUPABASE_SECRET_KEY)?.trim();
  return url && key ? { url, key } : null;
}

async function rest(pathAndQuery: string, init: RequestInit = {}): Promise<Response | null> {
  const cfg = config();
  if (!cfg) return null;
  try {
    const res = await fetch(`${cfg.url}/rest/v1/${pathAndQuery}`, {
      ...init,
      headers: {
        apikey: cfg.key,
        Authorization: `Bearer ${cfg.key}`,
        'Content-Type': 'application/json',
        ...(init.headers || {}),
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.warn(`[lesson-cache] Supabase ${init.method || 'GET'} ${res.status}: ${(await res.text()).slice(0, 200)}`);
      return null;
    }
    return res;
  } catch (err) {
    console.warn('[lesson-cache] Supabase unreachable:', (err as Error).message);
    return null;
  }
}

// Words that change the phrasing but not the topic: "How does binary search work?" == "binary search".
const FILLER = new Set(
  'a an the how does do did what whats is are was why explain explained explaining describe teach me us please about of to can could you tell show work works working happen happens in on for and with'.split(
    ' '
  )
);

export function normalizeTopic(topic: string): string {
  const words = topic
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const kept = words.filter((w) => !FILLER.has(w));
  return (kept.length ? kept : words).join(' ');
}

// Same topic + grade + language reuses the stored lesson. Model tier and subject scope are deliberately
// left out so picking a different model still shows the saved lesson (send bypassCache to regenerate).
export function buildLessonCacheKey(params: {
  topic: string;
  gradeLevel: string;
  lang: string;
  tier?: string;
  subjectScope?: string;
}): string {
  const normalized = [normalizeTopic(params.topic), params.gradeLevel || 'high_school', params.lang || 'en'].join('|');
  return crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 24);
}

export async function getCachedLesson(key: string): Promise<CachedLessonRecord | null> {
  if (!config()) return getLocal(key);
  const res = await rest(`${TABLE}?key=eq.${encodeURIComponent(key)}&select=*&limit=1`);
  if (!res) return null;
  const [row] = (await res.json()) as Row[];
  if (!row || !Array.isArray(row.scenes) || !row.scenes.length) return null;
  const now = new Date();
  // ponytail: read-then-write hit counter can drop a count under concurrent hits; use an RPC if it ever matters
  void rest(`${TABLE}?key=eq.${encodeURIComponent(key)}`, {
    method: 'PATCH',
    body: JSON.stringify({ hits: (row.hits || 0) + 1, last_accessed_at: now.toISOString() }),
  });
  return {
    key: row.key,
    topic: row.topic,
    title: row.title,
    gradeLevel: row.grade_level,
    lang: row.lang,
    tier: row.tier,
    plan: row.plan,
    routing: row.routing,
    scenes: row.scenes,
    studyPack: row.study_pack,
    createdAt: Date.parse(row.created_at),
    lastAccessedAt: now.getTime(),
    hits: (row.hits || 0) + 1,
  };
}

export async function setCachedLesson(
  key: string,
  record: Omit<CachedLessonRecord, 'key' | 'createdAt' | 'lastAccessedAt' | 'hits'>
): Promise<void> {
  if (!record.scenes.length) return;
  if (!config()) return setLocal(key, record);
  const now = new Date().toISOString();
  await rest(`${TABLE}?on_conflict=key`, {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      key,
      topic: record.topic,
      title: record.title,
      grade_level: record.gradeLevel,
      lang: record.lang,
      tier: record.tier,
      plan: record.plan,
      routing: record.routing ?? null,
      scenes: record.scenes,
      study_pack: record.studyPack,
      created_at: now,
      last_accessed_at: now,
    }),
  });
}

export async function getCacheStats(): Promise<{ count: number; totalHits: number; cacheFile: string }> {
  if (!config()) {
    try {
      const names = (await fs.readdir(localDir())).filter((n) => n.endsWith('.json'));
      let totalHits = 0;
      for (const n of names) {
        try {
          totalHits += (JSON.parse(await fs.readFile(path.join(localDir(), n), 'utf8')) as CachedLessonRecord).hits || 0;
        } catch {
          // skip unreadable file
        }
      }
      return { count: names.length, totalHits, cacheFile: `local:${localDir()}` };
    } catch {
      return { count: 0, totalHits: 0, cacheFile: `local:${localDir()}` };
    }
  }
  const store = `supabase:${TABLE}`;
  // ponytail: sums hits client-side; fine for thousands of lessons, use a SQL view past that
  const res = await rest(`${TABLE}?select=hits`);
  if (!res) return { count: 0, totalHits: 0, cacheFile: store };
  const rows = (await res.json()) as Array<{ hits: number }>;
  return { count: rows.length, totalHits: rows.reduce((s, r) => s + (r.hits || 0), 0), cacheFile: store };
}

export async function clearLessonCache(): Promise<{ cleared: number }> {
  if (!config()) {
    memory.clear();
    try {
      const names = (await fs.readdir(localDir())).filter((n) => n.endsWith('.json'));
      await Promise.all(names.map((n) => fs.unlink(path.join(localDir(), n)).catch(() => {})));
      return { cleared: names.length };
    } catch {
      return { cleared: 0 };
    }
  }
  const res = await rest(`${TABLE}?key=not.is.null`, { method: 'DELETE', headers: { Prefer: 'return=representation' } });
  return { cleared: res ? ((await res.json()) as unknown[]).length : 0 };
}

// TTS audio cache: memory LRU, then Supabase table wt_tts_cache (supabase/002_tts_cache.sql). Fails open.
const ttsMem = new Map<string, unknown>();
const TTS_MEM_MAX = 200;
export const ttsCacheKey = (...parts: string[]) => crypto.createHash('sha256').update(parts.join('\u0000')).digest('hex');

export async function getTtsCache(key: string): Promise<unknown | null> {
  const hit = ttsMem.get(key);
  if (hit) {
    ttsMem.delete(key);
    ttsMem.set(key, hit);
    return hit;
  }
  const res = await rest(`wt_tts_cache?key=eq.${key}&select=payload&limit=1`);
  const row = res ? ((await res.json().catch(() => [])) as Array<{ payload: unknown }>)[0] : null;
  if (!row?.payload) return null;
  ttsMem.set(key, row.payload);
  return row.payload;
}

export async function setTtsCache(key: string, payload: unknown): Promise<void> {
  ttsMem.delete(key);
  ttsMem.set(key, payload);
  if (ttsMem.size > TTS_MEM_MAX) ttsMem.delete(ttsMem.keys().next().value as string);
  await rest('wt_tts_cache?on_conflict=key', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ key, payload }),
  });
}

// Few-shot: 1–2 scenes from the most-replayed saved lessons on the same subject, as a style reference.
// ponytail: matched by subject, not embeddings; switch to pgvector if examples look off-topic.
export async function getExampleScenes(subject: string, lang: string, excludeKey?: string): Promise<string[]> {
  const q = `${TABLE}?routing->>subject=eq.${encodeURIComponent(subject)}&lang=eq.${encodeURIComponent(lang)}${
    excludeKey ? `&key=neq.${encodeURIComponent(excludeKey)}` : ''
  }&select=scenes&order=hits.desc&limit=3`;
  const res = await Promise.race([rest(q), new Promise<null>((r) => setTimeout(() => r(null), 1500))]);
  if (!res) return [];
  const rows = (await res.json().catch(() => [])) as Array<{ scenes: Array<Record<string, unknown>> }>;
  const out: string[] = [];
  for (const row of rows) {
    const sc = (row.scenes || []).slice(1).find((s) => Array.isArray(s.draw) && s.draw.length >= 3 && s.draw.length <= 10);
    const line = sc && JSON.stringify({ say: sc.say, layout: sc.layout, draw: sc.draw });
    if (line && line.length <= 1800) out.push(line);
    if (out.length === 2) break;
  }
  return out;
}
