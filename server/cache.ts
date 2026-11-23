import crypto from 'node:crypto';

// Every generated lesson is stored in Supabase (table: supabase/001_lesson_cache.sql) through its REST API.
// Server-side only: SUPABASE_SERVICE_ROLE_KEY bypasses RLS and must never reach the browser.
// Unconfigured or unreachable Supabase just means "not cached"; generation never fails because of it.
const TABLE = 'wt_lesson_cache';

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
  const store = config() ? `supabase:${TABLE}` : 'disabled (set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY)';
  // ponytail: sums hits client-side; fine for thousands of lessons, use a SQL view past that
  const res = await rest(`${TABLE}?select=hits`);
  if (!res) return { count: 0, totalHits: 0, cacheFile: store };
  const rows = (await res.json()) as Array<{ hits: number }>;
  return { count: rows.length, totalHits: rows.reduce((s, r) => s + (r.hits || 0), 0), cacheFile: store };
}

export async function clearLessonCache(): Promise<{ cleared: number }> {
  const res = await rest(`${TABLE}?key=not.is.null`, { method: 'DELETE', headers: { Prefer: 'return=representation' } });
  return { cleared: res ? ((await res.json()) as unknown[]).length : 0 };
}
