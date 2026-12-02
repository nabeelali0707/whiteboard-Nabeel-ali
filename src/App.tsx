import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { pageVariants } from './lib/motionKit';
import type { AppSettings, GradeLevel, LessonPlan, SavedLesson, ServerConfigResponse, WhiteboardScene } from './types/whiteboard';
import {
  applyThemeToDom,
  clearAllLessonsFromDb,
  deleteLessonFromDb,
  getAllLessons,
  loadSettings,
  saveLessonToDb,
  saveSettings,
} from './lib/storage';
import { CURATED_TOPICS } from './lib/curatedCatalog';
import { TopBar, type AppRoute } from './components/TopBar';
import { LandingPage } from './components/LandingPage';
import { TopicExplorer } from './components/TopicExplorer';
import { PedagogyPage } from './components/PedagogyPage';
import { StudioPage } from './components/StudioPage';
import { LibraryPage } from './components/LibraryPage';
import { SettingsPage } from './components/SettingsPage';

export default function App() {
  const [route, setRoute] = useState<AppRoute>('landing');
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [serverConfig, setServerConfig] = useState<ServerConfigResponse | null>(null);
  const [savedLessons, setSavedLessons] = useState<SavedLesson[]>([]);
  const [activeLesson, setActiveLesson] = useState<SavedLesson | null>(null);
  const [pendingPrompt, setPendingPrompt] = useState<{ question: string; gradeLevel: GradeLevel } | null>(null);

  useEffect(() => {
    applyThemeToDom(settings.theme);
  }, [settings.theme]);

  useEffect(() => {
    fetch('/api/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg: ServerConfigResponse | null) => {
        if (cfg) setServerConfig(cfg);
      })
      .catch(() => {});

    getAllLessons().then((rows) => {
      setSavedLessons(rows);
      if (rows.length > 0) {
        setActiveLesson(rows[0]);
      }
    });
  }, []);

  const handleUpdateSettings = useCallback((next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
  }, []);

  const handleSaveLesson = useCallback(async (lesson: SavedLesson) => {
    await saveLessonToDb(lesson);
    setSavedLessons((prev) => {
      const rest = prev.filter((l) => l.id !== lesson.id);
      return [lesson, ...rest];
    });
  }, []);

  const handleDeleteLesson = useCallback(
    async (id: string) => {
      await deleteLessonFromDb(id);
      setSavedLessons((prev) => prev.filter((l) => l.id !== id));
      if (activeLesson?.id === id) {
        setActiveLesson(null);
      }
    },
    [activeLesson?.id]
  );

  const handleImportLessons = useCallback(async (imported: SavedLesson[]) => {
    for (const item of imported) {
      if (item && item.title && Array.isArray(item.scenes)) {
        const normalized: SavedLesson = {
          ...item,
          id: item.id || `imp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          updatedAt: Date.now(),
        };
        await saveLessonToDb(normalized);
      }
    }
    const all = await getAllLessons();
    setSavedLessons(all);
  }, []);

  const handleClearLibrary = useCallback(async () => {
    await clearAllLessonsFromDb();
    setSavedLessons([]);
    setActiveLesson(null);
  }, []);

  const handleLaunchCurated = useCallback(
    async (slug: string) => {
      const topic = CURATED_TOPICS.find((t) => t.slug === slug);
      if (!topic) return;

      const existing = savedLessons.find((l) => l.id === slug);
      if (existing) {
        setActiveLesson(existing);
        setRoute('studio');
        return;
      }

      try {
        const res = await fetch(topic.fixtureFile);
        const data = (await res.json()) as {
          title?: string;
          scenes?: WhiteboardScene[];
          plan?: LessonPlan;
        };
        const lesson: SavedLesson = {
          id: topic.slug,
          title: data.title || topic.title,
          topic: topic.question,
          subject: topic.subject,
          gradeLevel: topic.gradeLevel,
          lang: 'en',
          createdAt: Date.now(),
          updatedAt: Date.now(),
          curated: true,
          plan: data.plan || null,
          scenes: Array.isArray(data.scenes) ? data.scenes : [],
          studyPack: topic.studyPack,
          quiz: topic.socraticQuiz,
        };
        setActiveLesson(lesson);
        await handleSaveLesson(lesson);
        setRoute('studio');
      } catch {
        setRoute('studio');
      }
    },
    [handleSaveLesson, savedLessons]
  );

  const handleLaunchQuestion = useCallback((question: string, gradeLevel: GradeLevel) => {
    setPendingPrompt({ question, gradeLevel });
    setRoute('studio');
  }, []);

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen flex flex-col bg-[var(--paper)] text-[var(--ink)]">
      <TopBar currentRoute={route} onNavigate={setRoute} />

      <main className="flex-1">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={route} variants={pageVariants} initial="initial" animate="animate" exit="exit">
        {route === 'landing' && (
          <LandingPage
            onLaunchQuestion={handleLaunchQuestion}
            onLaunchCurated={handleLaunchCurated}
            onNavigate={setRoute}
            settings={settings}
            serverConfig={serverConfig}
            onUpdateSettings={handleUpdateSettings}
          />
        )}

        {route === 'topics' && (
          <TopicExplorer
            savedLessons={savedLessons}
            onLaunchCurated={handleLaunchCurated}
            onLaunchQuestion={handleLaunchQuestion}
          />
        )}

        {route === 'pedagogy' && (
          <PedagogyPage onNavigate={setRoute} onLaunchCurated={handleLaunchCurated} />
        )}

        {route === 'studio' && (
          <StudioPage
            activeLesson={activeLesson}
            pendingPrompt={pendingPrompt}
            onClearPendingPrompt={() => setPendingPrompt(null)}
            settings={settings}
            serverConfig={serverConfig}
            onUpdateSettings={handleUpdateSettings}
            onSaveLesson={handleSaveLesson}
            onUpdateActiveLesson={setActiveLesson}
            onNavigate={setRoute}
          />
        )}

        {route === 'library' && (
          <LibraryPage
            lessons={savedLessons}
            onOpenLesson={(lesson) => {
              setActiveLesson(lesson);
              setRoute('studio');
            }}
            onDeleteLesson={handleDeleteLesson}
            onImportLessons={handleImportLessons}
            onExploreTopics={() => setRoute('topics')}
          />
        )}

        {route === 'settings' && (
          <SettingsPage
            settings={settings}
            serverConfig={serverConfig}
            onUpdateSettings={handleUpdateSettings}
            onClearLibrary={handleClearLibrary}
          />
        )}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
    </MotionConfig>
  );
}
