import React, { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, Compass, Layers, RotateCw } from 'lucide-react';
import type { GradeLevel, WhiteboardScene } from '../types/whiteboard';
import { CURATED_TOPICS } from '../lib/curatedCatalog';
import { WhiteboardStage } from './WhiteboardStage';
import type { AppRoute } from './TopBar';

interface LandingPageProps {
  onLaunchQuestion: (question: string, gradeLevel: GradeLevel) => void;
  onLaunchCurated: (slug: string) => void;
  onNavigate: (route: AppRoute) => void;
}

const PREVIEW_SLUGS = [
  { slug: 'how-does-a-motor-work', label: 'Electric Motor', subject: 'Physics' },
  { slug: 'how-does-binary-search-work', label: 'Binary Search', subject: 'Computer Science' },
  { slug: 'what-is-a-derivative', label: 'Derivatives', subject: 'Mathematics' },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  onLaunchQuestion,
  onLaunchCurated,
  onNavigate,
}) => {
  const [question, setQuestion] = useState('');
  const [gradeLevel, setGradeLevel] = useState<GradeLevel>('high_school');
  const [previewSlug, setPreviewSlug] = useState(PREVIEW_SLUGS[0].slug);
  const [previewScenes, setPreviewScenes] = useState<WhiteboardScene[]>([]);
  const [previewTitle, setPreviewTitle] = useState('How an Electric Motor Works');
  const [previewSceneIdx, setPreviewSceneIdx] = useState(0);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [sampleCardFlipped, setSampleCardFlipped] = useState(false);

  useEffect(() => {
    let active = true;
    const topic = CURATED_TOPICS.find((t) => t.slug === previewSlug);
    if (!topic) return;

    fetch(topic.fixtureFile)
      .then((r) => r.json())
      .then((data: { title?: string; scenes?: WhiteboardScene[] }) => {
        if (!active) return;
        setPreviewTitle(data.title || topic.title);
        setPreviewScenes(Array.isArray(data.scenes) ? data.scenes : []);
        setPreviewSceneIdx(0);
        setPreviewPlaying(false);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [previewSlug]);

  const handleHeroSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed) {
      onLaunchCurated(previewSlug);
      return;
    }
    onLaunchQuestion(trimmed, gradeLevel);
  };

  return (
    <div className="mx-auto max-w-[1280px] px-6 py-10 md:py-14 space-y-20">
      {/* Hero Split: Proposition + Live Interactive Whiteboard Preview */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        <div className="lg:col-span-5 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <p className="text-xs font-medium tracking-wide text-[var(--ink-muted)]">
              Interactive Visual Pedagogy · Voice &amp; Ink Studio
            </p>
            <h1
              className="font-display font-bold tracking-tight text-[var(--ink)] leading-[1.08]"
              style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', textWrap: 'balance' }}
            >
              Ask anything. Watch it drawn step by step.
            </h1>
            <p className="text-base leading-relaxed text-[var(--ink-muted)] max-w-[54ch]">
              Whiteboard Teacher turns any concept into a structured, voice-narrated whiteboard lesson—complete with animated diagrams, step notes, formulas, flashcards, and adaptive checks.
            </p>
          </div>

          <form onSubmit={handleHeroSubmit} className="space-y-3 rounded-xl border border-[var(--rule)] bg-[var(--surface)] p-4">
            <label htmlFor="hero-question" className="block text-xs font-semibold text-[var(--ink-muted)]">
              Start a custom lesson
            </label>
            <input
              id="hero-question"
              type="text"
              maxLength={200}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="e.g., How does quicksort partition an array?"
              className="w-full rounded-lg border border-[var(--rule)] bg-[var(--paper)] px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--cobalt)] focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2">
                <label htmlFor="hero-grade" className="text-xs text-[var(--ink-muted)]">
                  Level
                </label>
                <select
                  id="hero-grade"
                  value={gradeLevel}
                  onChange={(e) => setGradeLevel(e.target.value as GradeLevel)}
                  className="rounded-lg border border-[var(--rule)] bg-[var(--paper)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] cursor-pointer"
                >
                  <option value="elementary">Elementary</option>
                  <option value="high_school">High School</option>
                  <option value="university">University</option>
                  <option value="visual">Visual Intuition</option>
                </select>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] hover:bg-blue-700 px-4 py-2 text-sm font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <span>{question.trim() ? 'Create Lesson' : 'Open Preview in Studio'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[var(--ink-muted)] tabular-nums border-t border-[var(--rule)] pt-4">
            <span>106+ domain diagrams</span>
            <span aria-hidden="true">·</span>
            <span>12 offline curated lessons</span>
            <span aria-hidden="true">·</span>
            <span>PDF, WebM &amp; Study Guide export</span>
          </div>
        </div>

        {/* Live Embedded Interactive Whiteboard */}
        <div className="lg:col-span-7 flex flex-col justify-between space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--surface-muted)] border border-[var(--rule)]">
              {PREVIEW_SLUGS.map((item) => {
                const active = previewSlug === item.slug;
                return (
                  <button
                    key={item.slug}
                    type="button"
                    onClick={() => setPreviewSlug(item.slug)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => onLaunchCurated(previewSlug)}
              className="text-xs font-semibold text-[var(--cobalt)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open with flashcards &amp; notes →
            </button>
          </div>

          <WhiteboardStage
            title={previewTitle}
            scenes={previewScenes}
            activeSceneIndex={previewSceneIdx}
            onSceneChange={setPreviewSceneIdx}
            playing={previewPlaying}
            onPlayingChange={setPreviewPlaying}
            compact
          />
        </div>
      </section>

      {/* Section 01: Pedagogy & Architecture */}
      <section className="border-t border-[var(--rule)] pt-14 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-semibold text-[var(--cobalt)]">01. Pedagogical Engine</p>
            <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-[var(--ink)]" style={{ textWrap: 'balance' }}>
              Designed around how visual memory actually works
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('pedagogy')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--ink)] hover:text-[var(--cobalt)] cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Explore pedagogy &amp; layout engine</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="space-y-2.5 pt-4 border-t border-[var(--rule)]">
            <span className="font-mono text-xs font-semibold tabular-nums text-[var(--ink-muted)]">01</span>
            <h3 className="font-display text-lg font-semibold text-[var(--ink)]">Beat-by-beat visual planning</h3>
            <p className="text-sm leading-relaxed text-[var(--ink-muted)]">
              Every topic is decomposed into 6–9 sequenced beats before drawing begins—introducing one new idea per scene and retaining anchor diagrams across steps.
            </p>
          </div>
          <div className="space-y-2.5 pt-4 border-t border-[var(--rule)]">
            <span className="font-mono text-xs font-semibold tabular-nums text-[var(--ink-muted)]">02</span>
            <h3 className="font-display text-lg font-semibold text-[var(--ink)]">Two-tier spatial verification</h3>
            <p className="text-sm leading-relaxed text-[var(--ink-muted)]">
              Each scene is preflight-drawn against real bounding boxes to eliminate overlapping labels, off-board nodes, and illegible text before the marker touches the page.
            </p>
          </div>
          <div className="space-y-2.5 pt-4 border-t border-[var(--rule)]">
            <span className="font-mono text-xs font-semibold tabular-nums text-[var(--ink-muted)]">03</span>
            <h3 className="font-display text-lg font-semibold text-[var(--ink)]">Socratic hint ladder</h3>
            <p className="text-sm leading-relaxed text-[var(--ink-muted)]">
              Instead of handing over answers immediately, the end-of-lesson tutor steps from a gentle cue to a specific hint and draws a contrasting worked example on the board.
            </p>
          </div>
        </div>
      </section>

      {/* Section 02: Subject & Curriculum Explorer Bento */}
      <section className="border-t border-[var(--rule)] pt-14 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-semibold text-[var(--cobalt)]">02. Curriculum Directory</p>
            <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-[var(--ink)]" style={{ textWrap: 'balance' }}>
              Ready-to-play visual lessons across STEM, CS, and Humanities
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('topics')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--ink)] hover:text-[var(--cobalt)] cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Browse all 12 curated topics</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Marquee Studio Feature Card */}
          <div className="lg:col-span-6 rounded-xl border border-[var(--rule)] bg-[var(--surface)] overflow-hidden flex flex-col">
            <div className="aspect-[16/9] w-full bg-[var(--surface-muted)] overflow-hidden">
              <img
                src="/src/assets/images/hero_editorial_desk_1795167830183.jpg"
                alt="Editorial drafting desk with hand-inked planetary gear diagram, waveform analysis, and brass compass"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <p className="text-xs text-[var(--ink-muted)]">Guided Grade Presets · Multilingual Scripts · Click-to-Ask</p>
                <h3 className="font-display text-xl font-bold text-[var(--ink)]">
                  Click any drawing mid-lesson to ask about that exact part
                </h3>
                <p className="text-sm leading-relaxed text-[var(--ink-muted)]">
                  Pause at any moment, click a wire loop, array pointer, or tangent line on the canvas, and ask a targeted question—the teacher draws a live side-note right in sequence.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('studio')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--cobalt)] hover:underline w-fit cursor-pointer"
              >
                <span>Enter Learning Studio</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 3 Subject Cards */}
          <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
            <button
              type="button"
              onClick={() => onLaunchCurated('how-does-a-motor-work')}
              className="text-left rounded-xl border border-[var(--rule)] bg-[var(--surface)] overflow-hidden hover:border-[var(--cobalt)] transition-colors cursor-pointer flex flex-col"
            >
              <div className="aspect-[4/3] w-full bg-[var(--surface-muted)] overflow-hidden">
                <img
                  src="/src/assets/images/subject_stem_physics_1795167830138.jpg"
                  alt="Copper wire coil and horseshoe magnet with hand-inked magnetic field arrows"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-4 space-y-1">
                <p className="text-xs text-[var(--ink-muted)]">Physics · High School</p>
                <h3 className="font-display text-base font-semibold text-[var(--ink)]">Electromagnetism &amp; Mechanics</h3>
                <p className="text-xs text-[var(--ink-muted)]">Motors, tides, sound waves, and black holes.</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onLaunchCurated('how-does-binary-search-work')}
              className="text-left rounded-xl border border-[var(--rule)] bg-[var(--surface)] overflow-hidden hover:border-[var(--cobalt)] transition-colors cursor-pointer flex flex-col"
            >
              <div className="aspect-[4/3] w-full bg-[var(--surface-muted)] overflow-hidden">
                <img
                  src="/src/assets/images/subject_cs_algorithms_1795167828185.jpg"
                  alt="Hand-inked binary search array and recursive tree diagram on grid paper"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-4 space-y-1">
                <p className="text-xs text-[var(--ink-muted)]">Computer Science · DSA Tracer</p>
                <h3 className="font-display text-base font-semibold text-[var(--ink)]">Data Structures &amp; Algorithms</h3>
                <p className="text-xs text-[var(--ink-muted)]">Pointer-traced arrays, trees, stacks, and Wi-Fi packets.</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onLaunchCurated('what-is-a-derivative')}
              className="sm:col-span-2 text-left rounded-xl border border-[var(--rule)] bg-[var(--surface)] overflow-hidden hover:border-[var(--cobalt)] transition-colors cursor-pointer grid grid-cols-1 sm:grid-cols-12"
            >
              <div className="sm:col-span-5 aspect-[4/3] sm:aspect-auto bg-[var(--surface-muted)] overflow-hidden">
                <img
                  src="/src/assets/images/subject_math_calculus_1795167828729.jpg"
                  alt="Calculus tangent curve and brass ruler on warm cotton paper"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="sm:col-span-7 p-5 flex flex-col justify-center space-y-1.5">
                <p className="text-xs text-[var(--ink-muted)]">Mathematics &amp; Economics · Live Graph Engine</p>
                <h3 className="font-display text-lg font-semibold text-[var(--ink)]">
                  Animated Functions, Secants &amp; Compounding
                </h3>
                <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
                  Watch secant lines slide continuously into tangents on live coordinate plots, or compare linear vs. exponential compounding curves.
                </p>
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* Section 03: Study Companion Showcase */}
      <section className="border-t border-[var(--rule)] pt-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-6 space-y-5">
          <p className="text-xs font-semibold text-[var(--cobalt)]">03. Study Companion</p>
          <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-[var(--ink)]" style={{ textWrap: 'balance' }}>
            Every lesson includes notes, formulas, flashcards, and printable guides
          </h2>
          <p className="text-sm leading-relaxed text-[var(--ink-muted)]">
            Learning sticks when passive watching turns into active recall. Alongside the animated whiteboard, the Studio builds synchronized step notes, formula sheets, flip flashcards, and a mastery quiz you can print or export.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="p-4 rounded-xl border border-[var(--rule)] bg-[var(--surface)] space-y-1.5">
              <BookOpen className="w-4 h-4 text-[var(--cobalt)]" />
              <p className="text-sm font-semibold text-[var(--ink)]">Step Notes</p>
              <p className="text-xs text-[var(--ink-muted)]">Click any beat to jump straight to that board state.</p>
            </div>
            <div className="p-4 rounded-xl border border-[var(--rule)] bg-[var(--surface)] space-y-1.5">
              <Layers className="w-4 h-4 text-[var(--cobalt)]" />
              <p className="text-sm font-semibold text-[var(--ink)]">Formula Sheet</p>
              <p className="text-xs text-[var(--ink-muted)]">Variables, units, and complexity rules in clean type.</p>
            </div>
            <div className="p-4 rounded-xl border border-[var(--rule)] bg-[var(--surface)] space-y-1.5">
              <Compass className="w-4 h-4 text-[var(--cobalt)]" />
              <p className="text-sm font-semibold text-[var(--ink)]">Mastery Tracker</p>
              <p className="text-xs text-[var(--ink-muted)]">Track quiz accuracy and mastered cards across sessions.</p>
            </div>
          </div>
        </div>

        {/* Interactive Sample Flip Flashcard */}
        <div className="lg:col-span-6 space-y-3">
          <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
            <span>Interactive Flashcard Sample · Click card to flip</span>
            <button
              type="button"
              onClick={() => setSampleCardFlipped((f) => !f)}
              className="inline-flex items-center gap-1 font-medium text-[var(--cobalt)] cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Flip</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => setSampleCardFlipped((f) => !f)}
            className="w-full text-left perspective-1000 cursor-pointer"
          >
            <div
              className={`relative h-56 w-full transition-transform duration-300 preserve-3d ${
                sampleCardFlipped ? 'rotate-y-180' : ''
              }`}
            >
              <div className="absolute inset-0 backface-hidden rounded-xl border border-[var(--rule)] bg-[var(--surface)] p-7 flex flex-col justify-between">
                <span className="text-xs font-mono text-[var(--ink-muted)]">Question · Physics · Scene 5</span>
                <p className="font-display text-xl font-semibold text-[var(--ink)]">
                  What problem does a split-ring commutator solve inside an electric motor?
                </p>
                <span className="text-xs text-[var(--cobalt)] font-medium">Click to reveal explanation →</span>
              </div>
              <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-xl border border-[var(--cobalt)] bg-[var(--surface)] p-7 flex flex-col justify-between">
                <span className="text-xs font-mono text-[var(--cobalt)]">Answer</span>
                <p className="text-base leading-relaxed text-[var(--ink)]">
                  It flips the direction of electric current every half turn so the magnetic forces keep pushing the wire loop around in one continuous direction instead of rocking back and forth.
                </p>
                <span className="text-xs text-[var(--ink-muted)]">Formula: τ = N · I · A · B · sin(φ)</span>
              </div>
            </div>
          </button>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-[var(--rule)] pt-8 pb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[var(--ink-muted)]">
        <div className="space-y-1">
          <p className="font-display font-semibold text-sm text-[var(--ink)]">Whiteboard Teacher</p>
          <p>Visual lessons generated with AI may occasionally simplify edge details; verify critical calculations.</p>
        </div>
        <div className="flex items-center gap-6">
          <button type="button" onClick={() => onNavigate('topics')} className="hover:text-[var(--ink)] cursor-pointer">
            Topics
          </button>
          <button type="button" onClick={() => onNavigate('pedagogy')} className="hover:text-[var(--ink)] cursor-pointer">
            Pedagogy
          </button>
          <button type="button" onClick={() => onNavigate('library')} className="hover:text-[var(--ink)] cursor-pointer">
            Library
          </button>
          <button type="button" onClick={() => onNavigate('settings')} className="hover:text-[var(--ink)] cursor-pointer">
            Settings
          </button>
        </div>
      </footer>
    </div>
  );
};
