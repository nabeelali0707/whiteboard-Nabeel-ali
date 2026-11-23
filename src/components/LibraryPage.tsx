import React, { useMemo, useRef, useState } from 'react';
import { Download, Play, Search, Trash2, Upload } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { CountUp, EASE_OUT, SPRING_SNAPPY, Stagger, StaggerItem } from '../lib/motionKit';
import type { SavedLesson } from '../types/whiteboard';

interface LibraryPageProps {
  lessons: SavedLesson[];
  onOpenLesson: (lesson: SavedLesson) => void;
  onDeleteLesson: (id: string) => void;
  onImportLessons: (lessons: SavedLesson[]) => void;
  onExploreTopics: () => void;
}

export const LibraryPage: React.FC<LibraryPageProps> = ({
  lessons,
  onOpenLesson,
  onDeleteLesson,
  onImportLessons,
  onExploreTopics,
}) => {
  const [search, setSearch] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return lessons;
    return lessons.filter((l) => `${l.title} ${l.topic} ${l.subject || ''}`.toLowerCase().includes(q));
  }, [lessons, search]);

  const stats = useMemo(() => {
    const total = lessons.length;
    const quizzed = lessons.filter((l) => typeof l.masteryScore === 'number');
    const avgMastery = quizzed.length
      ? Math.round(quizzed.reduce((sum, l) => sum + (l.masteryScore || 0), 0) / quizzed.length)
      : 0;
    const totalMasteredCards = lessons.reduce((sum, l) => sum + (l.flashcardsMastered || 0), 0);
    return { total, quizzedCount: quizzed.length, avgMastery, totalMasteredCards };
  }, [lessons]);

  const handleExportAll = () => {
    const blob = new Blob(
      [JSON.stringify({ app: 'whiteboard-teacher', version: 1, lessons }, null, 2)],
      { type: 'application/json' }
    );
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `whiteboard-library-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { lessons?: SavedLesson[] } | SavedLesson[];
      const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed.lessons) ? parsed.lessons : [];
      if (!list.length) {
        setImportError('The selected file did not contain valid Whiteboard Teacher lessons.');
        return;
      }
      onImportLessons(list);
    } catch {
      setImportError('Could not read JSON file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="mx-auto max-w-[1160px] px-6 py-10 space-y-10">
      <motion.header initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EASE_OUT }} className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-[var(--rule)] pb-7">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[var(--cobalt)]">Saved Lessons &amp; Progress</p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[var(--ink)]">Library &amp; <span className="hl">Mastery Tracker</span></h1>
          <p className="text-sm text-[var(--ink-muted)]">
            Every generated and curated lesson you open is saved locally in your browser with notes, flashcards, and quiz scores.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--rule)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] hover:border-[var(--cobalt)] cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import JSON</span>
          </button>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={handleFileChange} />
          {lessons.length > 0 && (
            <button
              type="button"
              onClick={handleExportAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--rule)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] hover:border-[var(--cobalt)] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export All</span>
            </button>
          )}
        </div>
      </motion.header>

      {/* Mastery Summary Strip */}
      <Stagger className="grid grid-cols-2 md:grid-cols-4 gap-4" gap={0.07}>
        <StaggerItem className="rounded-xl panel-hard bg-[var(--surface)] p-4 space-y-1">
          <span className="text-xs text-[var(--ink-muted)]">Saved Lessons</span>
          <p className="font-display text-2xl font-bold tabular-nums text-[var(--ink)]"><CountUp value={stats.total} /></p>
        </StaggerItem>
        <StaggerItem className="rounded-xl panel-hard bg-[var(--surface)] p-4 space-y-1">
          <span className="text-xs text-[var(--ink-muted)]">Average Quiz Mastery</span>
          <p className="font-display text-2xl font-bold tabular-nums text-[var(--ink)]">
            {stats.quizzedCount ? <CountUp value={stats.avgMastery} suffix="%" /> : '—'}
          </p>
        </StaggerItem>
        <StaggerItem className="rounded-xl panel-hard bg-[var(--surface)] p-4 space-y-1">
          <span className="text-xs text-[var(--ink-muted)]">Quizzes Completed</span>
          <p className="font-display text-2xl font-bold tabular-nums text-[var(--ink)]"><CountUp value={stats.quizzedCount} /></p>
        </StaggerItem>
        <StaggerItem className="rounded-xl panel-hard bg-[var(--surface)] p-4 space-y-1">
          <span className="text-xs text-[var(--ink-muted)]">Flashcards Mastered</span>
          <p className="font-display text-2xl font-bold tabular-nums text-[var(--ink)]"><CountUp value={stats.totalMasteredCards} /></p>
        </StaggerItem>
      </Stagger>

      {importError && (
        <p className="text-xs text-red-600 dark:text-red-400" role="alert">
          {importError}
        </p>
      )}

      {lessons.length > 0 && (
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search saved lessons..."
            aria-label="Search saved lessons"
            className="w-full rounded-lg border border-[var(--rule)] bg-[var(--surface)] pl-10 pr-4 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--cobalt)] focus:outline-none"
          />
        </div>
      )}

      {filtered.length === 0 ? (
        <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.4, ease: EASE_OUT }} className="rounded-xl panel-hard bg-[var(--surface)] p-12 text-center space-y-4">
          <h2 className="font-display text-xl font-bold text-[var(--ink)]">
            {lessons.length === 0 ? 'Your study library is empty' : 'No matching lessons found'}
          </h2>
          <p className="text-sm text-[var(--ink-muted)] max-w-md mx-auto">
            {lessons.length === 0
              ? 'Open any curated curriculum lesson or ask a custom question in the Studio to build your library.'
              : 'Try clearing your search filter.'}
          </p>
          {lessons.length === 0 && (
            <button
              type="button"
              onClick={onExploreTopics}
              className="rounded-lg btn-hard btn-lime px-4 py-2 text-sm font-semibold  cursor-pointer"
            >
              Browse Curated Topics
            </button>
          )}
        </motion.div>
      ) : (
        <div className="relative divide-y divide-[var(--rule)] rounded-xl panel-hard bg-[var(--surface)] overflow-hidden">
          <AnimatePresence initial={true} mode="popLayout">
          {filtered.map((lesson, i) => (
            <motion.div
              key={lesson.id}
              layout
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.35, ease: EASE_OUT, delay: Math.min(i, 8) * 0.04 } }}
              exit={{ opacity: 0, x: -24, transition: { duration: 0.2 } }}
              className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[var(--paper)]/60 transition-colors"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-muted)] tabular-nums">
                  <span>{lesson.subject || 'Custom Lesson'}</span>
                  <span aria-hidden="true">·</span>
                  <span>{lesson.scenes.length} scenes</span>
                  {typeof lesson.masteryScore === 'number' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        Mastery {lesson.masteryScore}%
                      </span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>{new Date(lesson.updatedAt || lesson.createdAt).toLocaleDateString()}</span>
                </div>
                <h2 className="font-display text-lg font-semibold text-[var(--ink)] truncate">{lesson.title}</h2>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenLesson(lesson)}
                  className="inline-flex items-center gap-1.5 rounded-lg btn-hard btn-lime px-3.5 py-2 text-xs font-semibold  cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Open</span>
                </button>
                <motion.button
                  whileHover={{ scale: 1.08 }}
                  whileTap={{ scale: 0.9 }}
                  transition={SPRING_SNAPPY}
                  type="button"
                  onClick={() => onDeleteLesson(lesson.id)}
                  aria-label={`Remove ${lesson.title}`}
                  className="p-2 rounded-lg border border-[var(--rule)] text-[var(--ink-muted)] hover:text-red-600 hover:border-red-300 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </motion.button>
              </div>
            </motion.div>
          ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
};
