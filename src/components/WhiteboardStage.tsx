import React, { useEffect, useRef, useState, useCallback } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { EASE_OUT } from '../lib/motionKit';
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
import { cueStarts } from '../lib/cues';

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

  // Server voices: one request per sentence, cached so the next scene can be fetched while this one plays.
  const ttsCacheRef = useRef(new Map<string, Promise<{ mime: string; audio: string; times?: number[] | null } | null>>());
  const loadTts = useCallback(
    (text: string) => {
      const key = `${ttsProvider}|${ttsVoice}|${lang}|${text}`;
      let p = ttsCacheRef.current.get(key);
      if (!p) {
        p = fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ provider: ttsProvider, voice: ttsVoice, text, lang }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);
        ttsCacheRef.current.set(key, p);
        if (ttsCacheRef.current.size > 12) ttsCacheRef.current.delete(ttsCacheRef.current.keys().next().value as string);
        void p.then((d) => {
          if (!d) ttsCacheRef.current.delete(key);
        });
      }
      return p;
    },
    [lang, ttsProvider, ttsVoice]
  );

  const speakScene = useCallback(
    async (text: string, tok: number, onWordPos: (charIndex: number) => void, onStart: () => void): Promise<void> => {
      if (!text.trim()) {
        onStart();
        return;
      }
      if (mutedRef.current) {
        onStart();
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

      if (ttsProvider === 'elevenlabs' || ttsProvider === 'fish') {
        try {
          const data = await loadTts(text);
          if (data) {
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
                } else if (audio.duration > 0 && isFinite(audio.duration)) {
                  // no word timings (Fish Audio): spread the text evenly over the audio's real length
                  onWordPos(Math.floor((audio.currentTime / audio.duration) * text.length));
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
              audio.play().then(onStart, () => {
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
            utter.onstart = onStart;
            utter.onend = done;
            utter.onerror = done;
            window.speechSynthesis.speak(utter);
            // safety net for voices that never fire onend; generous so slow voices are not cut off
            const fallbackMs = Math.max(3000, (text.split(/\s+/).length / (1.8 * speedRef.current)) * 1000 + 1500);
            setTimeout(done, fallbackMs);
          } catch {
            resolve();
          }
        });
      } else {
        onStart();
        await new Promise((r) => setTimeout(r, 2600));
      }
    },
    [lang, ttsProvider, ttsVoice, loadTts]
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

      // Playing mode: the voice is the clock. Each element starts when the narration reaches its cue
      // (or its even share of the narration) and its pen fills the time until the next element starts.
      const sayLen = scene.say.length;
      const starts = cueStarts(scene.say, drawList as Array<{ cue?: unknown }>);
      const clock = { t0: performance.now(), pos: 0, at: 0, done: false, started: false };
      // ~2.3 words/s until the voice reports real progress; then the measured pace takes over
      const fallbackCps = 13 * speedRef.current;
      const cps = () =>
        clock.pos > 20 && clock.at > clock.t0 ? (clock.pos / (clock.at - clock.t0)) * 1000 : fallbackCps;
      const spokenPos = () =>
        clock.done ? Infinity : clock.pos > 0 ? clock.pos : ((performance.now() - clock.t0) / 1000) * fallbackCps;

      const speechPromise = speakScene(scene.say, tok, (charIdx) => {
        if (!cancelled && tokenRef.current === tok) {
          setCaptionWordIndex(charIdx);
          if (charIdx > clock.pos) {
            clock.pos = charIdx;
            clock.at = performance.now();
          }
        }
      }, () => {
        // the voice is really playing now: the drawing clock starts here, not when the request was sent
        if (!clock.started) {
          clock.started = true;
          clock.t0 = performance.now();
        }
      }).finally(() => {
        clock.started = true;
        clock.done = true;
      });
      // fetch the next scene's voice while this one plays, so the transition has no silent gap
      const nextSay = scenes[activeSceneIndex + 1]?.say;
      if (nextSay?.trim() && !mutedRef.current && (ttsProvider === 'elevenlabs' || ttsProvider === 'fish')) void loadTts(nextSay);

      const drawPromise = (async () => {
        for (let i = 0; i < drawList.length; i++) {
          while (!cancelled && tokenRef.current === tok && (!playingRef.current || !clock.started || spokenPos() < starts[i])) {
            await new Promise((r) => setTimeout(r, 50));
          }
          if (cancelled || tokenRef.current !== tok) return;
          const pos = Math.min(spokenPos(), sayLen);
          const until = i + 1 < drawList.length ? starts[i + 1] : sayLen;
          // real milliseconds until the next element; tween() runs at S.speed, so convert to 1x time
          const realMs = clock.done ? 900 : (Math.max(0, until - pos) / cps()) * 1000;
          await engine.drawEl(drawList[i], tok, false, Math.max(700, realMs * speedRef.current));
        }
        engine.penHide();
        if (scene.clear && playingRef.current && !cancelled && tokenRef.current === tok) {
          await engine.autoFrame?.(tok);
        }
      })();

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
  }, [activeSceneIndex, scenes, playing, bindThisBoard, chainBefore, onPlayingChange, onSceneChange, speakScene, stopSpeech, loadTts, ttsProvider]);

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

  // Keyboard shortcuts (studio stage only; the compact landing preview ignores keys)
  const keyStateRef = useRef({ activeSceneIndex, playing, total: scenes.length });
  keyStateRef.current = { activeSceneIndex, playing, total: scenes.length };
  useEffect(() => {
    if (compact) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      const { activeSceneIndex: i, playing: on, total } = keyStateRef.current;
      if (!total) return;
      const k = e.key.toLowerCase();
      if (k === ' ' || k === 'k') onPlayingChange(!on);
      else if (k === 'arrowleft' || k === 'j') onSceneChange(Math.max(0, i - 1));
      else if (k === 'arrowright' || k === 'l') onSceneChange(Math.min(total - 1, i + 1));
      else if (k === 'f') toggleFullscreen();
      else if (k === 'm') setMuted((m) => !m);
      else if (k === 'c') setCaptionsOn((c) => !c);
      else if (k === 'r' || k === 'home') {
        onSceneChange(0);
        onPlayingChange(true);
      } else return;
      // stops Space from also scrolling the page or re-clicking a focused button
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [compact, onPlayingChange, onSceneChange]);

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
      className={`panel-hard rounded-2xl bg-[var(--surface)] text-[var(--ink)] overflow-hidden flex flex-col [&:fullscreen]:rounded-none [&:fullscreen]:justify-center ${
        !playing ? 'paused' : ''
      }`}
    >
      {/* Top Bar inside Stage */}
      <div className="flex items-center justify-between gap-4 px-4 py-2.5 border-b-2 border-[var(--edge)] bg-[var(--surface)]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-[var(--lime)] border-2 border-[var(--edge)] shrink-0" aria-hidden="true" />
          <span className="font-display text-sm font-bold tracking-tight truncate text-[var(--ink)]">
            {title || 'Whiteboard Stage'}
          </span>
          {scenes.length > 0 && (
            <span className="text-xs font-mono tabular-nums text-[var(--ink-muted)] shrink-0">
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
              className="inline-flex items-center gap-1 rounded-full bg-[var(--lime)] border-2 border-[var(--edge)] px-2.5 py-0.5 text-xs font-bold text-[#1D1915] cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Quick Check</span>
            </button>
          )}
          {focusedElement && (
            <span className="text-xs font-semibold text-[var(--cobalt)] truncate max-w-[220px]">
              Inspecting: {focusedElement.label}
            </span>
          )}
        </div>
      </div>

      {/* 16:9-ish 960x560 Crisp White Marker Canvas */}
      <div
        className="relative aspect-[960/560] w-full max-h-[calc(100vh-11rem)] mx-auto bg-white overflow-hidden select-none"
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
        <AnimatePresence>
          {(isLoadingOverlay || scenes.length === 0) && (
            <motion.div
              key="board-overlay"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
              className="absolute inset-0 bg-[#F7F5EF]/95 flex flex-col items-center justify-center p-6 text-center text-[#18181B]"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.p
                  key={statusMessage || 'idle'}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.22, ease: EASE_OUT }}
                  className="font-display text-xl font-semibold"
                >
                  {statusMessage || 'Ask a question above or pick a topic to start drawing'}
                </motion.p>
              </AnimatePresence>
              {isLoadingOverlay && (
                <div className="mt-4 flex items-center gap-2" aria-hidden="true">
                  {[0, 1, 2].map((i) => (
                    <motion.span
                      key={i}
                      className="block h-2.5 w-2.5 rounded-full bg-[#1D1915]"
                      animate={{ y: [0, -8, 0], opacity: [0.35, 1, 0.35] }}
                      transition={{ duration: 0.9, repeat: Infinity, ease: 'easeInOut', delay: i * 0.15 }}
                    />
                  ))}
                </div>
              )}
              <p className="mt-3 text-sm text-[#52525B] max-w-md">
                Every lesson plans 6–10 visual beats, validates bounding boxes automatically, and draws step by step.
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Mid-Session Interactive MCQ Checkpoint Panel (keeps canvas unoccluded above) */}
      {isCheckpointOpen && activeCheckpoint && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: EASE_OUT }}
          role="region"
          aria-label="Mid-lesson comprehension check"
          className="border-t-2 border-[var(--edge)] bg-[var(--surface-muted)] px-5 py-4 space-y-3 text-[var(--ink)]"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink)]">
                <HelpCircle className="w-4 h-4 shrink-0" />
                <span className="hl">Mid-Lesson Quick Check</span>
              </div>
              <p className="font-display text-sm sm:text-base font-semibold text-[var(--ink)]">
                {activeCheckpoint.question}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCheckpointHidden((prev) => ({ ...prev, [activeSceneIndex]: true }))}
              className="text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
            >
              Hide
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {activeCheckpoint.options.map((opt, idx) => {
              const isSelected = selectedOption === idx;
              const isCorrect = idx === activeCheckpoint.correctIndex;
              let cardCls = 'border-[var(--edge)] bg-[var(--surface)] hover:bg-[var(--lime)]/40 text-[var(--ink)]';
              if (isOptionChecked) {
                if (isCorrect) {
                  cardCls = 'border-[var(--edge)] bg-[var(--lime)] text-[#1D1915]';
                } else if (isSelected) {
                  cardCls = 'border-red-600 bg-red-100 text-red-900 dark:bg-red-950/60 dark:text-red-100';
                } else {
                  cardCls = 'border-[var(--rule)] bg-[var(--surface)] text-[var(--ink-muted)] opacity-70';
                }
              } else if (isSelected) {
                cardCls = 'border-[var(--edge)] bg-[var(--surface)] text-[var(--ink)] shadow-[3px_3px_0_var(--edge)]';
              }
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={isOptionChecked}
                  onClick={() =>
                    setCheckpointSelections((prev) => ({ ...prev, [activeSceneIndex]: idx }))
                  }
                  className={`text-left rounded-lg border-2 px-3 py-2 text-xs font-medium transition-colors flex items-center gap-2 cursor-pointer disabled:cursor-default ${cardCls}`}
                >
                  <span className="font-mono text-[11px] opacity-75 shrink-0">
                    {String.fromCharCode(65 + idx)}.
                  </span>
                  <span className="flex-1">{opt}</span>
                  {isOptionChecked && isCorrect && <CheckCircle2 className="w-4 h-4 text-[#1D1915] shrink-0" />}
                  {isOptionChecked && isSelected && !isCorrect && (
                    <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {isOptionChecked ? (
              <>
                <p className="text-xs leading-relaxed text-[var(--ink)] flex-1 min-w-[220px]">
                  <span
                    className={`font-semibold mr-1.5 ${
                      selectedOption === activeCheckpoint.correctIndex ? 'text-[var(--cobalt)]' : 'text-red-600'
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
                    className="btn-hard btn-lime inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold cursor-pointer shrink-0"
                  >
                    <span>Continue Lesson</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </>
            ) : (
              <>
                <span className="text-xs text-[var(--ink-muted)]">
                  Pick an answer to check your understanding before continuing.
                </span>
                <div className="flex items-center gap-2">
                  {activeSceneIndex + 1 < scenes.length && (
                    <button
                      type="button"
                      onClick={handleContinueAfterCheckpoint}
                      className="text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)] px-2.5 py-1.5 cursor-pointer"
                    >
                      Skip
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={typeof selectedOption !== 'number'}
                    onClick={handleCheckCheckpoint}
                    className="btn-hard rounded-full bg-[var(--ink)] text-[var(--paper)] disabled:opacity-40 disabled:pointer-events-none px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    Check Answer
                  </button>
                </div>
              </>
            )}
          </div>
        </motion.div>
      )}

      {/* Caption Bar */}
      {captionsOn && scenes.length > 0 && (
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          style={{ fontSize: `${Math.round(16 * captionScale)}px` }}
          className="min-h-[3.25rem] px-5 py-2.5 bg-[var(--surface-muted)] border-t-2 border-[var(--edge)] text-center font-medium leading-snug flex items-center justify-center"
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
                      active ? 'text-[var(--ink)]' : 'text-[var(--ink-muted)] opacity-50'
                    }`}
                  >
                    {word}{' '}
                  </span>
                );
              })
            ) : (
              <span className="text-[var(--ink-muted)]">Ready to play · press Space</span>
            )}
          </p>
        </div>
      )}

      {/* Timeline & Transport Controls */}
      {scenes.length > 0 && (
        <div className="px-4 py-3 bg-[var(--surface)] border-t-2 border-[var(--edge)] space-y-2.5">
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
                  className="group relative flex-1 h-5 flex items-center cursor-pointer"
                >
                  <span
                    className={`block w-full rounded-full border-2 border-[var(--edge)] transition-all ${
                      isCur
                        ? 'h-3.5 bg-[var(--lime)]'
                        : isPast
                          ? 'h-2.5 bg-[var(--ink)]'
                          : sc.checkpoint || sc.inserted
                            ? 'h-2.5 bg-[var(--cobalt)]/40 group-hover:bg-[var(--lime)]/60'
                            : 'h-2.5 bg-[var(--surface-muted)] group-hover:bg-[var(--lime)]/60'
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
                title="Previous scene (Left arrow)"
                className="p-2 rounded-full text-[var(--ink)] hover:bg-[var(--lime)] hover:text-[#1D1915] disabled:opacity-35 disabled:hover:bg-transparent cursor-pointer transition-colors"
              >
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onPlayingChange(!playing)}
                aria-label={playing ? 'Pause lesson' : 'Play lesson'}
                aria-keyshortcuts="Space K"
                title="Play / pause (Space)"
                className="btn-hard btn-lime inline-flex items-center gap-1.5 mx-1 px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
              >
                {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{playing ? 'Pause' : 'Play'}</span>
              </button>
              <button
                type="button"
                onClick={() => onSceneChange(Math.min(scenes.length - 1, activeSceneIndex + 1))}
                disabled={activeSceneIndex >= scenes.length - 1}
                aria-label="Next scene"
                title="Next scene (Right arrow)"
                className="p-2 rounded-full text-[var(--ink)] hover:bg-[var(--lime)] hover:text-[#1D1915] disabled:opacity-35 disabled:hover:bg-transparent cursor-pointer transition-colors"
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
                title="Replay from start (R)"
                className="p-2 rounded-full text-[var(--ink)] hover:bg-[var(--lime)] hover:text-[#1D1915] cursor-pointer transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <select
                aria-label="Playback speed"
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                className="px-2 py-1 bg-[var(--surface)] text-xs font-mono tabular-nums text-[var(--ink)] cursor-pointer"
              >
                <option value={0.8}>0.8x</option>
                <option value={1}>1.0x</option>
                <option value={1.25}>1.25x</option>
                <option value={1.5}>1.5x</option>
                <option value={2}>2.0x</option>
              </select>
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Unmute voice' : 'Mute voice'}
                title="Mute (M)"
                aria-pressed={muted}
                className="p-2 rounded-full text-[var(--ink)] hover:bg-[var(--lime)] hover:text-[#1D1915] cursor-pointer transition-colors"
              >
                {muted ? <VolumeX className="w-4 h-4 text-red-600" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setCaptionsOn((c) => !c)}
                aria-label="Toggle captions"
                title="Captions (C)"
                aria-pressed={captionsOn}
                className={`p-2 rounded-full cursor-pointer transition-colors ${
                  captionsOn ? 'bg-[var(--lime)] text-[#1D1915]' : 'text-[var(--ink-muted)] hover:bg-[var(--surface-muted)]'
                }`}
              >
                <Captions className="w-4 h-4" />
              </button>
              {!compact && (
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                  title="Fullscreen (F)"
                  className="p-2 rounded-full text-[var(--ink)] hover:bg-[var(--lime)] hover:text-[#1D1915] cursor-pointer transition-colors"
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
