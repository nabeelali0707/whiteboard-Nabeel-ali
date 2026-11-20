import type { AppSettings, CustomProvider, SavedLesson } from '../types/whiteboard';

const SETTINGS_KEY = 'wt-studio-settings-v1';
const DB_NAME = 'whiteboard-teacher-studio';
const DB_VERSION = 1;
const STORE_LESSONS = 'lessons';

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  motion: 'system',
  captionScale: 1,
  providerId: 'gemini',
  modelId: 'gemini-4-hydrogen',
  decisionEngine: 'auto',
  customProviders: [],
  ttsProvider: 'browser',
  ttsVoice: '',
  defaultGradeLevel: 'high_school',
  defaultLang: 'en',
};

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      customProviders: Array.isArray(parsed.customProviders) ? parsed.customProviders : [],
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(next: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  applyThemeToDom(next.theme);
}

export function applyThemeToDom(theme: AppSettings['theme']): void {
  const root = document.documentElement;
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = theme === 'dark' || (theme === 'system' && prefersDark);
  root.classList.toggle('dark', isDark);
}

export function addCustomProvider(provider: Omit<CustomProvider, 'id'>): AppSettings {
  const current = loadSettings();
  const id = `custom_${Date.now().toString(36)}`;
  const next: AppSettings = {
    ...current,
    customProviders: [...current.customProviders, { ...provider, id }],
    providerId: 'custom',
    modelId: provider.modelId,
  };
  saveSettings(next);
  return next;
}

export function removeCustomProvider(id: string): AppSettings {
  const current = loadSettings();
  const filtered = current.customProviders.filter((p) => p.id !== id);
  const usingDeleted =
    current.providerId === 'custom' && !filtered.some((p) => p.modelId === current.modelId);
  const next: AppSettings = {
    ...current,
    customProviders: filtered,
    ...(usingDeleted ? { providerId: 'gemini', modelId: 'gemini-4-hydrogen' } : {}),
  };
  saveSettings(next);
  return next;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_LESSONS)) {
        db.createObjectStore(STORE_LESSONS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getAllLessons(): Promise<SavedLesson[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_LESSONS, 'readonly');
      const store = tx.objectStore(STORE_LESSONS);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as SavedLesson[]) || [];
        rows.sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveLessonToDb(lesson: SavedLesson): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_LESSONS, 'readwrite');
    tx.objectStore(STORE_LESSONS).put({
      ...lesson,
      updatedAt: Date.now(),
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteLessonFromDb(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_LESSONS, 'readwrite');
    tx.objectStore(STORE_LESSONS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllLessonsFromDb(): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_LESSONS, 'readwrite');
    tx.objectStore(STORE_LESSONS).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
