import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Compass,
  Eraser,
  FunctionSquare,
  Home,
  Layers,
  MessageSquare,
  Pause,
  PenTool,
  Play,
  RotateCcw,
  RotateCw,
  Settings,
  Shapes,
  Sparkles,
  Triangle,
} from 'lucide-react';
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

const FEATURE_PILLARS = [
  {
    id: 'tutor',
    title: 'Live AI Tutor',
    subtitle: 'Talk, ask, and interrupt mid-lesson in real time.',
    icon: MessageSquare,
    detailTitle: 'Click any drawing to ask about that exact part',
    detailBody:
      'Pause playback at any step, tap a magnet, array pointer, or tangent curve directly on the board, and ask a follow-up question by voice or text. The teacher draws a fresh clarifying beat right in sequence.',
    metric: 'Voice + text interruptions · 6 languages including Urdu, Hindi & Arabic',
  },
  {
    id: 'draws',
    title: 'Draws & Explains',
    subtitle: 'Visual explanations paced word-by-word with voice.',
    icon: PenTool,
    detailTitle: 'One idea per beat with synchronized pen & captions',
    detailBody:
      'Instead of dumping paragraphs, the planner sequences 6–9 visual beats before the first stroke. Each figure enters on cue with the narration, using warm highlights to direct your eye.',
    metric: '106+ domain figures · Two-tier automatic bounding-box repair',
  },
  {
    id: 'canvas',
    title: 'Smart Canvas',
    subtitle: 'Interactive whiteboard with DSA tracing & live graphs.',
    icon: Compass,
    detailTitle: 'Native data structures, mathematical curves & zoom camera',
    detailBody:
      'Ask an algorithm question and watch lo, mid, and hi pointers step across an array alongside marked code. Ask calculus and watch a secant line glide smoothly into the exact tangent.',
    metric: 'Seekable scene timeline · Fullscreen & reduced-motion support',
  },
  {
    id: 'companion',
    title: 'Study Companion',
    subtitle: 'Formula sheets, 3D flip flashcards & printable notes.',
    icon: Layers,
    detailTitle: 'Built-in active recall alongside every lesson',
    detailBody:
      'Every curated and custom lesson pairs the animated board with synchronized step notes, key formulas in crisp monospace, flip flashcards with mastery tracking, and a one-click printable study sheet.',
    metric: 'JSON, PDF & Print Study Guide export · Local library sync',
  },
  {
    id: 'socratic',
    title: 'Socratic Coach',
    subtitle: 'Checks understanding with hints and worked examples.',
    icon: Sparkles,
    detailTitle: 'Three-step hint ladder instead of giving away answers',
    detailBody:
      'When you finish a lesson, answer in your own words or take the mastery quiz. On a miss, the tutor offers a gentle nudge first, then a focused clue, then draws a contrasting worked example.',
    metric: 'Mastery score tracking across all subjects',
  },
];

const MARKER_SWATCHES = ['#E17055', '#DC2626', '#D97724', '#16A34A', '#2563EB', '#1D1915'];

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
  const [activeMarker, setActiveMarker] = useState(MARKER_SWATCHES[2]);
  const [activePillar, setActivePillar] = useState(FEATURE_PILLARS[0].id);
  const [sampleCardFlipped, setSampleCardFlipped] = useState(false);

  const reimaginedRef = useRef<HTMLElement>(null);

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
      onNavigate('studio');
      return;
    }
    onLaunchQuestion(trimmed, gradeLevel);
  };

  const selectedPillar = FEATURE_PILLARS.find((p) => p.id === activePillar) || FEATURE_PILLARS[0];

  return (
    <div className="w-full overflow-x-hidden">
      {/* HERO SECTION: Warm Paper + Espresso Headlines + Framed Smart Whiteboard */}
      <section className="mx-auto max-w-[1280px] px-6 pt-8 pb-16 md:pt-12 md:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Narrative & Action Column */}
          <div className="lg:col-span-5 space-y-6 order-2 lg:order-1">
            <div className="flex items-center gap-3">
              <span className="h-0.5 w-7 bg-[#D97724] shrink-0" aria-hidden="true" />
              <p className="text-xs font-semibold tracking-widest uppercase text-[#C86418]">
                For curious learners &amp; classrooms
              </p>
            </div>

            <h1
              className="font-display font-bold tracking-tight text-[var(--ink)] leading-[1.03]"
              style={{ fontSize: 'clamp(2.45rem, 4.6vw, 3.85rem)', textWrap: 'balance' }}
            >
              Your <span className="text-[#D97724]">AI Tutor.</span>
              <br />
              Explains like a real teacher.
            </h1>

            <p className="text-base md:text-lg leading-relaxed text-[var(--ink-muted)] max-w-[48ch]">
              A live whiteboard tutor that draws, speaks out loud, and quizzes you on any topic — teaching on a smart canvas just like your favourite teacher, available 24/7.
            </p>

            {/* Primary & Secondary Action Buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('studio')}
                className="inline-flex items-center gap-2.5 rounded-full bg-[#1E1A16] hover:bg-[#332C25] dark:bg-[#F5F1E8] dark:text-[#1D1915] px-6 py-3.5 text-sm font-semibold text-[#F8F4EC] whitespace-nowrap shrink-0 cursor-pointer shadow-sm transition-colors"
              >
                <span>Start learning</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setPreviewPlaying((p) => !p);
                  reimaginedRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="inline-flex items-center gap-2 rounded-full border border-[var(--rule)] bg-[var(--surface)] hover:border-[#D97724] px-5 py-3.5 text-sm font-semibold text-[var(--ink)] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <Play className="w-4 h-4 text-[#D97724]" />
                <span>See how it works</span>
              </button>
            </div>

            {/* Quick Custom Prompt Bar */}
            <form
              onSubmit={handleHeroSubmit}
              className="rounded-2xl border border-[var(--rule)] bg-[var(--surface)] p-2.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shadow-xs"
            >
              <input
                type="text"
                maxLength={200}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask anything... e.g. How does binary search work?"
                aria-label="Ask a question to generate a whiteboard lesson"
                className="flex-1 min-w-0 bg-transparent px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none"
              />
              <div className="flex items-center gap-2 shrink-0">
                <select
                  aria-label="Grade level"
                  value={gradeLevel}
                  onChange={(e) => setGradeLevel(e.target.value as GradeLevel)}
                  className="rounded-lg border border-[var(--rule)] bg-[var(--paper)] px-2.5 py-2 text-xs font-medium text-[var(--ink)] cursor-pointer"
                >
                  <option value="elementary">Elementary</option>
                  <option value="high_school">High School</option>
                  <option value="university">University</option>
                  <option value="visual">Visual</option>
                </select>
                <button
                  type="submit"
                  className="rounded-xl bg-[#D97724] hover:bg-[#B85F18] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap cursor-pointer transition-colors"
                >
                  Draw it
                </button>
              </div>
            </form>

            {/* Clean Trust Metadata (No pills, no fake numbers) */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[var(--ink-muted)] pt-1">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#D97724]" />
                <span>No signup required</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-[#D97724]" />
                <span>Urdu, Hindi, Arabic &amp; English</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-[#D97724]" />
                <span>12 instant lessons + study packs</span>
              </span>
            </div>
          </div>

          {/* Right Smart Whiteboard Tablet Frame (Inspired by Sir Jee Tablet Frame) */}
          <div className="lg:col-span-7 order-1 lg:order-2">
            <div className="rounded-[26px] bg-[#231F1B] p-2.5 md:p-3.5 shadow-2xl border border-[#3B342D]">
              <div className="rounded-[18px] overflow-hidden bg-white flex">
                {/* Left Vertical Studio Dock */}
                <div className="hidden sm:flex w-12 bg-[#1D1915] py-3 flex-col items-center justify-between shrink-0 border-r border-white/10">
                  <div className="flex flex-col items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewSlug(PREVIEW_SLUGS[0].slug)}
                      title="Physics & Mechanics"
                      className={`p-2 rounded-xl cursor-pointer transition-colors ${
                        previewSlug === PREVIEW_SLUGS[0].slug
                          ? 'bg-[#D97724] text-white'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      <PenTool className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewSlug(PREVIEW_SLUGS[1].slug)}
                      title="Algorithms & Data Structures"
                      className={`p-2 rounded-xl cursor-pointer transition-colors ${
                        previewSlug === PREVIEW_SLUGS[1].slug
                          ? 'bg-[#D97724] text-white'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      <Shapes className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewSlug(PREVIEW_SLUGS[2].slug)}
                      title="Mathematics & Calculus"
                      className={`p-2 rounded-xl cursor-pointer transition-colors ${
                        previewSlug === PREVIEW_SLUGS[2].slug
                          ? 'bg-[#D97724] text-white'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      <FunctionSquare className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('topics')}
                      title="All Curriculum Topics"
                      className="p-2 rounded-xl text-zinc-400 hover:text-white cursor-pointer"
                    >
                      <Triangle className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('library')}
                      title="Saved Library"
                      className="p-2 rounded-xl text-zinc-400 hover:text-white cursor-pointer"
                    >
                      <Layers className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex flex-col items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigate('studio')}
                      title="Open Full Studio"
                      className="p-2 rounded-xl text-zinc-400 hover:text-white cursor-pointer"
                    >
                      <Home className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('settings')}
                      title="Model & Voice Settings"
                      className="p-2 rounded-xl text-zinc-400 hover:text-white cursor-pointer"
                    >
                      <Settings className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Inner Whiteboard Surface */}
                <div className="flex-1 min-w-0 flex flex-col bg-white">
                  {/* Mini Tablet Header */}
                  <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-zinc-200 bg-[#FCFBF8]">
                    <div className="flex items-center gap-1 p-0.5 rounded-lg bg-zinc-100 border border-zinc-200">
                      {PREVIEW_SLUGS.map((item) => {
                        const active = previewSlug === item.slug;
                        return (
                          <button
                            key={item.slug}
                            type="button"
                            onClick={() => setPreviewSlug(item.slug)}
                            className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                              active
                                ? 'bg-white text-[#1D1915] shadow-2xs'
                                : 'text-zinc-600 hover:text-[#1D1915]'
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
                      className="text-xs font-semibold text-[#C86418] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Open with notes →
                    </button>
                  </div>

                  {/* Real Interactive Whiteboard Engine */}
                  <div className="p-2 bg-white">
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

                  {/* Marker Color Bar (matching the tactile whiteboard palette feel) */}
                  <div className="px-4 py-2.5 border-t border-zinc-200 bg-[#FCFBF8] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5 text-zinc-500">
                        <PenTool className="w-3.5 h-3.5 text-[#1D1915]" />
                        <Eraser className="w-3.5 h-3.5" />
                      </div>
                      <span className="h-4 w-px bg-zinc-200" aria-hidden="true" />
                      <div className="flex items-center gap-2">
                        {MARKER_SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => setActiveMarker(hex)}
                            aria-label={`Select marker color ${hex}`}
                            style={{ backgroundColor: hex }}
                            className={`w-4 h-4 rounded-full cursor-pointer transition-transform ${
                              activeMarker === hex ? 'ring-2 ring-offset-2 ring-zinc-400 scale-110' : 'hover:scale-105'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewPlaying((p) => !p)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#1E1A16] px-3 py-1 text-[11px] font-semibold text-white cursor-pointer"
                      >
                        {previewPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                        <span>{previewPlaying ? 'Pause' : 'Play preview'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewSceneIdx(0);
                          setPreviewPlaying(true);
                        }}
                        aria-label="Restart preview"
                        className="p-1 text-zinc-500 hover:text-zinc-900 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* BAND 2: WARM HONEY-SAND SECTION ("The Tutoring Experience, Reimagined.") */}
      <section
        ref={reimaginedRef}
        className="w-full bg-gradient-to-b from-[#F0DEB4] via-[#EAD29B] to-[#F8F4EC] text-[#1D1915] py-16 md:py-24 border-t border-[#E4D1A1]"
      >
        <div className="mx-auto max-w-[1200px] px-6 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <p className="text-xs font-semibold tracking-wide text-[#7C4716]">Scroll to explore</p>
            <h2
              className="font-display font-bold tracking-tight text-[#1D1915] leading-[1.08]"
              style={{ fontSize: 'clamp(2rem, 4vw, 3.25rem)', textWrap: 'balance' }}
            >
              The Tutoring Experience, Reimagined.
            </h2>
            <p className="text-base text-[#4A4137] leading-relaxed">
              Whiteboard Teacher doesn&apos;t just reply with text — it plans beats, draws live diagrams, speaks out loud, and builds study notes so you truly understand.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Stacked Interactive Feature Cards (Inspired by Screenshot 3) */}
            <div className="lg:col-span-5 space-y-3">
              {FEATURE_PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                const active = activePillar === pillar.id;
                return (
                  <button
                    key={pillar.id}
                    type="button"
                    onClick={() => setActivePillar(pillar.id)}
                    className={`w-full text-left rounded-2xl p-4 flex items-center gap-4 transition-all cursor-pointer border ${
                      active
                        ? 'bg-white border-[#D97724] shadow-md'
                        : 'bg-white/75 border-black/5 hover:bg-white/95'
                    }`}
                  >
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                        active ? 'bg-[#D97724] text-white' : 'bg-[#F5E6D0] text-[#B85F18]'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-bold text-[#1D1915]">{pillar.title}</h3>
                      <p className="text-xs text-[#5C5349] truncate">{pillar.subtitle}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Right Interactive Detail & Study Companion Spotlight */}
            <div className="lg:col-span-7 rounded-2xl border border-black/10 bg-white/95 p-6 md:p-8 shadow-sm space-y-6">
              <div className="space-y-2">
                <p className="text-xs font-mono font-semibold text-[#C86418]">{selectedPillar.title}</p>
                <h3 className="font-display text-2xl font-bold text-[#1D1915]">{selectedPillar.detailTitle}</h3>
                <p className="text-sm leading-relaxed text-[#4A4137]">{selectedPillar.detailBody}</p>
                <p className="text-xs font-mono text-[#6B5F52] pt-1">{selectedPillar.metric}</p>
              </div>

              {/* Interactive Sample Flip Flashcard inside the Spotlight */}
              <div className="border-t border-zinc-200 pt-5 space-y-3">
                <div className="flex items-center justify-between text-xs text-zinc-600">
                  <span className="font-semibold">Try an interactive study flashcard</span>
                  <button
                    type="button"
                    onClick={() => setSampleCardFlipped((f) => !f)}
                    className="inline-flex items-center gap-1 font-semibold text-[#C86418] cursor-pointer"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>Flip card</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setSampleCardFlipped((f) => !f)}
                  className="w-full text-left perspective-1000 cursor-pointer"
                >
                  <div
                    className={`relative h-44 w-full transition-transform duration-300 preserve-3d ${
                      sampleCardFlipped ? 'rotate-y-180' : ''
                    }`}
                  >
                    <div className="absolute inset-0 backface-hidden rounded-xl border border-zinc-200 bg-[#FAF7F0] p-5 flex flex-col justify-between">
                      <span className="text-[11px] font-mono text-zinc-500">Physics · Motor Commutator</span>
                      <p className="font-display text-lg font-semibold text-[#1D1915]">
                        What problem does a split-ring commutator solve inside an electric motor?
                      </p>
                      <span className="text-xs font-semibold text-[#C86418]">Click to reveal answer →</span>
                    </div>
                    <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-xl border border-[#D97724] bg-[#FFFDF8] p-5 flex flex-col justify-between">
                      <span className="text-[11px] font-mono text-[#C86418]">Explanation</span>
                      <p className="text-sm leading-relaxed text-[#1D1915]">
                        It flips electric current every half turn so magnetic forces keep pushing the loop around in one continuous direction instead of stalling halfway.
                      </p>
                      <span className="text-[11px] font-mono text-zinc-500">τ = N · I · A · B · sin(φ)</span>
                    </div>
                  </div>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('pedagogy')}
                  className="text-xs font-semibold text-[#1D1915] hover:text-[#C86418] cursor-pointer"
                >
                  Read full pedagogy breakdown →
                </button>
                <button
                  type="button"
                  onClick={() => onLaunchCurated('how-does-a-motor-work')}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#1E1A16] hover:bg-[#332C25] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  <span>Launch full lesson</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* BAND 3: CURATED DISCIPLINES & BESPOKE STUDIO SHOWCASE */}
      <section className="mx-auto max-w-[1280px] px-6 py-16 space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-semibold text-[var(--cobalt)]">Curated Curriculum</p>
            <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-[var(--ink)]" style={{ textWrap: 'balance' }}>
              Start instantly with 12 visual lessons across STEM &amp; CS
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('topics')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--ink)] hover:text-[var(--cobalt)] cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Explore topic directory</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <button
            type="button"
            onClick={() => onLaunchCurated('how-does-a-motor-work')}
            className="text-left rounded-2xl border border-[var(--rule)] bg-[var(--surface)] overflow-hidden hover:border-[var(--cobalt)] transition-colors cursor-pointer flex flex-col"
          >
            <div className="aspect-[4/3] w-full bg-[var(--surface-muted)] overflow-hidden">
              <img
                src="/src/assets/images/subject_stem_physics_1795167830138.jpg"
                alt="Copper coil and magnet with hand-inked magnetic field lines"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5 space-y-1.5">
              <p className="text-xs text-[var(--ink-muted)]">Physics · 4 lessons</p>
              <h3 className="font-display text-lg font-bold text-[var(--ink)]">Electromagnetism, Waves &amp; Space</h3>
              <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
                Electric motors, Rayleigh scattering, sound compression waves, and black holes.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onLaunchCurated('how-does-binary-search-work')}
            className="text-left rounded-2xl border border-[var(--rule)] bg-[var(--surface)] overflow-hidden hover:border-[var(--cobalt)] transition-colors cursor-pointer flex flex-col"
          >
            <div className="aspect-[4/3] w-full bg-[var(--surface-muted)] overflow-hidden">
              <img
                src="/src/assets/images/subject_cs_algorithms_1795167828185.jpg"
                alt="Binary search array and recursive tree diagram on grid paper"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5 space-y-1.5">
              <p className="text-xs text-[var(--ink-muted)]">Computer Science · DSA Tracer</p>
              <h3 className="font-display text-lg font-bold text-[var(--ink)]">Algorithms &amp; Wireless Packets</h3>
              <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
                Step-by-step pointer tracing for Binary Search plus Wi-Fi radio modulation.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onLaunchCurated('what-is-a-derivative')}
            className="text-left rounded-2xl border border-[var(--rule)] bg-[var(--surface)] overflow-hidden hover:border-[var(--cobalt)] transition-colors cursor-pointer flex flex-col"
          >
            <div className="aspect-[4/3] w-full bg-[var(--surface-muted)] overflow-hidden">
              <img
                src="/src/assets/images/subject_math_calculus_1795167828729.jpg"
                alt="Hand-inked derivative tangent curve and brass ruler on warm cotton paper"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5 space-y-1.5">
              <p className="text-xs text-[var(--ink-muted)]">Mathematics &amp; Biology · 5 lessons</p>
              <h3 className="font-display text-lg font-bold text-[var(--ink)]">Calculus, Compounding &amp; Life Sciences</h3>
              <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
                Animated secant-to-tangent limits, compound growth, DNA, vaccines, and photosynthesis.
              </p>
            </div>
          </button>
        </div>

        {/* Quiet Editorial Footer */}
        <footer className="border-t border-[var(--rule)] pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[var(--ink-muted)]">
          <div className="space-y-1">
            <p className="font-display font-semibold text-sm text-[var(--ink)]">Whiteboard Teacher</p>
            <p>Visual lessons are AI-assisted; verify critical calculations against primary coursework.</p>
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
      </section>
    </div>
  );
};
