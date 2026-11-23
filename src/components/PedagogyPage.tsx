import React from 'react';
import { motion } from 'motion/react';
import { EASE_OUT } from '../lib/motionKit';
import { ArrowRight, CheckCircle2, Compass, Eye, MessageSquare, Sparkles } from 'lucide-react';
import type { AppRoute } from './TopBar';

interface PedagogyPageProps {
  onNavigate: (route: AppRoute) => void;
  onLaunchCurated: (slug: string) => void;
}

export const PedagogyPage: React.FC<PedagogyPageProps> = ({ onNavigate, onLaunchCurated }) => {
  return (
    <div className="mx-auto max-w-[1160px] px-6 py-12 space-y-16">
      <motion.header initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE_OUT }} className="space-y-4 max-w-3xl">
        <p className="text-xs font-semibold text-[var(--cobalt)]">How It Works · Visual Pedagogy</p>
        <h1 className="font-display text-3xl md:text-5xl font-bold tracking-tight text-[var(--ink)] leading-[1.1]" style={{ textWrap: 'balance' }}>
          Why a live whiteboard <span className="hl">outperforms</span> walls of text
        </h1>
        <p className="text-base leading-relaxed text-[var(--ink-muted)]">
          Whiteboard Teacher applies cognitive load theory and multimedia signaling—separating planning, spatial geometry, voice pacing, and active misconception coaching into four coordinated stages.
        </p>
      </motion.header>

      {/* Four-Stage Pipeline */}
      <motion.section initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.5, ease: EASE_OUT }} className="grid grid-cols-1 md:grid-cols-2 gap-8 border-t border-[var(--rule)] pt-10">
        <div className="rounded-xl panel-hard bg-[var(--surface)] p-7 space-y-3">
          <div className="flex items-center justify-between text-xs font-mono text-[var(--ink-muted)]">
            <span>Stage 01</span>
            <span>Pre-Draw Planning</span>
          </div>
          <h2 className="font-display text-xl font-bold text-[var(--ink)]">One-idea-per-beat scaffolding</h2>
          <p className="text-sm leading-relaxed text-[var(--ink-muted)]">
            Before drawing a single stroke, the planner maps out a concrete learning goal, 6–9 sequenced beats, and key vocabulary in exact introduction order—preventing undefined jargon and cognitive overload.
          </p>
        </div>

        <div className="rounded-xl panel-hard bg-[var(--surface)] p-7 space-y-3">
          <div className="flex items-center justify-between text-xs font-mono text-[var(--ink-muted)]">
            <span>Stage 02</span>
            <span>Spatial Layout Repair</span>
          </div>
          <h2 className="font-display text-xl font-bold text-[var(--ink)]">Two-tier bounding-box verification</h2>
          <p className="text-sm leading-relaxed text-[var(--ink-muted)]">
            Every figure reports real rendered SVG bounds on a 12×7 cell grid. Tier 1 automatically nudges overlapping labels or off-board shapes; Tier 2 prevents crowding on multi-step retained boards.
          </p>
        </div>

        <div className="rounded-xl panel-hard bg-[var(--surface)] p-7 space-y-3">
          <div className="flex items-center justify-between text-xs font-mono text-[var(--ink-muted)]">
            <span>Stage 03</span>
            <span>Domain Visualizers</span>
          </div>
          <h2 className="font-display text-xl font-bold text-[var(--ink)]">DSA pointers &amp; mathematical curves</h2>
          <p className="text-sm leading-relaxed text-[var(--ink-muted)]">
            Computer science questions automatically unlock native array pointer tracing (lo, mid, hi), linked lists, trees, and marked pseudocode; math topics render live secant-to-tangent graphs and number lines.
          </p>
        </div>

        <div className="rounded-xl panel-hard bg-[var(--surface)] p-7 space-y-3">
          <div className="flex items-center justify-between text-xs font-mono text-[var(--ink-muted)]">
            <span>Stage 04</span>
            <span>Active Recall</span>
          </div>
          <h2 className="font-display text-xl font-bold text-[var(--ink)]">Socratic hint ladder &amp; study packs</h2>
          <p className="text-sm leading-relaxed text-[var(--ink-muted)]">
            At the end of a lesson, the Socratic tutor responds to misunderstandings in three measured steps—gentle nudge, focused clue, and a contrasting worked example drawn live on the board.
          </p>
        </div>
      </motion.section>

      {/* Keyboard & Interaction Reference */}
      <motion.section initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.5, ease: EASE_OUT }} className="rounded-xl panel-hard bg-[var(--surface)] p-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[var(--rule)] pb-5">
          <div>
            <h2 className="font-display text-2xl font-bold text-[var(--ink)]">Studio Controls &amp; Shortcuts</h2>
            <p className="text-sm text-[var(--ink-muted)]">Built for distraction-free study, screen readers, and reduced-motion preferences.</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('studio')}
            className="inline-flex items-center gap-2 rounded-lg btn-hard btn-lime px-4 py-2 text-sm font-semibold  cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Open Studio</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
          <div className="space-y-2">
            <div className="flex items-center gap-2 font-semibold text-[var(--ink)]">
              <Eye className="w-4 h-4 text-[var(--cobalt)]" />
              <span>Visual Inspection</span>
            </div>
            <p className="text-[var(--ink-muted)] leading-relaxed">
              Click any drawn shape, arrow, or icon directly on the canvas to pause playback and target your question to that exact element.
            </p>
          </div>
          <div className="space-y-2">
            <div className="flex items-center gap-2 font-semibold text-[var(--ink)]">
              <MessageSquare className="w-4 h-4 text-[var(--cobalt)]" />
              <span>Voice &amp; Captions</span>
            </div>
            <p className="text-[var(--ink-muted)] leading-relaxed">
              Word-synchronized captions support English, Hindi, Arabic, Urdu, Spanish, and French, including native RTL text alignment.
            </p>
          </div>
          <div className="space-y-2">
            <div className="flex items-center gap-2 font-semibold text-[var(--ink)]">
              <CheckCircle2 className="w-4 h-4 text-[var(--cobalt)]" />
              <span>Keyboard Flow</span>
            </div>
            <p className="text-[var(--ink-muted)] leading-relaxed font-mono text-xs space-y-1">
              <span className="block">Space / K — Play or pause</span>
              <span className="block">Left / Right — Previous or next scene</span>
              <span className="block">F — Fullscreen (or double-click board)</span>
              <span className="block">M — Mute · C — Captions · R — Restart</span>
            </p>
          </div>
        </div>
      </motion.section>

      {/* Try Showcase Lessons */}
      <motion.section initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.5, ease: EASE_OUT }} className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-t border-[var(--rule)] pt-8">
        <div className="space-y-1">
          <h2 className="font-display text-lg font-bold text-[var(--ink)]">See the engine in action</h2>
          <p className="text-sm text-[var(--ink-muted)]">Jump straight into our DSA pointer tracer or Calculus tangent showcase.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onLaunchCurated('how-does-binary-search-work')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--rule)] bg-[var(--surface)] px-4 py-2 text-sm font-medium text-[var(--ink)] hover:border-[var(--cobalt)] cursor-pointer"
          >
            <Compass className="w-4 h-4 text-[var(--cobalt)]" />
            <span>Binary Search Tracer</span>
          </button>
          <button
            type="button"
            onClick={() => onLaunchCurated('what-is-a-derivative')}
            className="inline-flex items-center gap-1.5 rounded-lg btn-hard btn-lime px-4 py-2 text-sm font-semibold  cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>Derivative Secant Demo</span>
          </button>
        </div>
      </motion.section>
    </div>
  );
};
