import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CACHE_DIR = path.resolve(__dirname, '..', '.cache');
const CACHE_FILE = path.join(CACHE_DIR, 'lessons-cache.json');
const MAX_ENTRIES = 60;
const TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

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

interface CacheStoreFile {
  version: number;
  entries: Record<string, CachedLessonRecord>;
}

let memoryStore: CacheStoreFile | null = null;

function loadStore(): CacheStoreFile {
  if (memoryStore) return memoryStore;
  try {
    if (fs.existsSync(CACHE_FILE)) {
      const raw = fs.readFileSync(CACHE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as CacheStoreFile;
      if (parsed && typeof parsed === 'object' && parsed.entries && typeof parsed.entries === 'object') {
        memoryStore = { version: 1, entries: parsed.entries };
        return memoryStore;
      }
    }
  } catch {
    // start fresh on corrupt cache file
  }
  memoryStore = { version: 1, entries: {} };
  return memoryStore;
}

function persistStore(store: CacheStoreFile): void {
  try {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    const tmp = `${CACHE_FILE}.tmp.${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify(store), 'utf8');
    fs.renameSync(tmp, CACHE_FILE);
  } catch {
    // non-fatal if filesystem is read-only
  }
}

function evictIfNeeded(store: CacheStoreFile): void {
  const now = Date.now();
  for (const [k, rec] of Object.entries(store.entries)) {
    if (now - rec.createdAt > TTL_MS) {
      delete store.entries[k];
    }
  }
  const keys = Object.keys(store.entries);
  if (keys.length <= MAX_ENTRIES) return;
  keys.sort((a, b) => (store.entries[a].lastAccessedAt || 0) - (store.entries[b].lastAccessedAt || 0));
  const excess = keys.length - MAX_ENTRIES;
  for (let i = 0; i < excess; i++) {
    delete store.entries[keys[i]];
  }
}

export function buildLessonCacheKey(params: {
  topic: string;
  gradeLevel: string;
  lang: string;
  tier: string;
  subjectScope?: string;
}): string {
  const normalized = [
    params.topic.trim().toLowerCase().replace(/\s+/g, ' '),
    params.gradeLevel || 'high_school',
    params.lang || 'en',
    params.tier || 'default',
    params.subjectScope || 'auto',
  ].join('|');
  return crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 24);
}

export function getCachedLesson(key: string): CachedLessonRecord | null {
  const store = loadStore();
  const entry = store.entries[key];
  if (!entry) return null;
  if (Date.now() - entry.createdAt > TTL_MS) {
    delete store.entries[key];
    persistStore(store);
    return null;
  }
  entry.lastAccessedAt = Date.now();
  entry.hits = (entry.hits || 0) + 1;
  persistStore(store);
  return entry;
}

export function setCachedLesson(
  key: string,
  record: Omit<CachedLessonRecord, 'key' | 'createdAt' | 'lastAccessedAt' | 'hits'>
): void {
  if (!record.scenes.length) return;
  const store = loadStore();
  const now = Date.now();
  store.entries[key] = {
    ...record,
    key,
    createdAt: now,
    lastAccessedAt: now,
    hits: 0,
  };
  evictIfNeeded(store);
  persistStore(store);
}

export function getCacheStats(): { count: number; totalHits: number; cacheFile: string } {
  const store = loadStore();
  const entries = Object.values(store.entries);
  const totalHits = entries.reduce((sum, e) => sum + (e.hits || 0), 0);
  return {
    count: entries.length,
    totalHits,
    cacheFile: CACHE_FILE,
  };
}

export function clearLessonCache(): { cleared: number } {
  const store = loadStore();
  const cleared = Object.keys(store.entries).length;
  memoryStore = { version: 1, entries: {} };
  persistStore(memoryStore);
  return { cleared };
}
