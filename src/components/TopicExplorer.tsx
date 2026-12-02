import { AnimatePresence, motion } from 'motion/react';
import { EASE_OUT, SPRING_SNAPPY, Reveal } from '../lib/motionKit';
import React, { useMemo, useState } from 'react';
import { ArrowRight, Play, Search } from 'lucide-react';
import { CURATED_TOPICS } from '../lib/curatedCatalog';
import type { GradeLevel, SavedLesson } from '../types/whiteboard';

interface TopicExplorerProps {
  savedLessons: SavedLesson[];
  onLaunchCurated: (slug: string) => void;
  onLaunchQuestion: (question: string, gradeLevel: GradeLevel) => void;
}

const SUBJECTS = ['All', 'Physics', 'Computer Science', 'Mathematics', 'Biology', 'Economics & Earth'] as const;
const GRADES: Array<{ id: 'all' | GradeLevel; label: string }> = [
  { id: 'all', label: 'All Levels' },
  { id: 'elementary', label: 'Elementary' },
  { id: 'high_school', label: 'High School' },
  { id: 'university', label: 'University' },
];

const GRADE_LABEL: Record<GradeLevel, string> = {
  elementary: 'Elementary',
  high_school: 'High School',
  university: 'University',
  visual: 'Visual Intuition',
};

const PROMPT_STARTERS = [
  { title: 'How does Quicksort partition an array?', subject: 'Computer Science', grade: 'high_school' as GradeLevel },
  { title: 'How do enzymes speed up chemical reactions?', subject: 'Biology', grade: 'high_school' as GradeLevel },
  { title: 'What is Bayes Theorem and conditional probability?', subject: 'Mathematics', grade: 'university' as GradeLevel },
  { title: 'How do supply and demand set market equilibrium?', subject: 'Economics & Earth', grade: 'high_school' as GradeLevel },
  { title: 'How does a lever make heavy lifting easier?', subject: 'Physics', grade: 'elementary' as GradeLevel },
  { title: 'How does recursion use the call stack?', subject: 'Computer Science', grade: 'university' as GradeLevel },
];

export const TopicExplorer: React.FC<TopicExplorerProps> = ({
  savedLessons,
  onLaunchCurated,
  onLaunchQuestion,
}) => {
  const [subjectFilter, setSubjectFilter] = useState<(typeof SUBJECTS)[number]>('All');
  const [gradeFilter, setGradeFilter] = useState<'all' | GradeLevel>('all');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return CURATED_TOPICS.filter((topic) => {
      if (subjectFilter !== 'All' && topic.subject !== subjectFilter) return false;
      if (gradeFilter !== 'all' && topic.gradeLevel !== gradeFilter) return false;
      if (q && !`${topic.title} ${topic.summary} ${topic.subject}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [gradeFilter, search, subjectFilter]);

  return (
    <div className="mx-auto max-w-[1280px] px-6 py-10 space-y-12">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-[var(--rule)] pb-8">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-semibold text-[var(--cobalt)]">Curriculum Directory</p>
          <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-[var(--ink)]">
            Explore interactive <span className="hl">whiteboard topics</span>
          </h1>
          <p className="text-sm text-[var(--ink-muted)] leading-relaxed">
            Every curated topic below opens immediately with zero wait—complete with animated diagrams, formulas, flip flashcards, and a mastery quiz.
          </p>
        </div>

        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter topics by keyword..."
            aria-label="Filter curriculum topics"
            className="w-full rounded-lg border border-[var(--rule)] bg-[var(--surface)] pl-10 pr-4 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--cobalt)] focus:outline-none"
          />
        </div>
      </div>

      {/* Filter Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--surface-muted)] border border-[var(--rule)]">
          {SUBJECTS.map((subj) => (
            <button
              key={subj}
              type="button"
              onClick={() => setSubjectFilter(subj)}
              className={`relative px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                subjectFilter === subj ? 'text-[var(--ink)]' : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              {subjectFilter === subj && (
                <motion.span
                  layoutId="subject-pill"
                  className="absolute inset-0 rounded-md bg-[var(--surface)] shadow-sm"
                  transition={SPRING_SNAPPY}
                />
              )}
              <span className="relative">{subj}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--surface-muted)] border border-[var(--rule)]">
          {GRADES.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setGradeFilter(g.id)}
              className={`relative px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                gradeFilter === g.id ? 'text-[var(--ink)]' : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              {gradeFilter === g.id && (
                <motion.span
                  layoutId="grade-pill"
                  className="absolute inset-0 rounded-md bg-[var(--surface)] shadow-sm"
                  transition={SPRING_SNAPPY}
                />
              )}
              <span className="relative">{g.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Curated Topic Grid */}
      {filtered.length === 0 ? (
        <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.35, ease: EASE_OUT }} className="rounded-xl panel-hard bg-[var(--surface)] p-10 text-center space-y-3">
          <p className="font-display text-lg font-semibold text-[var(--ink)]">
            No curated topics match "{search || subjectFilter}"
          </p>
          <p className="text-sm text-[var(--ink-muted)]">
            You can ask the AI teacher to draw a brand-new lesson on this subject right now.
          </p>
          {search.trim() && (
            <button
              type="button"
              onClick={() => onLaunchQuestion(search.trim(), gradeFilter === 'all' ? 'high_school' : gradeFilter)}
              className="inline-flex items-center gap-2 btn-hard btn-lime rounded-full px-4 py-2 text-sm font-bold cursor-pointer"
            >
              <span>Generate "{search.trim()}"</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </motion.div>
      ) : (
        <div className="relative grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <AnimatePresence mode="popLayout" initial={true}>
          {filtered.map((topic, i) => {
            const saved = savedLessons.find((l) => l.id === topic.slug || l.title === topic.title);
            return (
              <motion.article
                key={topic.slug}
                layout
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0, transition: { duration: 0.4, ease: EASE_OUT, delay: Math.min(i, 9) * 0.05 } }}
                exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.15 } }}
                whileHover={{ y: -3 }}
                className="rounded-xl panel-hard bg-[var(--surface)] p-6 flex flex-col justify-between gap-5 hover:border-[var(--cobalt)] transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs text-[var(--ink-muted)]">
                    <span>{topic.subject}</span>
                    <span aria-hidden="true">·</span>
                    <span>{GRADE_LABEL[topic.gradeLevel]}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{topic.durationLabel}</span>
                  </div>
                  <h2 className="font-display text-xl font-bold text-[var(--ink)]">{topic.title}</h2>
                  <p className="text-sm leading-relaxed text-[var(--ink-muted)]">{topic.summary}</p>
                </div>

                <div className="pt-4 border-t border-[var(--rule)] flex items-center justify-between gap-3">
                  <span className="text-xs font-mono tabular-nums text-[var(--ink-muted)]">
                    {saved?.masteryScore != null
                      ? `Mastery ${saved.masteryScore}%`
                      : `${topic.studyPack.flashcards.length} flashcards · ${topic.studyPack.practiceQuiz.length} quiz`}
                  </span>
                  <button
                    type="button"
                    onClick={() => onLaunchCurated(topic.slug)}
                    className="inline-flex items-center gap-1.5 rounded-lg btn-hard btn-lime px-3.5 py-2 text-xs font-semibold  whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Launch Lesson</span>
                  </button>
                </div>
              </motion.article>
            );
          })}
          </AnimatePresence>
        </div>
      )}

      {/* Guided Prompt Starters for Live AI Generation */}
      <section className="border-t border-[var(--rule)] pt-10 space-y-5">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-bold text-[var(--ink)]">Live AI Lesson Starters</h2>
          <p className="text-sm text-[var(--ink-muted)]">
            Click any prompt below to watch the Studio plan beats and draw a custom lesson from scratch.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {PROMPT_STARTERS.map((starter, i) => (
            <Reveal key={starter.title} delay={(i % 3) * 0.06}>
            <button
              type="button"
              onClick={() => onLaunchQuestion(starter.title, starter.grade)}
              className="group w-full text-left rounded-xl panel-hard bg-[var(--surface)] p-4 hover:border-[var(--cobalt)] transition-colors cursor-pointer flex items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <p className="text-xs text-[var(--ink-muted)]">
                  {starter.subject} · {GRADE_LABEL[starter.grade]}
                </p>
                <p className="text-sm font-semibold text-[var(--ink)] truncate">{starter.title}</p>
              </div>
              <ArrowRight className="w-4 h-4 text-[var(--cobalt)] shrink-0 transition-transform duration-200 group-hover:translate-x-1" />
            </button>
            </Reveal>
          ))}
        </div>
      </section>
    </div>
  );
};
