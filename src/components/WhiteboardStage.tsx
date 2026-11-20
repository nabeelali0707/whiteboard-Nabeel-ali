import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  Captions,
  HelpCircle,
  CheckCircle2,
  XCircle,
  ArrowRight,
} from 'lucide-react';
import type { LessonPlan, SceneCheckpoint, WhiteboardScene } from '../types/whiteboard';

declare global {
  interface Window {
    WT_BIND_BOARD?: (refs: {
      board: SVGSVGElement | null;
      layer: SVGGElement | null;
      defs: SVGDefsElement | null;
      pen: SVGGElement | null;
      penBody: SVGPolygonElement | null;
    }) => void;
    WT_ENGINE?: {
      S: {
        scenes: WhiteboardScene[];
        title: string;
        lang: string;
        idx: number;
        playing: boolean;
        paused: boolean;
        muted: boolean;
        speed: number;
        token: number;
        reduce: boolean;
        drawScene: number;
        plan: LessonPlan | null;
      };
      clearNow: () => void;
      clearBoard: (tok: number) => Promise<void>;
      drawEl: (el: unknown, tok: number, instant?: boolean, maxMs?: number, frac?: number) => Promise<void>;
      fontsReady: () => Promise<void>;
      penHide: () => void;
      autoFrame?: (tok: number) => Promise<void>;
      spotlightIds?: (ids: string[]) => void;
    };
    Lint?: {
      scene: (sc: WhiteboardScene, known: Set<string>) => { draw: WhiteboardScene['draw']; issues: string[] };
    };
  }
}

interface WhiteboardStageProps {
  title: string;
  lang?: string;
  scenes: WhiteboardScene[];
  plan?: LessonPlan | null;
  activeSceneIndex: number;
  onSceneChange: (index: number) => void;
  playing: boolean;
  onPlayingChange: (playing: boolean) => void;
  reducedMotion?: boolean;
  captionScale?: number;
  ttsProvider?: string;
  ttsVoice?: string;
  statusMessage?: string | null;
  isLoadingOverlay?: boolean;
  compact?: boolean;
  focusedElement?: { id: string; label: string } | null;
  onElementPick?: (picked: { id: string; label: string }) => void;
}

const RTL_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

function splitCaptions(text: string): string[][] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const chunks: string[][] = [];
  let current: string[] = [];
  for (const w of words) {
    current.push(w);
    if (current.length >= 9 || (current.length >= 3 && /[.,!?;:—।]$/.test(w))) {
      chunks.push(current);
      current = [];
    }
  }
  if (current.length) chunks.push(current);
  return chunks.length ? chunks : [[]];
}

export const WhiteboardStage: React.FC<WhiteboardStageProps> = ({
  title,
  lang = 'en',
  scenes,
  plan,
  activeSceneIndex,
  onSceneChange,
  playing,
  onPlayingChange,
  reducedMotion = false,
  captionScale = 1,
  ttsProvider = 'browser',
  ttsVoice = '',
  statusMessage,
  isLoadingOverlay = false,
  compact = false,
  focusedElement,
  onElementPick,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<SVGSVGElement>(null);
  const layerRef = useRef<SVGGElement>(null);
  const defsRef = useRef<SVGDefsElement>(null);
  const penRef = useRef<SVGGElement>(null);
  const penBodyRef = useRef<SVGPolygonElement>(null);

  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [captionWordIndex, setCaptionWordIndex] = useState(-1);
  const [checkpointSelections, setCheckpointSelections] = useState<Record<number, number>>({});
  const [checkpointChecked, setCheckpointChecked] = useState<Record<number, boolean>>({});
  const [checkpointHidden, setCheckpointHidden] = useState<Record<number, boolean>>({});

  const tokenRef = useRef(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playingRef = useRef(playing);
  const mutedRef = useRef(muted);
  const speedRef = useRef(speed);

  playingRef.current = playing;
  mutedRef.current = muted;
  speedRef.current = speed;

  // Reset checkpoint answers when loading a different lesson
  const lessonSignature = `${title}::${scenes[0]?.say || ''}`;
  useEffect(() => {
    setCheckpointSelections({});
    setCheckpointChecked({});
    setCheckpointHidden({});
  }, [lessonSignature]);

  const stopSpeech = useCallback(() => {
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
  }, []);

  const bindThisBoard = useCallback(() => {
    window.WT_BIND_BOARD?.({
      board: boardRef.current,
      layer: layerRef.current,
      defs: defsRef.current,
      pen: penRef.current,
      penBody: penBodyRef.current,
    });
    if (window.WT_ENGINE) {
      window.WT_ENGINE.S.scenes = scenes;
      window.WT_ENGINE.S.title = title;
      window.WT_ENGINE.S.lang = lang;
      window.WT_ENGINE.S.speed = speedRef.current;
      window.WT_ENGINE.S.reduce =
        reducedMotion ||
        (typeof window !== 'undefined' &&
          window.matchMedia &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      window.WT_ENGINE.S.paused = !playingRef.current;
    }
  }, [lang, reducedMotion, scenes, title]);

  const chainBefore = useCallback(
    (idx: number): number[] => {
      const target = scenes[idx];
      if (!target || target.clear) return [];
      const chain: number[] = [];
      for (let j = idx - 1; j >= 0; j--) {
        if (Boolean(scenes[j].inserted) !== Boolean(target.inserted)) continue;
        chain.unshift(j);
        if (scenes[j].clear) break;
      }
      return chain;
    },
    [scenes]
  );

  const speakScene = useCallback(
    async (text: string, tok: number, onWordPos: (charIndex: number) => void): Promise<void> => {
      if (!text.trim()) return;
      if (mutedRef.current) {
        const words = text.split(/\s+/);
        const estMs = Math.max(1800, (words.length / (2.7 * speedRef.current)) * 1000);
        const step = estMs / Math.max(1, words.length);
        let pos = 0;
        for (let i = 0; i < words.length; i++) {
          if (tokenRef.current !== tok) return;
          while (!playingRef.current && tokenRef.current === tok) {
            await new Promise((r) => setTimeout(r, 120));
          }
          onWordPos(pos);
          pos += words[i].length + 1;
          await new Promise((r) => setTimeout(r, step));
        }
        return;
      }

      if (ttsProvider === 'elevenlabs') {
        try {
          const r = await fetch('/api/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ provider: 'elevenlabs', voice: ttsVoice, text }),
          });
          if (r.ok) {
            const data = (await r.json()) as { mime: string; audio: string; times?: number[] };
            if (tokenRef.current !== tok) return;
            await new Promise<void>((resolve) => {
              const audio = new Audio(`data:${data.mime};base64,${data.audio}`);
              audio.playbackRate = speedRef.current;
              audioRef.current = audio;
              const timer = setInterval(() => {
                if (tokenRef.current !== tok) {
                  clearInterval(timer);
                  resolve();
                  return;
                }
                if (data.times && data.times.length) {
                  const t = audio.currentTime;
                  let idx = 0;
                  for (let k = 0; k < data.times.length; k++) {
                    if (data.times[k] <= t) idx = k;
                    else break;
                  }
                  onWordPos(idx);
                }
              }, 80);
              audio.onended = () => {
                clearInterval(timer);
                resolve();
              };
              audio.onerror = () => {
                clearInterval(timer);
                resolve();
              };
              audio.play().catch(() => {
                clearInterval(timer);
                resolve();
              });
            });
            return;
          }
        } catch {
          // fallback to browser speech
        }
      }

      if ('speechSynthesis' in window) {
        await new Promise<void>((resolve) => {
          try {
            window.speechSynthesis.cancel();
            const utter = new SpeechSynthesisUtterance(text);
            utter.lang = lang || 'en';
            utter.rate = speedRef.current;
            const voices = window.speechSynthesis.getVoices();
            if (ttsVoice && voices.length) {
              const found = voices.find((v) => v.name === ttsVoice);
              if (found) utter.voice = found;
            }
            let finished = false;
            const done = () => {
              if (!finished) {
                finished = true;
                resolve();
              }
            };
            utter.onboundary = (ev) => {
              if (tokenRef.current === tok && typeof ev.charIndex === 'number') {
                onWordPos(ev.charIndex);
              }
            };
            utter.onend = done;
            utter.onerror = done;
            window.speechSynthesis.speak(utter);
            const fallbackMs = Math.max(2400, (text.split(/\s+/).length / (2.4 * speedRef.current)) * 1000 + 800);
            setTimeout(done, fallbackMs);
          } catch {
            resolve();
          }
        });
      } else {
        await new Promise((r) => setTimeout(r, 2600));
      }
    },
    [lang, ttsProvider, ttsVoice]
  );

  // Render active scene when activeSceneIndex or scenes change
  useEffect(() => {
    const engine = window.WT_ENGINE;
    if (!engine || !scenes.length || activeSceneIndex < 0 || activeSceneIndex >= scenes.length) {
      if (engine) {
        bindThisBoard();
        engine.clearNow();
      }
      return;
    }

    const tok = ++tokenRef.current;
    engine.S.token = tok;
    stopSpeech();
    bindThisBoard();
    setCaptionWordIndex(-1);

    let cancelled = false;

    (async () => {
      await engine.fontsReady();
      if (cancelled || tokenRef.current !== tok) return;

      const scene = scenes[activeSceneIndex];
      const prior = chainBefore(activeSceneIndex);

      if (scene.clear || prior.length > 0 || activeSceneIndex === 0) {
        engine.clearNow();
      }

      for (const j of prior) {
        if (cancelled || tokenRef.current !== tok) return;
        engine.S.drawScene = j;
        for (const el of scenes[j].draw || []) {
          await engine.drawEl(el, tok, true);
        }
      }

      if (cancelled || tokenRef.current !== tok) return;
      engine.S.drawScene = activeSceneIndex;
      engine.S.idx = activeSceneIndex;

      const drawList = scene.draw || [];
      const instantDraw = !playingRef.current || engine.S.reduce;

      if (instantDraw) {
        for (const el of drawList) {
          if (cancelled || tokenRef.current !== tok) return;
          await engine.drawEl(el, tok, true);
        }
        engine.penHide();
        setCaptionWordIndex(scene.say.length);
        return;
      }

      // Playing mode: run drawing animation and voice narration in parallel
      const estSpeechMs = Math.max(1800, (scene.say.split(/\s+/).length / (2.6 * speedRef.current)) * 1000);
      const perElBudget = drawList.length ? Math.max(700, Math.min(2600, estSpeechMs / drawList.length)) : 0;

      const drawPromise = (async () => {
        for (const el of drawList) {
          if (cancelled || tokenRef.current !== tok) return;
          while (!playingRef.current && tokenRef.current === tok) {
            await new Promise((r) => setTimeout(r, 100));
          }
          await engine.drawEl(el, tok, false, perElBudget);
        }
        engine.penHide();
        if (scene.clear && playingRef.current && !cancelled && tokenRef.current === tok) {
          await engine.autoFrame?.(tok);
        }
      })();

      const speechPromise = speakScene(scene.say, tok, (charIdx) => {
        if (!cancelled && tokenRef.current === tok) {
          setCaptionWordIndex(charIdx);
        }
      });

      await Promise.all([drawPromise, speechPromise]);

      if (cancelled || tokenRef.current !== tok) return;
      if (scene.pause && scene.pause > 0 && playingRef.current) {
        const pauseSec = scene.pause;
        await new Promise((r) => setTimeout(r, (pauseSec * 1000) / speedRef.current));
      }

      if (cancelled || tokenRef.current !== tok) return;
      if (playingRef.current && !scene.stopAfter) {
        if (activeSceneIndex + 1 < scenes.length) {
          onSceneChange(activeSceneIndex + 1);
        } else {
          onPlayingChange(false);
        }
      } else if (scene.stopAfter) {
        onPlayingChange(false);
      }
    })();

    return () => {
      cancelled = true;
      tokenRef.current++;
      if (window.WT_ENGINE) window.WT_ENGINE.S.token = tokenRef.current;
      stopSpeech();
    };
  }, [activeSceneIndex, scenes, playing, bindThisBoard, chainBefore, onPlayingChange, onSceneChange, speakScene, stopSpeech]);

  // Sync engine pause/speed flags without tearing down active scene
  useEffect(() => {
    if (window.WT_ENGINE) {
      window.WT_ENGINE.S.paused = !playing;
      window.WT_ENGINE.S.speed = speed;
    }
    if (!playing) {
      stopSpeech();
    }
  }, [playing, speed, stopSpeech]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      containerRef.current.requestFullscreen?.().catch(() => {});
    }
  };

  // Click-to-ask handler on SVG elements with data-id
  const handleBoardClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!onElementPick) return;
    const target = (e.target as HTMLElement)?.closest?.('[data-id]') as HTMLElement | null;
    if (!target) return;
    const id = target.getAttribute('data-id') || '';
    const label = target.getAttribute('data-label') || id;
    if (id) {
      onPlayingChange(false);
      onElementPick({ id, label });
    }
  };

  const currentScene = scenes[activeSceneIndex];
  const activeCheckpoint: SceneCheckpoint | undefined = currentScene?.checkpoint;
  const isCheckpointOpen = Boolean(activeCheckpoint && !playing && !checkpointHidden[activeSceneIndex]);
  const selectedOption = checkpointSelections[activeSceneIndex];
  const isOptionChecked = Boolean(checkpointChecked[activeSceneIndex]);

  const handleCheckCheckpoint = () => {
    if (!activeCheckpoint || typeof selectedOption !== 'number') return;
    setCheckpointChecked((prev) => ({ ...prev, [activeSceneIndex]: true }));
    if (activeCheckpoint.highlightIds?.length) {
      window.WT_ENGINE?.spotlightIds?.(activeCheckpoint.highlightIds);
    }
  };

  const handleContinueAfterCheckpoint = () => {
    setCheckpointHidden((prev) => ({ ...prev, [activeSceneIndex]: true }));
    if (activeSceneIndex + 1 < scenes.length) {
      onSceneChange(activeSceneIndex + 1);
      onPlayingChange(true);
    }
  };

  const captionText = currentScene?.say || '';
  const isRtl = RTL_RE.test(captionText);
  const chunks = splitCaptions(captionText);

  // Determine active chunk based on captionWordIndex
  let runningChars = 0;
  let activeChunkIdx = 0;
  for (let c = 0; c < chunks.length; c++) {
    const chunkLen = chunks[c].join(' ').length + 1;
    if (captionWordIndex >= runningChars) {
      activeChunkIdx = c;
    }
    runningChars += chunkLen;
  }
  const activeWords = chunks[activeChunkIdx] || [];
  let chunkStartOffset = 0;
  for (let c = 0; c < activeChunkIdx; c++) {
    chunkStartOffset += chunks[c].join(' ').length + 1;
  }

  return (
    <div
      ref={containerRef}
      id="player"
      className={`rounded-xl border border-[var(--rule)] bg-[#18181B] text-[#F4F2EC] overflow-hidden shadow-sm ${
        !playing ? 'paused' : ''
      }`}
    >
      {/* Top Bar inside Stage */}
      <div className="flex items-center justify-between gap-4 px-4 py-2.5 border-b border-white/10 bg-[#141417]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-sm font-medium tracking-tight truncate text-[#F4F2EC]">
            {title || 'Whiteboard Stage'}
          </span>
          {scenes.length > 0 && (
            <span className="text-xs font-mono tabular-nums text-zinc-400 shrink-0">
              · Scene {Math.max(1, activeSceneIndex + 1)} / {scenes.length}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {activeCheckpoint && checkpointHidden[activeSceneIndex] && (
            <button
              type="button"
              onClick={() => {
                onPlayingChange(false);
                setCheckpointHidden((prev) => ({ ...prev, [activeSceneIndex]: false }));
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 hover:text-amber-200 cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Quick Check</span>
            </button>
          )}
          {focusedElement && (
            <span className="text-xs text-blue-300 truncate max-w-[220px]">
              Inspecting: {focusedElement.label}
            </span>
          )}
        </div>
      </div>

      {/* 16:9-ish 960x560 Crisp White Marker Canvas with subtle drafting grid */}
      <div
        className="relative aspect-[960/560] w-full bg-white overflow-hidden select-none"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(29,25,21,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(29,25,21,0.04) 1px, transparent 1px)',
          backgroundSize: '40px 40px',
        }}
      >
        <svg
          ref={boardRef}
          id={compact ? undefined : 'board'}
          viewBox="0 0 960 560"
          role="img"
          aria-label="Interactive Whiteboard Canvas"
          onClick={handleBoardClick}
          onDoubleClick={toggleFullscreen}
          className="block w-full h-full"
        >
          <defs ref={defsRef} id={compact ? undefined : 'defs'} />
          <g ref={layerRef} id={compact ? undefined : 'layer'} />
          <g ref={penRef} id={compact ? undefined : 'pen'} visibility="hidden" pointerEvents="none">
            <path
              d="M60 30 L104 78 L150 44 L96 -6 Z"
              fill="#1D4ED8"
              stroke="#1E3A8A"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <polygon
              ref={penBodyRef}
              id={compact ? undefined : 'penBody'}
              points="0,0 8,-2 52,-46 44,-54 2,-8"
              fill="#2457d6"
              stroke="#1d2733"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <polygon points="44,-54 52,-46 60,-54 52,-62" fill="#1d2733" />
            <path
              d="M30 -24 C40 -42 70 -44 86 -26 C100 -10 98 16 80 30 C64 42 40 36 30 20 C22 8 22 -10 30 -24 Z"
              fill="#f2c9a5"
              stroke="#b97e57"
              strokeWidth="2"
            />
            <path
              d="M14 -8 C18 -20 30 -26 40 -22 C46 -20 46 -12 40 -10 C32 -8 26 -2 22 4 C18 6 12 2 14 -8 Z"
              fill="#f2c9a5"
              stroke="#b97e57"
              strokeWidth="2"
            />
            <path
              d="M38 -34 C30 -44 20 -42 18 -34 C17 -28 24 -24 32 -26"
              fill="#f2c9a5"
              stroke="#b97e57"
              strokeWidth="2"
            />
          </g>
        </svg>

        {/* Empty / Loading Overlay */}
        {(isLoadingOverlay || scenes.length === 0) && (
          <div className="absolute inset-0 bg-[#F7F5EF]/95 flex flex-col items-center justify-center p-6 text-center text-[#18181B]">
            <p className="font-display text-xl font-semibold">
              {statusMessage || 'Ask a question above or pick a topic to start drawing'}
            </p>
            <p className="mt-2 text-sm text-[#52525B] max-w-md">
              Every lesson plans 6–10 visual beats, validates bounding boxes automatically, and draws step by step.
            </p>
          </div>
        )}
      </div>

      {/* Mid-Session Interactive MCQ Checkpoint Panel (keeps canvas unoccluded above) */}
      {isCheckpointOpen && activeCheckpoint && (
        <div
          role="region"
          aria-label="Mid-lesson comprehension check"
          className="border-t border-white/15 bg-[#1F2026] px-5 py-4 space-y-3 text-[#F4F2EC]"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                <HelpCircle className="w-4 h-4 shrink-0" />
                <span>Mid-Lesson Quick Check</span>
              </div>
              <p className="font-display text-sm sm:text-base font-semibold text-white">
                {activeCheckpoint.question}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCheckpointHidden((prev) => ({ ...prev, [activeSceneIndex]: true }))}
              className="text-xs text-zinc-400 hover:text-white cursor-pointer shrink-0"
            >
              Hide
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {activeCheckpoint.options.map((opt, idx) => {
              const isSelected = selectedOption === idx;
              const isCorrect = idx === activeCheckpoint.correctIndex;
              let cardCls = 'border-white/15 bg-white/5 hover:border-blue-400/70 text-zinc-100';
              if (isOptionChecked) {
                if (isCorrect) {
                  cardCls = 'border-emerald-500 bg-emerald-950/60 text-emerald-100';
                } else if (isSelected) {
                  cardCls = 'border-red-400 bg-red-950/60 text-red-100';
                } else {
                  cardCls = 'border-white/10 bg-white/5 text-zinc-400';
                }
              } else if (isSelected) {
                cardCls = 'border-blue-400 bg-blue-950/50 text-white';
              }
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={isOptionChecked}
                  onClick={() =>
                    setCheckpointSelections((prev) => ({ ...prev, [activeSceneIndex]: idx }))
                  }
                  className={`text-left rounded-lg border px-3 py-2 text-xs font-medium transition-colors flex items-center gap-2 cursor-pointer disabled:cursor-default ${cardCls}`}
                >
                  <span className="font-mono text-[11px] opacity-75 shrink-0">
                    {String.fromCharCode(65 + idx)}.
                  </span>
                  <span className="flex-1">{opt}</span>
                  {isOptionChecked && isCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                  {isOptionChecked && isSelected && !isCorrect && (
                    <XCircle className="w-4 h-4 text-red-400 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {isOptionChecked ? (
              <>
                <p className="text-xs leading-relaxed text-zinc-200 flex-1 min-w-[220px]">
                  <span
                    className={`font-semibold mr-1.5 ${
                      selectedOption === activeCheckpoint.correctIndex ? 'text-emerald-400' : 'text-amber-300'
                    }`}
                  >
                    {selectedOption === activeCheckpoint.correctIndex ? 'Correct.' : 'Not quite.'}
                  </span>
                  {activeCheckpoint.explanation}
                </p>
                {activeSceneIndex + 1 < scenes.length && (
                  <button
                    type="button"
                    onClick={handleContinueAfterCheckpoint}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#D97724] hover:bg-[#B85F18] px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer shrink-0"
                  >
                    <span>Continue Lesson</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </>
            ) : (
              <>
                <span className="text-xs text-zinc-400">
                  Pick an answer to check your understanding before continuing.
                </span>
                <div className="flex items-center gap-2">
                  {activeSceneIndex + 1 < scenes.length && (
                    <button
                      type="button"
                      onClick={handleContinueAfterCheckpoint}
                      className="text-xs text-zinc-400 hover:text-white px-2.5 py-1.5 cursor-pointer"
                    >
                      Skip
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={typeof selectedOption !== 'number'}
                    onClick={handleCheckCheckpoint}
                    className="rounded-lg bg-[#1D4ED8] hover:bg-blue-700 disabled:opacity-40 px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    Check Answer
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Caption Bar */}
      {captionsOn && scenes.length > 0 && (
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          style={{ fontSize: `${Math.round(16 * captionScale)}px` }}
          className="min-h-[3.25rem] px-5 py-2.5 bg-[#141417] border-t border-white/10 text-center leading-snug flex items-center justify-center"
        >
          <p className="max-w-3xl">
            {activeWords.length > 0 ? (
              activeWords.map((word, idx) => {
                const pos = chunkStartOffset + activeWords.slice(0, idx).join(' ').length;
                const active = !playing || captionWordIndex >= pos;
                return (
                  <span
                    key={`${activeChunkIdx}-${idx}`}
                    className={`transition-colors duration-150 ${
                      active ? 'text-[#F4F2EC]' : 'text-zinc-500'
                    }`}
                  >
                    {word}{' '}
                  </span>
                );
              })
            ) : (
              <span className="text-zinc-400">Ready to play</span>
            )}
          </p>
        </div>
      )}

      {/* Timeline & Transport Controls */}
      {scenes.length > 0 && (
        <div className="px-4 py-2.5 bg-[#18181B] border-t border-white/10 space-y-2">
          {/* Scene Beat Segments */}
          <div className="flex items-center gap-1" role="tablist" aria-label="Lesson scenes">
            {scenes.map((sc, i) => {
              const beatTip = plan?.beats?.[sc.beat ? sc.beat - 1 : i] || sc.say.slice(0, 60);
              const isPast = i < activeSceneIndex;
              const isCur = i === activeSceneIndex;
              return (
                <button
                  key={i}
                  type="button"
                  title={`Scene ${i + 1}: ${beatTip}`}
                  aria-label={`Jump to scene ${i + 1}`}
                  onClick={() => onSceneChange(i)}
                  className="group relative flex-1 h-4 flex items-center cursor-pointer"
                >
                  <span
                    className={`block w-full h-1.5 rounded-full transition-all ${
                      isCur
                        ? 'bg-[#60A5FA] h-2'
                        : isPast
                          ? 'bg-[#DC2626]'
                          : sc.checkpoint
                            ? 'bg-amber-400/80'
                            : sc.inserted
                              ? 'bg-amber-300/60'
                              : 'bg-white/25 group-hover:bg-white/50'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* Transport Row */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onSceneChange(Math.max(0, activeSceneIndex - 1))}
                disabled={activeSceneIndex <= 0}
                aria-label="Previous scene"
                className="p-2 rounded-lg text-zinc-200 hover:bg-white/10 disabled:opacity-35 cursor-pointer"
              >
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onPlayingChange(!playing)}
                aria-label={playing ? 'Pause lesson' : 'Play lesson'}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D97724] hover:bg-[#B85F18] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{playing ? 'Pause' : 'Play'}</span>
              </button>
              <button
                type="button"
                onClick={() => onSceneChange(Math.min(scenes.length - 1, activeSceneIndex + 1))}
                disabled={activeSceneIndex >= scenes.length - 1}
                aria-label="Next scene"
                className="p-2 rounded-lg text-zinc-200 hover:bg-white/10 disabled:opacity-35 cursor-pointer"
              >
                <SkipForward className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  onSceneChange(0);
                  onPlayingChange(true);
                }}
                aria-label="Restart lesson"
                title="Replay from start"
                className="p-2 rounded-lg text-zinc-300 hover:bg-white/10 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <select
                aria-label="Playback speed"
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                className="px-2 py-1 rounded bg-white/10 text-xs font-mono tabular-nums text-zinc-100 border border-white/10 cursor-pointer"
              >
                <option value={0.8} className="text-zinc-900">0.8x</option>
                <option value={1} className="text-zinc-900">1.0x</option>
                <option value={1.25} className="text-zinc-900">1.25x</option>
                <option value={1.5} className="text-zinc-900">1.5x</option>
                <option value={2} className="text-zinc-900">2.0x</option>
              </select>
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Unmute voice' : 'Mute voice'}
                aria-pressed={muted}
                className="p-2 rounded-lg text-zinc-200 hover:bg-white/10 cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setCaptionsOn((c) => !c)}
                aria-label="Toggle captions"
                aria-pressed={captionsOn}
                className={`p-2 rounded-lg hover:bg-white/10 cursor-pointer ${
                  captionsOn ? 'text-blue-400' : 'text-zinc-400'
                }`}
              >
                <Captions className="w-4 h-4" />
              </button>
              {!compact && (
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                  className="p-2 rounded-lg text-zinc-200 hover:bg-white/10 cursor-pointer"
                >
                  {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
