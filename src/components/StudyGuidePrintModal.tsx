import React, { useState } from 'react';
import { motion } from 'motion/react';
import { EASE_OUT } from '../lib/motionKit';
import { Check, Copy, Printer, X } from 'lucide-react';
import type { SavedLesson } from '../types/whiteboard';

interface StudyGuidePrintModalProps {
  lesson: SavedLesson;
  onClose: () => void;
}

export const StudyGuidePrintModal: React.FC<StudyGuidePrintModalProps> = ({ lesson, onClose }) => {
  const [copied, setCopied] = useState(false);

  const copyMarkdown = () => {
    const lines: string[] = [
      `# ${lesson.title}`,
      lesson.plan?.goal ? `**Goal:** ${lesson.plan.goal}` : '',
      lesson.plan?.terms?.length ? `**Key Terms:** ${lesson.plan.terms.join(', ')}` : '',
      '',
      '## Step-by-Step Notes',
      ...lesson.scenes.map((s, i) => `${i + 1}. ${s.say}`),
    ];
    if (lesson.studyPack?.takeaways?.length) {
      lines.push('', '## Key Takeaways', ...lesson.studyPack.takeaways.map((t) => `- ${t}`));
    }
    if (lesson.studyPack?.formulas?.length) {
      lines.push(
        '',
        '## Formulas & Rules',
        ...lesson.studyPack.formulas.map((f) => `- **${f.label}:** \`${f.expression}\` (${f.variables})`)
      );
    }
    if (lesson.studyPack?.flashcards?.length) {
      lines.push(
        '',
        '## Flashcards',
        ...lesson.studyPack.flashcards.map((c) => `- **Q:** ${c.front}\n  **A:** ${c.back}`)
      );
    }
    navigator.clipboard?.writeText(lines.filter(Boolean).join('\n')).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Printable Study Guide"
    >
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.98 }}
        transition={{ duration: 0.3, ease: EASE_OUT }}
        className="w-full max-w-4xl rounded-xl border border-[var(--rule)] bg-white text-[#18181B] shadow-xl overflow-hidden my-auto max-h-[90vh] flex flex-col">
        <div className="no-print flex items-center justify-between gap-4 px-6 py-4 border-b border-zinc-200 bg-[#F7F5EF]">
          <div>
            <h2 className="font-display text-lg font-bold">Printable Study Guide</h2>
            <p className="text-xs text-zinc-600">Formatted cleanly for printing or saving as PDF</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={copyMarkdown}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied Markdown' : 'Copy Notes'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] hover:bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Study Guide</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close study guide"
              className="p-1.5 rounded-lg text-zinc-600 hover:bg-zinc-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-8 overflow-y-auto space-y-8 bg-white text-[#18181B]">
          <header className="border-b border-zinc-200 pb-5 space-y-2">
            <p className="text-xs font-mono text-zinc-500">
              Whiteboard Teacher Study Sheet · {lesson.subject || 'Lesson'} · {lesson.scenes.length} Scenes
            </p>
            <h1 className="font-display text-3xl font-bold tracking-tight">{lesson.title}</h1>
            {lesson.plan?.goal && <p className="text-sm text-zinc-700">{lesson.plan.goal}</p>}
            {lesson.plan?.terms && lesson.plan.terms.length > 0 && (
              <p className="text-xs text-zinc-600 pt-1">
                <strong className="font-semibold text-zinc-900">Key Terms:</strong> {lesson.plan.terms.join(' · ')}
              </p>
            )}
          </header>

          {lesson.studyPack?.takeaways && lesson.studyPack.takeaways.length > 0 && (
            <section className="space-y-2 print-break-inside-avoid">
              <h3 className="font-display text-lg font-bold border-b border-zinc-200 pb-1">Key Takeaways</h3>
              <ul className="list-disc pl-5 space-y-1.5 text-sm text-zinc-800">
                {lesson.studyPack.takeaways.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </section>
          )}

          {lesson.studyPack?.formulas && lesson.studyPack.formulas.length > 0 && (
            <section className="space-y-3 print-break-inside-avoid">
              <h3 className="font-display text-lg font-bold border-b border-zinc-200 pb-1">Formulas &amp; Rules</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {lesson.studyPack.formulas.map((f, idx) => (
                  <div key={idx} className="rounded-lg border border-zinc-200 p-4 space-y-1">
                    <p className="text-xs font-semibold text-zinc-600">{f.label}</p>
                    <p className="font-mono text-sm font-semibold text-[#1D4ED8]">{f.expression}</p>
                    <p className="text-xs text-zinc-600">{f.variables}</p>
                    <p className="text-xs text-zinc-700 pt-1">{f.note}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="space-y-3">
            <h3 className="font-display text-lg font-bold border-b border-zinc-200 pb-1">Step-by-Step Lesson Outline</h3>
            <ol className="space-y-2.5">
              {lesson.scenes
                .filter((s) => !s.inserted)
                .map((sc, idx) => (
                  <li key={idx} className="flex gap-3 text-sm leading-relaxed print-break-inside-avoid">
                    <span className="font-mono text-xs font-semibold text-zinc-500 pt-0.5 tabular-nums w-6 shrink-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="text-zinc-800">{sc.say}</span>
                  </li>
                ))}
            </ol>
          </section>

          {lesson.studyPack?.flashcards && lesson.studyPack.flashcards.length > 0 && (
            <section className="space-y-3 print-break-inside-avoid">
              <h3 className="font-display text-lg font-bold border-b border-zinc-200 pb-1">Review Flashcards</h3>
              <div className="divide-y divide-zinc-200 border border-zinc-200 rounded-lg">
                {lesson.studyPack.flashcards.map((card) => (
                  <div key={card.id} className="p-3.5 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div>
                      <span className="font-semibold text-zinc-500 block mb-0.5">Prompt</span>
                      <span className="font-medium text-zinc-900">{card.front}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-zinc-500 block mb-0.5">Answer</span>
                      <span className="text-zinc-700">{card.back}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};
