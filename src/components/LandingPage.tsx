import React, { useEffect, useRef, useState } from 'react';
import { MotionConfig, motion } from 'motion/react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Box,
  CheckCircle2,
  Compass,
  Cpu,
  Eraser,
  FunctionSquare,
  GitBranch,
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
} from 'lucide-react';
import type { AppSettings, GradeLevel, ServerConfigResponse, WhiteboardScene } from '../types/whiteboard';
import { CURATED_TOPICS } from '../lib/curatedCatalog';
import { WhiteboardStage } from './WhiteboardStage';
import { SpatialShowcase3D, type SpatialModelId } from './SpatialShowcase3D';
import type { AppRoute } from './TopBar';

interface LandingPageProps {
  onLaunchQuestion: (question: string, gradeLevel: GradeLevel) => void;
  onLaunchCurated: (slug: string) => void;
  onNavigate: (route: AppRoute) => void;
  settings?: AppSettings;
  serverConfig?: ServerConfigResponse | null;
  onUpdateSettings?: (next: AppSettings) => void;
}

const PREVIEW_SLUGS = [
  { slug: 'how-does-a-motor-work', label: 'Electric Motor', subject: 'Physics', spatial: 'motor' as SpatialModelId },
  { slug: 'how-does-binary-search-work', label: 'Binary Search', subject: 'Computer Science', spatial: 'bst' as SpatialModelId },
  { slug: 'what-is-a-derivative', label: 'Derivatives', subject: 'Mathematics', spatial: 'calculus' as SpatialModelId },
];

const FEATURE_PILLARS = [
  {
    id: 'tutor',
    title: 'Live AI Tutor',
    subtitle: 'Talk, ask, and interrupt mid-lesson in real time.',
    icon: MessageSquare,
    detailTitle: 'Click any drawing to ask about that exact part',
    detailBody:
      'Pause playback at any step, tap a stator magnet, array pointer, or tangent curve directly on the board, and ask a follow-up question by voice or text. The teacher draws a fresh clarifying beat right in sequence.',
    metric: 'Voice + text interruptions · 6 languages including Urdu, Hindi & Arabic',
    model: 'motor' as SpatialModelId,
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
    model: 'calculus' as SpatialModelId,
  },
  {
    id: 'canvas',
    title: 'Smart Canvas & 3D Lab',
    subtitle: '2D DSA array tracing, curves & orbitable 3D models.',
    icon: Box,
    detailTitle: 'From hand-inked diagrams to orbitable spatial geometry',
    detailBody:
      'Watch lo, mid, and hi pointers march across arrays on the 2D board, or inspect spinning DC motor coils, gradient tangent planes, and balanced search trees in interactive WebGL.',
    metric: 'Seekable timeline · Orbitable PBR Three.js models · Reduced-motion ready',
    model: 'bst' as SpatialModelId,
  },
  {
    id: 'companion',
    title: 'Study Companion',
    subtitle: 'Formula sheets, 3D flip flashcards & printable notes.',
    icon: Layers,
    detailTitle: 'Built-in active recall alongside every lesson',
    detailBody:
      'Every curated and custom lesson pairs the animated board with synchronized step notes, key formulas in crisp monospace, flip flashcards with mastery tracking, and a one-click printable study sheet.',
    metric: 'JSON & Print Study Guide export · Local library sync',
    model: 'calculus' as SpatialModelId,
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
    model: 'motor' as SpatialModelId,
  },
];

const MARKER_SWATCHES = ['#E17055', '#DC2626', '#D97724', '#16A34A', '#2563EB', '#1D1915'];

export const LandingPage: React.FC<LandingPageProps> = ({
  onLaunchQuestion,
  onLaunchCurated,
  onNavigate,
  settings,
  serverConfig,
  onUpdateSettings,
}) => {
  const [question, setQuestion] = useState('');
  const [gradeLevel, setGradeLevel] = useState<GradeLevel>(settings?.defaultGradeLevel || 'high_school');
  const [heroMode, setHeroMode] = useState<'2d' | '3d'>('2d');
  const [spatialModel, setSpatialModel] = useState<SpatialModelId>('motor');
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
  const geminiModels =
    serverConfig?.llm?.find((p) => p.id === 'gemini')?.models || [
      { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', description: 'Balanced reasoning' },
      { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash Lite', description: 'Rapid draft' },
    ];

  return (
    <MotionConfig reducedMotion="user">
      <div className="w-full overflow-x-hidden">
        {/* HERO SECTION: Warm Paper + Espresso Ink + Interactive Tablet Studio */}
        <section className="relative mx-auto max-w-[1280px] px-6 pt-8 pb-16 md:pt-12 md:pb-24">
          <Sparkles className="floater hidden md:block w-9 h-9 text-[var(--edge)] top-6 left-[44%]" style={{ ['--r' as string]: '-10deg' }} aria-hidden="true" />
          <Shapes className="floater hidden md:block w-8 h-8 text-[var(--cobalt)] bottom-10 left-[2%]" style={{ animationDelay: '-2s', ['--r' as string]: '12deg' }} aria-hidden="true" />
          <Compass className="floater spin hidden md:block w-8 h-8 text-[var(--edge)] top-4 right-[3%]" aria-hidden="true" />
          <PenTool className="floater hidden md:block w-8 h-8 text-[var(--edge)] bottom-6 right-[46%]" style={{ animationDelay: '-4s', ['--r' as string]: '25deg' }} aria-hidden="true" />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Narrative & Quick Launcher */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-5 space-y-6 order-2 lg:order-1"
            >
              <div className="flex items-center gap-3">
                <span className="h-0.5 w-7 bg-[var(--cobalt)] shrink-0" aria-hidden="true" />
                <p className="text-xs font-semibold tracking-widest uppercase text-[var(--cobalt)]">
                  Visual Studio · 2D Chalk &amp; 3D Spatial
                </p>
              </div>

              <h1
                className="font-display font-bold tracking-tight text-[var(--ink)] leading-[1.03]"
                style={{ fontSize: 'clamp(2.45rem, 4.6vw, 3.85rem)', textWrap: 'balance' }}
              >
                Your Visual Tutor.
                <br />
                <span className="hl">Draws, Speaks</span> &amp; Explains.
              </h1>

              <p className="text-base md:text-lg leading-relaxed text-[var(--ink-muted)] max-w-[48ch]">
                Ask any STEM, coding, or math question and watch an interactive lesson unfold stroke by stroke with synchronized narration, 3D spatial models, and study flashcards.
              </p>

              {/* Primary & Secondary Action Buttons */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('studio')}
                  className="btn-hard btn-lime inline-flex items-center gap-2.5 rounded-full px-6 py-3.5 text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer"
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
                  className="btn-hard inline-flex items-center gap-2 rounded-full bg-[var(--surface)] px-5 py-3.5 text-sm font-bold text-[var(--ink)] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="w-4 h-4 text-[var(--cobalt)]" />
                  <span>Explore 3D &amp; board lab</span>
                </button>
              </div>

              {/* Quick Custom Prompt Bar + Gemini Model & Grade Picker */}
              <form
                onSubmit={handleHeroSubmit}
                className="card-hard rounded-2xl bg-[var(--surface)] p-3 space-y-2.5"
              >
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    type="text"
                    maxLength={200}
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder="Ask anything... e.g. How does binary search work?"
                    aria-label="Ask a question to generate a whiteboard lesson"
                    className="flex-1 min-w-0 bg-transparent px-2.5 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-[var(--lime)] border-2 border-[var(--edge)] hover:opacity-90 px-4 py-2 text-xs font-semibold text-[#1D1915] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    Draw it
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--rule)] pt-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Grade level"
                      value={gradeLevel}
                      onChange={(e) => setGradeLevel(e.target.value as GradeLevel)}
                      className="rounded-lg border border-[var(--rule)] bg-[var(--paper)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] cursor-pointer"
                    >
                      <option value="elementary">Elementary</option>
                      <option value="high_school">High School</option>
                      <option value="university">University</option>
                      <option value="visual">Visual Intuition</option>
                    </select>

                    {settings && onUpdateSettings && (
                      <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--rule)] bg-[var(--paper)] px-2 py-1">
                        <Cpu className="w-3.5 h-3.5 text-[var(--cobalt)]" aria-hidden="true" />
                        <select
                          aria-label="Gemini model"
                          value={settings.providerId === 'gemini' ? settings.modelId : geminiModels[0].id}
                          onChange={(e) =>
                            onUpdateSettings({
                              ...settings,
                              providerId: 'gemini',
                              modelId: e.target.value,
                            })
                          }
                          className="bg-transparent text-xs font-medium text-[var(--ink)] cursor-pointer focus:outline-none"
                        >
                          {geminiModels.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigate('settings')}
                    className="text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--cobalt)] cursor-pointer"
                  >
                    Custom providers →
                  </button>
                </div>
              </form>

              {/* Clean Trust Metadata */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[var(--ink-muted)] pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[var(--cobalt)]" />
                  <span>No signup required</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-[var(--cobalt)]" />
                  <span>Urdu, Hindi, Arabic &amp; English</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5 text-[var(--cobalt)]" />
                  <span>12 instant lessons + study packs</span>
                </span>
              </div>
            </motion.div>

            {/* Right Smart Studio Tablet Frame (2D Live Whiteboard <-> 3D Three.js Mode) */}
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-7 order-1 lg:order-2"
            >
              <div className="rounded-[26px] bg-[#231F1B] p-2.5 md:p-3.5 shadow-2xl border border-[#3B342D]">
                <div className="rounded-[18px] overflow-hidden bg-white flex">
                  {/* Left Vertical Studio Icon Dock */}
                  <div className="hidden sm:flex w-12 bg-[#1D1915] py-3 flex-col items-center justify-between shrink-0 border-r border-white/10">
                    <div className="flex flex-col items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setHeroMode('2d')}
                        title="2D Animated Whiteboard"
                        className={`p-2 rounded-xl cursor-pointer transition-colors ${
                          heroMode === '2d'
                            ? 'bg-[var(--lime)] border-2 border-[var(--edge)] text-[#1D1915]'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        <PenTool className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setHeroMode('3d')}
                        title="Interactive 3D Spatial Lab"
                        className={`p-2 rounded-xl cursor-pointer transition-colors ${
                          heroMode === '3d'
                            ? 'bg-[var(--lime)] border-2 border-[var(--edge)] text-[#1D1915]'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        <Box className="w-4 h-4" />
                      </button>

                      <span className="w-5 h-px bg-white/10 my-1" aria-hidden="true" />

                      <button
                        type="button"
                        onClick={() => {
                          setPreviewSlug(PREVIEW_SLUGS[0].slug);
                          setSpatialModel('motor');
                        }}
                        title="Physics: Electric Motor"
                        className={`p-2 rounded-xl cursor-pointer transition-colors ${
                          previewSlug === PREVIEW_SLUGS[0].slug
                            ? 'bg-white/15 text-[#F59E0B]'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        <Shapes className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewSlug(PREVIEW_SLUGS[1].slug);
                          setSpatialModel('bst');
                        }}
                        title="CS: Binary Search Tree"
                        className={`p-2 rounded-xl cursor-pointer transition-colors ${
                          previewSlug === PREVIEW_SLUGS[1].slug
                            ? 'bg-white/15 text-[#F59E0B]'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        <GitBranch className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewSlug(PREVIEW_SLUGS[2].slug);
                          setSpatialModel('calculus');
                        }}
                        title="Calculus: Derivatives & Surface"
                        className={`p-2 rounded-xl cursor-pointer transition-colors ${
                          previewSlug === PREVIEW_SLUGS[2].slug
                            ? 'bg-white/15 text-[#F59E0B]'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        <FunctionSquare className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex flex-col items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onNavigate('topics')}
                        title="Topic Directory"
                        className="p-2 rounded-xl text-zinc-400 hover:text-white cursor-pointer"
                      >
                        <Compass className="w-4 h-4" />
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

                  {/* Inner Viewport */}
                  <div className="flex-1 min-w-0 flex flex-col bg-white">
                    {/* Tablet Top Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-zinc-200 bg-[#FCFBF8]">
                      <div className="flex items-center gap-1 p-0.5 rounded-lg bg-zinc-100 border border-zinc-200">
                        {PREVIEW_SLUGS.map((item) => {
                          const active = previewSlug === item.slug;
                          return (
                            <button
                              key={item.slug}
                              type="button"
                              onClick={() => {
                                setPreviewSlug(item.slug);
                                setSpatialModel(item.spatial);
                              }}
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

                      <div className="flex items-center gap-2">
                        <div className="inline-flex items-center rounded-lg bg-[#EFE9DC] p-0.5 border border-[#E4DCCD]">
                          <button
                            type="button"
                            onClick={() => setHeroMode('2d')}
                            className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                              heroMode === '2d' ? 'bg-white text-[#1D1915] shadow-2xs' : 'text-[#5C5349]'
                            }`}
                          >
                            2D Board
                          </button>
                          <button
                            type="button"
                            onClick={() => setHeroMode('3d')}
                            className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                              heroMode === '3d' ? 'bg-white text-[#1D1915] shadow-2xs' : 'text-[#5C5349]'
                            }`}
                          >
                            3D Model
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => onLaunchCurated(previewSlug)}
                          className="text-xs font-semibold text-[var(--cobalt)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Open lesson →
                        </button>
                      </div>
                    </div>

                    {/* Canvas Area: Either Live 2D Whiteboard Engine OR Interactive Three.js 3D Model */}
                    {heroMode === '2d' ? (
                      <>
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

                        {/* Tactile Marker Tray */}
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
                      </>
                    ) : (
                      <div className="p-2 bg-[#FCFBF8]">
                        <SpatialShowcase3D
                          activeModel={spatialModel}
                          onModelChange={setSpatialModel}
                          heightClass="h-[340px] sm:h-[370px]"
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        <div className="marquee py-3" aria-hidden="true">
          <div className="marquee-track gap-10 pr-10 font-mono text-xs uppercase tracking-widest text-[var(--ink)]">
            {[0, 1].map((k) => (
              <React.Fragment key={k}>
                {['Physics', 'Calculus', 'Algorithms', 'Biology', 'Chemistry', 'Data Structures', 'Economics', 'Networks'].map((t) => (
                  <span key={t + k} className="inline-flex items-center gap-10 whitespace-nowrap">
                    {t}
                    <Sparkles className="w-3.5 h-3.5 text-[var(--cobalt)]" />
                  </span>
                ))}
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* BAND 2: WARM HONEY-SAND SECTION ("The Tutoring Experience, Reimagined." + Live 3D Three.js Stage) */}
        <section
          ref={reimaginedRef}
          className="w-full bg-[var(--surface-muted)] text-[var(--ink)] py-16 md:py-24 border-y-2 border-[var(--edge)]"
        >
          <div className="mx-auto max-w-[1200px] px-6 space-y-12">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45 }}
              className="text-center max-w-2xl mx-auto space-y-3"
            >
              <p className="text-xs font-semibold tracking-wide text-[#7C4716]">
                Interactive Pedagogy &amp; 3D Spatial Models
              </p>
              <h2
                className="font-display font-bold tracking-tight text-[#1D1915] leading-[1.08]"
                style={{ fontSize: 'clamp(2rem, 4vw, 3.25rem)', textWrap: 'balance' }}
              >
                The Tutoring Experience, <span className="hl">Reimagined.</span>
              </h2>
              <p className="text-base text-[#4A4137] leading-relaxed">
                Whiteboard Teacher plans conceptual beats, draws diagrams in sync with spoken narration, renders spatial 3D concepts, and builds active-recall flashcards.
              </p>
            </motion.div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left Interactive Icon Feature Cards */}
              <div className="lg:col-span-5 space-y-3">
                {FEATURE_PILLARS.map((pillar, idx) => {
                  const Icon = pillar.icon;
                  const active = activePillar === pillar.id;
                  return (
                    <motion.button
                      key={pillar.id}
                      type="button"
                      initial={{ opacity: 0, x: -12 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true, amount: 0.2 }}
                      transition={{ duration: 0.35, delay: idx * 0.05 }}
                      onClick={() => {
                        setActivePillar(pillar.id);
                        setSpatialModel(pillar.model);
                      }}
                      className={`relative w-full text-left rounded-2xl p-4 flex items-center gap-4 transition-all cursor-pointer border ${
                        active
                          ? 'bg-white border-[var(--cobalt)] shadow-md'
                          : 'bg-white/75 border-black/5 hover:bg-white/95'
                      }`}
                    >
                      <div
                        className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                          active ? 'bg-[var(--lime)] border-2 border-[var(--edge)] text-[#1D1915]' : 'bg-[var(--surface-muted)] text-[var(--cobalt)]'
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-display text-base font-bold text-[#1D1915]">{pillar.title}</h3>
                        <p className="text-xs text-[#5C5349] truncate">{pillar.subtitle}</p>
                      </div>
                    </motion.button>
                  );
                })}
              </div>

              {/* Right Spotlight: 3D Three.js Concept Explorer + Pedagogy & Flip Flashcard */}
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.45 }}
                className="lg:col-span-7 rounded-2xl border border-black/10 bg-white/95 p-5 md:p-7 shadow-sm space-y-6"
              >
                {/* Show single active WebGL canvas cleanly (either here when hero is in 2D mode, or prompt swap) */}
                {heroMode === '2d' ? (
                  <SpatialShowcase3D
                    activeModel={spatialModel}
                    onModelChange={setSpatialModel}
                    heightClass="h-[290px] sm:h-[320px]"
                  />
                ) : (
                  <div className="rounded-xl border border-[#E4DCCD] bg-[#FAF7F0] p-5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-display text-sm font-bold text-[#1D1915]">
                        3D Spatial Lab is active in the Studio Frame above
                      </p>
                      <p className="text-xs text-[#5C5349]">
                        Switch the hero back to 2D Board or bring the 3D Explorer down here.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setHeroMode('2d')}
                      className="rounded-full bg-[var(--lime)] border-2 border-[var(--edge)] px-3.5 py-1.5 text-xs font-semibold text-[#1D1915] cursor-pointer"
                    >
                      Dock 3D Explorer here
                    </button>
                  </div>
                )}

                <div className="space-y-2">
                  <p className="text-xs font-mono font-semibold text-[var(--cobalt)]">{selectedPillar.title}</p>
                  <h3 className="font-display text-xl font-bold text-[#1D1915]">{selectedPillar.detailTitle}</h3>
                  <p className="text-sm leading-relaxed text-[#4A4137]">{selectedPillar.detailBody}</p>
                  <p className="text-xs font-mono text-[#6B5F52] pt-0.5">{selectedPillar.metric}</p>
                </div>

                {/* Interactive Sample Flip Flashcard */}
                <div className="border-t border-zinc-200 pt-4 space-y-3">
                  <div className="flex items-center justify-between text-xs text-zinc-600">
                    <span className="font-semibold">Interactive Study Flashcard</span>
                    <button
                      type="button"
                      onClick={() => setSampleCardFlipped((f) => !f)}
                      className="inline-flex items-center gap-1 font-semibold text-[var(--cobalt)] cursor-pointer"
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
                      className={`relative h-36 w-full transition-transform duration-300 preserve-3d ${
                        sampleCardFlipped ? 'rotate-y-180' : ''
                      }`}
                    >
                      <div className="absolute inset-0 backface-hidden rounded-xl border border-zinc-200 bg-[#FAF7F0] p-4 flex flex-col justify-between">
                        <span className="text-[11px] font-mono text-zinc-500">Physics · Motor Commutator</span>
                        <p className="font-display text-base font-semibold text-[#1D1915]">
                          What problem does a split-ring commutator solve inside an electric motor?
                        </p>
                        <span className="text-xs font-semibold text-[var(--cobalt)]">Click to reveal answer →</span>
                      </div>
                      <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-xl border border-[var(--cobalt)] bg-[#FFFDF8] p-4 flex flex-col justify-between">
                        <span className="text-[11px] font-mono text-[var(--cobalt)]">Explanation</span>
                        <p className="text-xs sm:text-sm leading-relaxed text-[#1D1915]">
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
                    className="text-xs font-semibold text-[#1D1915] hover:text-[var(--cobalt)] cursor-pointer"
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
              </motion.div>
            </div>
          </div>
        </section>

        {/* BAND 3: CURATED DISCIPLINES & EDITORIAL PHOTOGRAPHY */}
        <section className="mx-auto max-w-[1280px] px-6 py-16 space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-semibold text-[var(--cobalt)]">Curated Curriculum</p>
              <h2
                className="font-display text-2xl md:text-3xl font-bold tracking-tight text-[var(--ink)]"
                style={{ textWrap: 'balance' }}
              >
                Start instantly with <span className="hl">12 visual lessons</span> across STEM &amp; CS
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
            {[
              {
                slug: 'how-does-a-motor-work',
                img: '/src/assets/images/subject_stem_physics_1795167830138.jpg',
                alt: 'Copper coil and magnet with hand-inked magnetic field lines',
                eyebrow: 'Physics · 4 lessons',
                title: 'Electromagnetism, Waves & Space',
                desc: 'Electric motors, Rayleigh scattering, sound compression waves, and black holes.',
              },
              {
                slug: 'how-does-binary-search-work',
                img: '/src/assets/images/subject_cs_algorithms_1795167828185.jpg',
                alt: 'Binary search array and recursive tree diagram on grid paper',
                eyebrow: 'Computer Science · DSA Tracer',
                title: 'Algorithms & Wireless Packets',
                desc: 'Step-by-step pointer tracing for Binary Search plus Wi-Fi radio modulation.',
              },
              {
                slug: 'what-is-a-derivative',
                img: '/src/assets/images/subject_math_calculus_1795167828729.jpg',
                alt: 'Hand-inked derivative tangent curve and brass ruler on warm cotton paper',
                eyebrow: 'Mathematics & Biology · 5 lessons',
                title: 'Calculus, Compounding & Life Sciences',
                desc: 'Animated secant-to-tangent limits, compound growth, DNA, vaccines, and photosynthesis.',
              },
            ].map((card, i) => (
              <motion.button
                key={card.slug}
                type="button"
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.4, delay: i * 0.08 }}
                whileHover={{ y: -3 }}
                onClick={() => onLaunchCurated(card.slug)}
                className="card-hard text-left rounded-2xl bg-[var(--surface)] overflow-hidden cursor-pointer flex flex-col"
              >
                <div className="aspect-[4/3] w-full bg-[var(--surface-muted)] overflow-hidden">
                  <img
                    src={card.img}
                    alt={card.alt}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-5 space-y-1.5">
                  <p className="text-xs text-[var(--ink-muted)]">{card.eyebrow}</p>
                  <h3 className="font-display text-lg font-bold text-[var(--ink)]">{card.title}</h3>
                  <p className="text-xs leading-relaxed text-[var(--ink-muted)]">{card.desc}</p>
                </div>
              </motion.button>
            ))}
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
    </MotionConfig>
  );
};
