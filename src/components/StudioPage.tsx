import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { EASE_OUT, SPRING_SNAPPY } from '../lib/motionKit';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Cpu,
  Download,
  FileText,
  Mic,
  Paperclip,
  Printer,
  RotateCw,
  Send,
  Settings as SettingsIcon,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  DepthTier,
  FlashcardItem,
  GradeLevel,
  LessonLang,
  LessonPlan,
  MultimodalAttachment,
  RoutingMetadata,
  SavedLesson,
  SceneVariationMode,
  ServerConfigResponse,
  StudyCompanionPack,
  SubjectScope,
  WhiteboardScene,
} from '../types/whiteboard';
import {
  buildFollowUpPrompt,
  makeJsonLineExtractor,
  normalizeScene,
} from '../lib/prompts';
import { CURATED_TOPICS } from '../lib/curatedCatalog';
import { WhiteboardStage } from './WhiteboardStage';
import { StudyGuidePrintModal } from './StudyGuidePrintModal';
import type { AppRoute } from './TopBar';

type CompanionTab = 'notes' | 'formulas' | 'flashcards' | 'quiz';

interface StudioPageProps {
  activeLesson: SavedLesson | null;
  pendingPrompt: { question: string; gradeLevel: GradeLevel } | null;
  onClearPendingPrompt: () => void;
  settings: AppSettings;
  serverConfig: ServerConfigResponse | null;
  onUpdateSettings: (next: AppSettings) => void;
  onSaveLesson: (lesson: SavedLesson) => Promise<void>;
  onUpdateActiveLesson: (lesson: SavedLesson) => void;
  onNavigate: (route: AppRoute) => void;
}

export const StudioPage: React.FC<StudioPageProps> = ({
  activeLesson,
  pendingPrompt,
  onClearPendingPrompt,
  settings,
  serverConfig,
  onUpdateSettings,
  onSaveLesson,
  onUpdateActiveLesson,
  onNavigate,
}) => {
  const [question, setQuestion] = useState(activeLesson?.topic || '');
  const [gradeLevel, setGradeLevel] = useState<GradeLevel>(
    activeLesson?.gradeLevel || settings.defaultGradeLevel
  );
  const [tier, setTier] = useState<DepthTier>('default');
  const [subjectScope, setSubjectScope] = useState<SubjectScope>('auto');
  const [lang, setLang] = useState<LessonLang>(
    (activeLesson?.lang as LessonLang) || settings.defaultLang
  );

  const [activeSceneIndex, setActiveSceneIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [companionTab, setCompanionTab] = useState<CompanionTab>('notes');
  const [followUpText, setFollowUpText] = useState('');
  const [followUpBusy, setFollowUpBusy] = useState(false);
  const [focusedElement, setFocusedElement] = useState<{ id: string; label: string } | null>(null);
  const [micActive, setMicActive] = useState(false);
  const [showPrintGuide, setShowPrintGuide] = useState(false);
  const [studyPackLoading, setStudyPackLoading] = useState(false);
  const [studyPackSkipReason, setStudyPackSkipReason] = useState<string | null>(null);
  const [attachment, setAttachment] = useState<MultimodalAttachment | null>(null);
  const [regenMode, setRegenMode] = useState<SceneVariationMode | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Flashcard state
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);

  // Practice Quiz state
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  // Socratic open-ended state
  const [socraticIdx, setSocraticIdx] = useState(0);
  const [socraticMisses, setSocraticMisses] = useState(0);
  const [socraticInput, setSocraticInput] = useState('');
  const [socraticFeedback, setSocraticFeedback] = useState<string | null>(null);

  const genAbortRef = useRef<AbortController | null>(null);
  const activeLessonRef = useRef<SavedLesson | null>(activeLesson);
  activeLessonRef.current = activeLesson;

  // Reset local interactive states when switching to a different lesson id
  useEffect(() => {
    setActiveSceneIndex(0);
    setCardIndex(0);
    setCardFlipped(false);
    setQuizAnswers({});
    setQuizSubmitted(false);
    setSocraticIdx(0);
    setSocraticMisses(0);
    setSocraticInput('');
    setSocraticFeedback(null);
    setFocusedElement(null);
    setStudyPackSkipReason(null);
    if (activeLesson?.topic) setQuestion(activeLesson.topic);
  }, [activeLesson?.id]);

  const callLlmStream = useCallback(
    async (prompt: string, modelTier: DepthTier, signal: AbortSignal, onText: (full: string) => void) => {
      const customEndpoint =
        settings.providerId === 'custom'
          ? settings.customProviders.find((c) => c.modelId === settings.modelId) || settings.customProviders[0]
          : undefined;

      const response = await fetch('/api/llm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: settings.providerId,
          model: settings.modelId,
          tier: modelTier,
          prompt,
          customEndpoint,
        }),
        signal,
      });

      if (!response.ok || !response.body) {
        const err = await response.json().catch(() => ({ message: `Server returned HTTP ${response.status}` }));
        throw new Error(err.message || 'Model request failed.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let full = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        full += decoder.decode(value, { stream: true });
        onText(full);
      }
      return full;
    },
    [settings.customProviders, settings.modelId, settings.providerId]
  );

  const fetchStudyPack = useCallback(
    async (
      lesson: SavedLesson,
      sections?: { notes?: boolean; formulas?: boolean; flashcards?: boolean; quiz?: boolean }
    ) => {
      if (!lesson.scenes.length) return;
      // One call builds every section, and a finished pack is reused: opening another tab costs nothing.
      const have = lesson.studyPack;
      if (have && have.takeaways?.length && have.flashcards?.length && have.practiceQuiz?.length) return;
      sections = { notes: true, formulas: true, flashcards: true, quiz: true };
      setStudyPackLoading(true);
      try {
        const r = await fetch('/api/study-pack', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: lesson.title,
            topic: lesson.topic,
            scenes: lesson.scenes,
            plan: lesson.plan,
            gradeLevel: lesson.gradeLevel || 'high_school',
            model: settings.providerId === 'gemini' ? settings.modelId : 'gemini-4-hydrogen',
            sections,
          }),
        });
        if (!r.ok) return;
        const pack = (await r.json()) as StudyCompanionPack;
        const prev = lesson.studyPack;
        const merged: StudyCompanionPack = {
          takeaways: pack.takeaways?.length ? pack.takeaways : prev?.takeaways || [],
          formulas: pack.formulas?.length ? pack.formulas : prev?.formulas || [],
          flashcards: pack.flashcards?.length ? pack.flashcards : prev?.flashcards || [],
          practiceQuiz: pack.practiceQuiz?.length ? pack.practiceQuiz : prev?.practiceQuiz || [],
        };
        setStudyPackSkipReason(null);
        const updated: SavedLesson = { ...lesson, studyPack: merged, updatedAt: Date.now() };
        onUpdateActiveLesson(updated);
        await onSaveLesson(updated);
      } catch {
        // keep silent if optional enrichment fails
      } finally {
        setStudyPackLoading(false);
      }
    },
    [onSaveLesson, onUpdateActiveLesson, settings.modelId, settings.providerId]
  );

  const handleAttachFile = (file: File | undefined | null) => {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setErrorBanner('Attachments must be 4 MB or smaller (PNG, JPEG, WEBP, PDF, or text notes).');
      return;
    }
    const mime =
      file.type ||
      (/\.(md|txt|csv)$/i.test(file.name) ? 'text/plain' : /\.pdf$/i.test(file.name) ? 'application/pdf' : '');
    if (!/^(image\/(png|jpeg|webp|gif)|application\/pdf|text\/(plain|markdown|csv))$/i.test(mime)) {
      setErrorBanner('Unsupported file type. Upload a PNG, JPEG, WEBP, PDF, or text/markdown note.');
      return;
    }
    setErrorBanner(null);
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      const base64Data = comma >= 0 ? result.slice(comma + 1) : '';
      if (!base64Data) return;
      setAttachment({
        name: file.name.slice(0, 80),
        mimeType: mime,
        base64Data,
        sizeBytes: file.size,
      });
    };
    reader.readAsDataURL(file);
  };

  const generateLesson = useCallback(
    async (rawQ: string, targetGrade: GradeLevel) => {
      const q = rawQ.trim();
      if (!q) return;

      if (genAbortRef.current) genAbortRef.current.abort();
      const ctl = new AbortController();
      genAbortRef.current = ctl;

      setPlaying(false);
      setGenerating(true);
      setErrorBanner(null);
      setStudyPackSkipReason(null);
      setStatusMessage('Selecting subject modules & figure library...');
      setFocusedElement(null);

      const customEndpoint =
        settings.providerId === 'custom'
          ? settings.customProviders.find((c) => c.modelId === settings.modelId) || settings.customProviders[0]
          : undefined;

      const newId = `lesson_${Date.now().toString(36)}`;
      let currentLesson: SavedLesson = {
        id: newId,
        title: q.slice(0, 72),
        topic: q,
        subject: attachment ? 'Attachment Lesson' : subjectScope !== 'auto' ? subjectScope : 'Custom Lesson',
        gradeLevel: targetGrade,
        lang,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        curated: false,
        plan: null,
        routing: null,
        scenes: [],
        studyPack: null,
      };
      onUpdateActiveLesson(currentLesson);

      try {
        const res = await fetch('/api/generate-lesson', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topic: q,
            gradeLevel: targetGrade,
            lang,
            tier,
            provider: settings.providerId,
            model: settings.modelId,
            subjectScope,
            decisionEngine: settings.decisionEngine || 'auto',
            customEndpoint,
            attachment: attachment
              ? { name: attachment.name, mimeType: attachment.mimeType, base64Data: attachment.base64Data }
              : null,
          }),
          signal: ctl.signal,
        });

        if (!res.ok || !res.body) {
          const err = await res.json().catch(() => ({ message: `Server returned HTTP ${res.status}` }));
          throw new Error(err.message || 'Lesson generation failed.');
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let ndjsonBuf = '';
        let collectedScenes: WhiteboardScene[] = [];
        let gotStudyPack = false;
        let studyPackSkipped = false;
        let startedPlayback = false;

        const handleEvent = (ev: Record<string, unknown>) => {
          const type = String(ev.type || '');
          if (type === 'status' && typeof ev.message === 'string') {
            if (!startedPlayback) setStatusMessage(ev.message);
          } else if (type === 'routing' && ev.routing && typeof ev.routing === 'object') {
            const routing = ev.routing as RoutingMetadata;
            currentLesson = {
              ...currentLesson,
              subject: routing.subject || currentLesson.subject,
              routing,
            };
            onUpdateActiveLesson(currentLesson);
          } else if (type === 'cache_hit') {
            setStatusMessage('Found a saved lesson for this topic. Loading it instantly...');
            currentLesson = {
              ...currentLesson,
              title: typeof ev.title === 'string' ? ev.title : currentLesson.title,
              lang: typeof ev.lang === 'string' ? ev.lang : currentLesson.lang,
            };
          } else if (type === 'meta') {
            currentLesson = {
              ...currentLesson,
              title: typeof ev.title === 'string' ? ev.title : currentLesson.title,
              lang: typeof ev.lang === 'string' ? ev.lang : currentLesson.lang,
            };
            onUpdateActiveLesson(currentLesson);
          } else if (type === 'plan' && ev.plan && typeof ev.plan === 'object') {
            const parsedPlan = ev.plan as LessonPlan;
            currentLesson = {
              ...currentLesson,
              title: parsedPlan.title || currentLesson.title,
              lang: parsedPlan.lang || currentLesson.lang,
              plan: parsedPlan,
            };
            onUpdateActiveLesson(currentLesson);
          } else if (type === 'scene' && ev.scene && typeof ev.scene === 'object') {
            const sc = ev.scene as WhiteboardScene;
            collectedScenes = [...collectedScenes, sc];
            currentLesson = {
              ...currentLesson,
              scenes: collectedScenes,
              updatedAt: Date.now(),
            };
            onUpdateActiveLesson(currentLesson);
            if (!startedPlayback) {
              startedPlayback = true;
              setStatusMessage(null);
              setActiveSceneIndex(0);
              setPlaying(true);
            }
          } else if (type === 'scene_update' && ev.scene && typeof ev.scene === 'object' && Number.isInteger(ev.index)) {
            // a batched model repair replaced an already-shown scene
            const at = ev.index as number;
            if (at >= 0 && at < collectedScenes.length) {
              collectedScenes = collectedScenes.map((existing, i) => (i === at ? (ev.scene as WhiteboardScene) : existing));
              currentLesson = { ...currentLesson, scenes: collectedScenes, updatedAt: Date.now() };
              onUpdateActiveLesson(currentLesson);
            }
          } else if (type === 'study_pack' && ev.studyPack && typeof ev.studyPack === 'object') {
            gotStudyPack = true;
            setStudyPackSkipReason(null);
            currentLesson = {
              ...currentLesson,
              studyPack: ev.studyPack as StudyCompanionPack,
              updatedAt: Date.now(),
            };
            onUpdateActiveLesson(currentLesson);
          } else if (type === 'study_pack_skipped') {
            studyPackSkipped = true;
            setStudyPackSkipReason(
              typeof ev.reason === 'string'
                ? ev.reason
                : 'Study cards skipped for speed — click below anytime to generate them.'
            );
          } else if (type === 'error') {
            throw new Error(String(ev.message || 'Lesson orchestration failed.'));
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          ndjsonBuf += decoder.decode(value, { stream: true });
          let nl: number;
          while ((nl = ndjsonBuf.indexOf('\n')) >= 0) {
            const line = ndjsonBuf.slice(0, nl).trim();
            ndjsonBuf = ndjsonBuf.slice(nl + 1);
            if (!line) continue;
            try {
              handleEvent(JSON.parse(line) as Record<string, unknown>);
            } catch (parseErr) {
              if (parseErr instanceof Error && parseErr.message && !parseErr.message.includes('JSON')) {
                throw parseErr;
              }
            }
          }
        }
        if (ndjsonBuf.trim()) {
          handleEvent(JSON.parse(ndjsonBuf.trim()) as Record<string, unknown>);
        }

        if (ctl.signal.aborted) return;
        if (!collectedScenes.length) {
          throw new Error('The model finished without returning whiteboard scenes. Try another prompt or model.');
        }

        const finalized: SavedLesson = {
          ...currentLesson,
          scenes: collectedScenes,
          updatedAt: Date.now(),
        };
        onUpdateActiveLesson(finalized);
        await onSaveLesson(finalized);
        setStatusMessage(null);
        if (!gotStudyPack && !studyPackSkipped) {
          fetchStudyPack(finalized);
        }
      } catch (err) {
        if (ctl.signal.aborted) {
          setStatusMessage(null);
          return;
        }
        const msg = err instanceof Error ? err.message : 'Lesson generation failed.';
        setErrorBanner(msg);
        setStatusMessage(null);
      } finally {
        if (genAbortRef.current === ctl) {
          genAbortRef.current = null;
        }
        setGenerating(false);
      }
    },
    [
      attachment,
      fetchStudyPack,
      lang,
      onSaveLesson,
      onUpdateActiveLesson,
      settings.customProviders,
      settings.decisionEngine,
      settings.modelId,
      settings.providerId,
      subjectScope,
      tier,
    ]
  );

  const handleRegenerateScene = async (mode: SceneVariationMode) => {
    const lesson = activeLessonRef.current;
    if (!lesson || !lesson.scenes.length || regenMode || generating) return;

    setPlaying(false);
    setRegenMode(mode);
    setErrorBanner(null);

    const customEndpoint =
      settings.providerId === 'custom'
        ? settings.customProviders.find((c) => c.modelId === settings.modelId) || settings.customProviders[0]
        : undefined;

    try {
      const r = await fetch('/api/regenerate-scene', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: lesson.topic || lesson.title,
          scenes: lesson.scenes,
          sceneIndex: activeSceneIndex,
          mode,
          gradeLevel,
          lang: lesson.lang || lang,
          provider: settings.providerId,
          model: settings.modelId,
          customEndpoint,
        }),
      });
      const data = (await r.json()) as { scene?: WhiteboardScene; message?: string };
      if (!r.ok || !data.scene) {
        throw new Error(data.message || 'Scene regeneration failed.');
      }

      const nextScenes = [...lesson.scenes];
      nextScenes[activeSceneIndex] = data.scene;
      const updated: SavedLesson = { ...lesson, scenes: nextScenes, updatedAt: Date.now() };
      onUpdateActiveLesson(updated);
      await onSaveLesson(updated);
      setPlaying(true);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Could not regenerate scene.');
    } finally {
      setRegenMode(null);
    }
  };

  // Trigger pending question launched from Landing or Topic Explorer
  useEffect(() => {
    if (pendingPrompt) {
      setQuestion(pendingPrompt.question);
      setGradeLevel(pendingPrompt.gradeLevel);
      const p = pendingPrompt;
      onClearPendingPrompt();
      generateLesson(p.question, p.gradeLevel);
    }
  }, [pendingPrompt, onClearPendingPrompt, generateLesson]);

  const handleStopGeneration = () => {
    if (genAbortRef.current) {
      genAbortRef.current.abort();
      genAbortRef.current = null;
    }
    setGenerating(false);
    setStatusMessage(null);
  };

  const handleFollowUp = async (textOverride?: string) => {
    const lesson = activeLessonRef.current;
    const text = (textOverride ?? followUpText).trim();
    if (!lesson || !lesson.scenes.length || !text || followUpBusy) return;

    setFollowUpBusy(true);
    setPlaying(false);
    setErrorBanner(null);

    const at = Math.max(0, activeSceneIndex);
    const context = lesson.scenes
      .slice(Math.max(0, at - 3), at + 1)
      .map((s, idx) => `Scene ${idx + 1}: ${s.say}`)
      .join('\n');

    const ctl = new AbortController();
    try {
      const extractor = makeJsonLineExtractor();
      const inserted: WhiteboardScene[] = [];

      await callLlmStream(
        buildFollowUpPrompt(text, lesson.title, context, lesson.lang, focusedElement),
        'quick',
        ctl.signal,
        (streamed) => {
          for (const obj of extractor(streamed)) {
            if (typeof obj.say !== 'string' || !obj.say.trim()) continue;
            const sc = normalizeScene(obj, false);
            sc.inserted = true;
            if (inserted.length === 0) sc.clear = true;
            inserted.push(sc);
          }
        }
      );

      if (inserted.length > 0) {
        const nextScenes = [...lesson.scenes];
        nextScenes.splice(at + 1, 0, ...inserted);
        const updated: SavedLesson = { ...lesson, scenes: nextScenes, updatedAt: Date.now() };
        onUpdateActiveLesson(updated);
        await onSaveLesson(updated);
        setFollowUpText('');
        setFocusedElement(null);
        setActiveSceneIndex(at + 1);
        setPlaying(true);
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Could not answer follow-up question.');
    } finally {
      setFollowUpBusy(false);
    }
  };

  const handleStartVoiceQuestion = () => {
    interface SpeechRecognitionInstance {
      lang: string;
      interimResults: boolean;
      onresult: ((ev: { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void) | null;
      onend: (() => void) | null;
      onerror: (() => void) | null;
      start: () => void;
    }
    type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) return;
    setPlaying(false);
    const rec = new SR();
    rec.lang = lang || 'en';
    rec.interimResults = false;
    setMicActive(true);
    rec.onresult = (ev) => {
      const spoken = ev.results?.[0]?.[0]?.transcript || '';
      if (spoken) handleFollowUp(spoken);
    };
    rec.onend = () => setMicActive(false);
    rec.onerror = () => setMicActive(false);
    try {
      rec.start();
    } catch {
      setMicActive(false);
    }
  };

  const handleExportJson = () => {
    if (!activeLesson) return;
    const blob = new Blob(
      [JSON.stringify({ app: 'whiteboard-teacher', version: 1, lessons: [activeLesson] }, null, 2)],
      { type: 'application/json' }
    );
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${activeLesson.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'lesson'}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };

  const handleFlashcardStatus = async (status: 'review' | 'mastered') => {
    if (!activeLesson?.studyPack?.flashcards?.length) return;
    const cards = activeLesson.studyPack.flashcards.map((c, idx) =>
      idx === cardIndex ? { ...c, status } : c
    );
    const masteredCount = cards.filter((c) => c.status === 'mastered').length;
    const updated: SavedLesson = {
      ...activeLesson,
      studyPack: { ...activeLesson.studyPack, flashcards: cards },
      flashcardsMastered: masteredCount,
      updatedAt: Date.now(),
    };
    onUpdateActiveLesson(updated);
    await onSaveLesson(updated);
    setCardFlipped(false);
    if (cardIndex + 1 < cards.length) setCardIndex(cardIndex + 1);
  };

  const handleSubmitPracticeQuiz = async () => {
    if (!activeLesson?.studyPack?.practiceQuiz?.length) return;
    const qs = activeLesson.studyPack.practiceQuiz;
    let correct = 0;
    for (const q of qs) {
      if (quizAnswers[q.id] === q.correctIndex) correct++;
    }
    const score = Math.round((correct / qs.length) * 100);
    setQuizSubmitted(true);
    const updated: SavedLesson = {
      ...activeLesson,
      masteryScore: score,
      quizAttempts: (activeLesson.quizAttempts || 0) + 1,
      updatedAt: Date.now(),
    };
    onUpdateActiveLesson(updated);
    await onSaveLesson(updated);
  };

  const handleSocraticCheck = () => {
    const qList = activeLesson?.quiz || [];
    const cur = qList[socraticIdx];
    if (!cur || !socraticInput.trim()) return;

    const userWords = socraticInput.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
    const keyWords = cur.key.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
    const overlap = keyWords.filter((w) => userWords.includes(w)).length;

    if (overlap >= Math.max(1, Math.floor(keyWords.length * 0.28))) {
      setSocraticFeedback(`Spot on: ${cur.explain}`);
      setSocraticMisses(0);
      setSocraticInput('');
    } else {
      const nextMiss = socraticMisses + 1;
      setSocraticMisses(nextMiss);
      if (nextMiss === 1) {
        setSocraticFeedback(`Hint 1: ${cur.hint1}`);
      } else if (nextMiss === 2) {
        setSocraticFeedback(`Hint 2: ${cur.hint2}`);
      } else {
        setSocraticFeedback(`Explanation: ${cur.explain}`);
        setSocraticMisses(0);
      }
    }
  };

  const modelGroups = serverConfig?.llm?.length
    ? serverConfig.llm
    : [
        {
          id: 'gemini',
          label: 'Google Gemini',
          kind: 'gemini',
          configured: true,
          models: [
            { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', description: 'Balanced STEM & visual reasoning' },
            { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash Lite', description: 'Ultra-fast lightweight draft' },
          ],
        },
      ];

  const activePickerValue = `${settings.providerId}::${settings.modelId}`;

  const cards: FlashcardItem[] = activeLesson?.studyPack?.flashcards || [];
  const activeCard = cards[cardIndex];
  const practiceQs = activeLesson?.studyPack?.practiceQuiz || [];
  const socraticQs = activeLesson?.quiz || [];

  const reducedMotion =
    settings.motion === 'reduce' ||
    (settings.motion === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  return (
    <div className="mx-auto max-w-[1360px] px-6 py-6 space-y-6">
      {/* Studio Question, Multimodal Attachment & Preset Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          generateLesson(question, gradeLevel);
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          handleAttachFile(e.dataTransfer.files?.[0]);
        }}
        className="rounded-xl panel-hard bg-[var(--surface)] p-4 space-y-3"
      >
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
          <div className="flex flex-1 min-w-0 items-center gap-2">
            <input
              type="text"
              maxLength={240}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask any question or attach a diagram, PDF, or notes..."
              aria-label="Lesson topic or question"
              className="flex-1 min-w-0 rounded-lg border border-[var(--rule)] bg-[var(--paper)] px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--cobalt)] focus:outline-none"
            />
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf,.txt,.md,.csv"
              className="hidden"
              onChange={(e) => {
                handleAttachFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Attach image, PDF, or study notes (up to 4 MB)"
              aria-label="Attach image, PDF, or notes"
              className={`shrink-0 p-2.5 rounded-lg border transition-colors cursor-pointer ${
                attachment
                  ? 'border-[var(--cobalt)] bg-[var(--lime)]/35 text-[var(--cobalt)]'
                  : 'border-[var(--rule)] bg-[var(--paper)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              <Paperclip className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Subject library scope"
              value={subjectScope}
              onChange={(e) => setSubjectScope(e.target.value as SubjectScope)}
              className="rounded-lg border border-[var(--rule)] bg-[var(--paper)] px-2.5 py-2 text-xs font-medium text-[var(--ink)] cursor-pointer"
            >
              <option value="auto">Auto Subject</option>
              <option value="math">Mathematics</option>
              <option value="chemistry">Chemistry</option>
              <option value="physics">Physics</option>
              <option value="cs">CS &amp; Systems</option>
              <option value="biology">Biology</option>
              <option value="data">Data &amp; Econ</option>
              <option value="humanities">Humanities</option>
            </select>

            <select
              aria-label="Grade level preset"
              value={gradeLevel}
              onChange={(e) => setGradeLevel(e.target.value as GradeLevel)}
              className="rounded-lg border border-[var(--rule)] bg-[var(--paper)] px-2.5 py-2 text-xs font-medium text-[var(--ink)] cursor-pointer"
            >
              <option value="elementary">Elementary</option>
              <option value="high_school">High School</option>
              <option value="university">University</option>
              <option value="visual">Visual Intuition</option>
            </select>

            <select
              aria-label="Depth and speed tier"
              value={tier}
              onChange={(e) => setTier(e.target.value as DepthTier)}
              className="rounded-lg border border-[var(--rule)] bg-[var(--paper)] px-2.5 py-2 text-xs font-medium text-[var(--ink)] cursor-pointer"
            >
              <option value="quick">Fast</option>
              <option value="default">Balanced</option>
              <option value="complex">Deep</option>
            </select>

            <select
              aria-label="Lesson language"
              value={lang}
              onChange={(e) => setLang(e.target.value as LessonLang)}
              className="rounded-lg border border-[var(--rule)] bg-[var(--paper)] px-2.5 py-2 text-xs font-medium text-[var(--ink)] cursor-pointer"
            >
              <option value="en">English</option>
              <option value="hi">Hindi</option>
              <option value="ar">Arabic</option>
              <option value="ur">Urdu</option>
              <option value="es">Spanish</option>
              <option value="fr">French</option>
            </select>

            {/* Inline Gemini & Custom Provider Model Picker */}
            <div className="inline-flex items-center rounded-lg border border-[var(--rule)] bg-[var(--paper)] overflow-hidden">
              <span className="pl-2.5 pr-1 text-[var(--cobalt)]" aria-hidden="true">
                <Cpu className="w-3.5 h-3.5" />
              </span>
              <select
                aria-label="Select AI model"
                value={activePickerValue}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (raw === '__manage__') {
                    onNavigate('settings');
                    return;
                  }
                  const sep = raw.indexOf('::');
                  if (sep > 0) {
                    const providerId = raw.slice(0, sep);
                    const modelId = raw.slice(sep + 2);
                    onUpdateSettings({ ...settings, providerId, modelId });
                  }
                }}
                className="bg-transparent py-2 pl-1 pr-2 text-xs font-medium text-[var(--ink)] cursor-pointer focus:outline-none"
              >
                {modelGroups.map((prov) => (
                  <optgroup key={prov.id} label={prov.configured ? prov.label : `${prov.label} (Server Key Needed)`}>
                    {prov.models.map((m) => (
                      <option key={`${prov.id}::${m.id}`} value={`${prov.id}::${m.id}`} disabled={!prov.configured}>
                        {m.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
                {settings.customProviders.length > 0 && (
                  <optgroup label="Custom Endpoints">
                    {settings.customProviders.map((cp) => (
                      <option key={cp.id} value={`custom::${cp.modelId}`}>
                        {cp.label} ({cp.modelId})
                      </option>
                    ))}
                  </optgroup>
                )}
                <option value="__manage__">+ Add custom provider...</option>
              </select>
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                title="Model & provider settings"
                aria-label="Open model and provider settings"
                className="px-2 py-2 border-l border-[var(--rule)] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <SettingsIcon className="w-3.5 h-3.5" />
              </button>
            </div>

            {generating ? (
              <button
                type="button"
                onClick={handleStopGeneration}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 hover:bg-red-700 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!question.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg btn-hard btn-lime disabled:opacity-45 px-4 py-2 text-xs font-semibold  whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Create Lesson</span>
              </button>
            )}
          </div>
        </div>

        {attachment && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--rule)] bg-[var(--paper)] px-3 py-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <FileText className="w-3.5 h-3.5 text-[var(--cobalt)] shrink-0" />
              <span className="font-medium text-[var(--ink)] truncate">{attachment.name}</span>
              <span className="text-[var(--ink-muted)] shrink-0">
                ({attachment.mimeType.split('/')[1]?.toUpperCase() || 'FILE'})
              </span>
            </div>
            <button
              type="button"
              onClick={() => setAttachment(null)}
              aria-label="Remove attached file"
              className="text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </form>

      <AnimatePresence initial={false}>
      {errorBanner && (
        <motion.div
          initial={{ opacity: 0, y: -8, height: 0 }}
          animate={{ opacity: 1, y: 0, height: 'auto' }}
          exit={{ opacity: 0, y: -8, height: 0 }}
          transition={{ duration: 0.28, ease: EASE_OUT }}
          style={{ overflow: 'hidden' }}
          role="alert"
          className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-red-800 dark:text-red-300"
        >
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => onNavigate('topics')}
            className="font-semibold underline cursor-pointer"
          >
            Play an offline curated lesson
          </button>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Two-Zone Sandbox Layout: Left Whiteboard (65%) + Right Study Companion (35%) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-4">
          <WhiteboardStage
            title={activeLesson?.title || 'Whiteboard Studio'}
            lang={activeLesson?.lang || lang}
            scenes={activeLesson?.scenes || []}
            plan={activeLesson?.plan}
            activeSceneIndex={activeSceneIndex}
            onSceneChange={setActiveSceneIndex}
            playing={playing}
            onPlayingChange={setPlaying}
            reducedMotion={reducedMotion}
            captionScale={settings.captionScale}
            ttsProvider={settings.ttsProvider}
            ttsVoice={settings.ttsVoice}
            statusMessage={statusMessage}
            isLoadingOverlay={generating && (!activeLesson || activeLesson.scenes.length === 0)}
            focusedElement={focusedElement}
            onElementPick={(picked) => setFocusedElement(picked)}
          />

          {/* Quick Curated Switcher when Board is Empty */}
          {(!activeLesson || activeLesson.scenes.length === 0) && !generating && (
            <div className="rounded-xl panel-hard bg-[var(--surface)] p-5 space-y-3">
              <p className="text-xs font-semibold text-[var(--ink-muted)]">
                Or open an instant curated lesson with zero latency
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {CURATED_TOPICS.slice(0, 3).map((t) => (
                  <button
                    key={t.slug}
                    type="button"
                    onClick={async () => {
                      const res = await fetch(t.fixtureFile);
                      const data = (await res.json()) as { title?: string; scenes?: WhiteboardScene[]; plan?: LessonPlan };
                      const loaded: SavedLesson = {
                        id: t.slug,
                        title: data.title || t.title,
                        topic: t.question,
                        subject: t.subject,
                        gradeLevel: t.gradeLevel,
                        lang: 'en',
                        createdAt: Date.now(),
                        updatedAt: Date.now(),
                        curated: true,
                        plan: data.plan || null,
                        scenes: data.scenes || [],
                        studyPack: t.studyPack,
                        quiz: t.socraticQuiz,
                      };
                      onUpdateActiveLesson(loaded);
                      await onSaveLesson(loaded);
                      setActiveSceneIndex(0);
                      setPlaying(true);
                    }}
                    className="text-left rounded-lg border border-[var(--rule)] bg-[var(--paper)] hover:border-[var(--cobalt)] p-3 space-y-1 cursor-pointer transition-colors"
                  >
                    <p className="text-[11px] text-[var(--ink-muted)]">{t.subject}</p>
                    <p className="text-xs font-semibold text-[var(--ink)]">{t.title}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Mid-Lesson Scene Variations, Follow-up Question & Export Bar */}
          {activeLesson && activeLesson.scenes.length > 0 && (
            <div className="rounded-xl panel-hard bg-[var(--surface)] p-4 space-y-3">
              {/* Per-Scene Variation Depth Regeneration */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--rule)]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-medium text-[var(--ink-muted)] mr-1">
                    Refine Scene {activeSceneIndex + 1}:
                  </span>
                  {(
                    [
                      { mode: 'simpler', label: 'Simpler' },
                      { mode: 'deeper', label: 'Deeper' },
                      { mode: 'example', label: 'Example' },
                      { mode: 'relayout', label: 'Re-layout' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.mode}
                      type="button"
                      disabled={Boolean(regenMode) || generating}
                      onClick={() => handleRegenerateScene(item.mode)}
                      className="rounded-md border border-[var(--rule)] bg-[var(--paper)] hover:border-[var(--cobalt)] px-2.5 py-1 text-xs font-medium text-[var(--ink)] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      {regenMode === item.mode ? 'Updating...' : item.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPrintGuide(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--rule)] bg-[var(--paper)] hover:border-[var(--cobalt)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Study Guide</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--rule)] bg-[var(--paper)] hover:border-[var(--cobalt)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>JSON</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-[var(--ink-muted)] mr-1">Ask mid-lesson:</span>
                {['Explain more simply', 'Show a concrete example'].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    disabled={followUpBusy}
                    onClick={() => handleFollowUp(chip)}
                    className="rounded-md border border-[var(--rule)] bg-[var(--paper)] hover:border-[var(--cobalt)] px-2.5 py-1 text-xs font-medium text-[var(--ink)] cursor-pointer disabled:opacity-50"
                  >
                    {chip}
                  </button>
                ))}
                {focusedElement && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-[var(--lime)]/35 border-2 border-[var(--edge)] px-2 py-1 text-xs font-medium text-[var(--cobalt)]">
                    <span>About: {focusedElement.label}</span>
                    <button
                      type="button"
                      onClick={() => setFocusedElement(null)}
                      aria-label="Clear focused element"
                      className="cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleFollowUp();
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  maxLength={240}
                  value={followUpText}
                  onFocus={() => setPlaying(false)}
                  onChange={(e) => setFollowUpText(e.target.value)}
                  placeholder={
                    focusedElement
                      ? `Ask about "${focusedElement.label}"...`
                      : 'Interrupt with a question or click any drawing on the board...'
                  }
                  className="flex-1 min-w-0 rounded-lg border border-[var(--rule)] bg-[var(--paper)] px-3.5 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--cobalt)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleStartVoiceQuestion}
                  aria-label="Speak follow-up question"
                  className={`p-2 rounded-lg border border-[var(--rule)] cursor-pointer ${
                    micActive ? 'bg-red-50 text-red-600 border-red-300' : 'bg-[var(--paper)] text-[var(--ink-muted)]'
                  }`}
                >
                  <Mic className="w-4 h-4" />
                </button>
                <button
                  type="submit"
                  disabled={!followUpText.trim() || followUpBusy}
                  className="inline-flex items-center gap-1.5 rounded-lg btn-hard btn-lime disabled:opacity-45 px-3.5 py-2 text-xs font-semibold  whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{followUpBusy ? 'Thinking...' : 'Ask'}</span>
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Right Study Companion Deck */}
        <aside className="lg:col-span-4 rounded-xl panel-hard bg-[var(--surface)] overflow-hidden flex flex-col">
          <div className="p-2 border-b border-[var(--rule)] bg-[var(--surface-muted)] grid grid-cols-4 gap-1">
            {(
              [
                { id: 'notes', label: 'Notes' },
                { id: 'formulas', label: 'Formulas' },
                { id: 'flashcards', label: 'Cards' },
                { id: 'quiz', label: 'Quiz' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCompanionTab(tab.id)}
                className={`relative py-2 px-2 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  companionTab === tab.id ? 'text-[var(--ink)]' : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {companionTab === tab.id && (
                  <motion.span
                    layoutId="companion-tab"
                    className="absolute inset-0 rounded-md bg-[var(--surface)] shadow-xs"
                    transition={SPRING_SNAPPY}
                  />
                )}
                <span className="relative">{tab.label}</span>
              </button>
            ))}
          </div>

          <div className="p-5 max-h-[640px] overflow-y-auto space-y-5">
            <motion.div
              key={companionTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, ease: EASE_OUT }}
              className="space-y-5"
            >
            {!activeLesson || activeLesson.scenes.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <BookOpen className="w-6 h-6 text-[var(--ink-muted)] mx-auto" />
                <p className="font-display text-sm font-semibold text-[var(--ink)]">Study Companion Ready</p>
                <p className="text-xs text-[var(--ink-muted)]">
                  Step notes, formula sheets, flip flashcards, and mastery quizzes appear here as soon as a lesson loads.
                </p>
              </div>
            ) : companionTab === 'notes' ? (
              <div className="space-y-4">
                {activeLesson.routing && (
                  <div className="rounded-lg border border-[var(--rule)] bg-[var(--paper)] px-3.5 py-2.5 text-xs text-[var(--ink-muted)] flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-[var(--ink)] capitalize">
                      Subject: {activeLesson.routing.subject}
                    </span>
                    <span className="truncate">
                      Figures: {activeLesson.routing.modules.join(', ')}
                    </span>
                  </div>
                )}

                {activeLesson.plan?.goal && (
                  <div className="rounded-lg border border-[var(--rule)] bg-[var(--paper)] p-3.5 space-y-1">
                    <span className="text-[11px] font-semibold text-[var(--cobalt)]">Learning Goal</span>
                    <p className="text-xs leading-relaxed text-[var(--ink)]">{activeLesson.plan.goal}</p>
                    {activeLesson.plan.terms?.length > 0 && (
                      <p className="text-[11px] text-[var(--ink-muted)] pt-1">
                        Terms: {activeLesson.plan.terms.join(' · ')}
                      </p>
                    )}
                  </div>
                )}

                {(!activeLesson.studyPack?.takeaways?.length) && (
                  <div className="rounded-lg border border-[var(--rule)] bg-[var(--paper)] p-3.5 flex items-center justify-between gap-3">
                    <p className="text-xs text-[var(--ink-muted)]">
                      {studyPackSkipReason || 'Generate bullet key takeaways for this lesson.'}
                    </p>
                    <button
                      type="button"
                      disabled={studyPackLoading}
                      onClick={() =>
                        fetchStudyPack(activeLesson, { notes: true, formulas: false, flashcards: false, quiz: false })
                      }
                      className="btn-hard btn-lime rounded-full px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {studyPackLoading ? 'Building...' : 'Build Notes'}
                    </button>
                  </div>
                )}

                {activeLesson.studyPack?.takeaways?.length ? (
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-[var(--ink-muted)]">Key Takeaways</h3>
                    <ul className="space-y-1.5">
                      {activeLesson.studyPack.takeaways.map((t, i) => (
                        <li
                          key={i}
                          className="rounded-lg border border-[var(--rule)] bg-[var(--paper)] p-3 text-xs leading-relaxed text-[var(--ink)]"
                        >
                          {t}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-[var(--ink-muted)]">
                      Scene Notes · Click any step to jump
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowPrintGuide(true)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--cobalt)] hover:underline cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Print Sheet</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    {activeLesson.scenes.map((sc, idx) => {
                      const active = idx === activeSceneIndex;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setActiveSceneIndex(idx)}
                          className={`w-full text-left rounded-lg border p-3 transition-colors cursor-pointer flex gap-3 ${
                            active
                              ? 'border-[var(--cobalt)] bg-[var(--lime)]/35'
                              : 'border-[var(--rule)] bg-[var(--paper)] hover:border-[var(--cobalt)]'
                          }`}
                        >
                          <span className="font-mono text-xs font-semibold tabular-nums text-[var(--ink-muted)] shrink-0 pt-0.5">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="text-xs leading-relaxed text-[var(--ink)] flex-1">{sc.say}</span>
                          {sc.checkpoint && (
                            <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400 shrink-0">
                              Check
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : companionTab === 'formulas' ? (
              <div className="space-y-5">
                {studyPackLoading ? (
                  <p className="text-xs text-[var(--ink-muted)]">Synthesizing formulas &amp; key takeaways...</p>
                ) : !activeLesson.studyPack?.formulas?.length && !activeLesson.studyPack?.takeaways?.length ? (
                  <div className="py-6 text-center space-y-3">
                    <p className="text-xs text-[var(--ink-muted)]">
                      {studyPackSkipReason || 'Generate structured takeaways and formulas for this lesson.'}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        fetchStudyPack(activeLesson, { notes: true, formulas: true, flashcards: false, quiz: false })
                      }
                      className="btn-hard btn-lime rounded-full px-3.5 py-2 text-xs font-bold cursor-pointer"
                    >
                      Generate Formulas &amp; Notes
                    </button>
                  </div>
                ) : (
                  <>
                    {activeLesson.studyPack.formulas.length > 0 ? (
                      <div className="space-y-2.5">
                        <h3 className="text-xs font-semibold text-[var(--ink-muted)]">Formulas &amp; Rules</h3>
                        <div className="space-y-2.5">
                          {activeLesson.studyPack.formulas.map((f, i) => (
                            <div
                              key={i}
                              className="rounded-lg border border-[var(--rule)] bg-[var(--paper)] p-3.5 space-y-1.5"
                            >
                              <p className="text-xs font-semibold text-[var(--ink)]">{f.label}</p>
                              <p className="font-mono text-sm font-semibold text-[var(--cobalt)] break-words">
                                {f.expression}
                              </p>
                              <p className="text-[11px] text-[var(--ink-muted)]">{f.variables}</p>
                              <p className="text-xs text-[var(--ink-muted)]">{f.note}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-lg border border-[var(--rule)] bg-[var(--paper)] p-3.5 flex items-center justify-between gap-3">
                        <span className="text-xs text-[var(--ink-muted)]">No formal equations extracted yet.</span>
                        <button
                          type="button"
                          onClick={() =>
                            fetchStudyPack(activeLesson, { notes: false, formulas: true, flashcards: false, quiz: false })
                          }
                          className="btn-hard btn-lime rounded-full px-3 py-1.5 text-xs font-bold cursor-pointer"
                        >
                          Extract Formulas
                        </button>
                      </div>
                    )}

                    {activeLesson.studyPack.takeaways.length > 0 && (
                      <div className="space-y-2.5">
                        <h3 className="text-xs font-semibold text-[var(--ink-muted)]">Key Takeaways</h3>
                        <ul className="space-y-2">
                          {activeLesson.studyPack.takeaways.map((t, i) => (
                            <li
                              key={i}
                              className="rounded-lg border border-[var(--rule)] bg-[var(--paper)] p-3 text-xs leading-relaxed text-[var(--ink)]"
                            >
                              {t}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </>
                )}
              </div>
            ) : companionTab === 'flashcards' ? (
              <div className="space-y-4">
                {!cards.length ? (
                  <div className="py-6 text-center space-y-3">
                    <p className="text-xs text-[var(--ink-muted)]">
                      {studyPackSkipReason || 'No flashcards generated for this lesson yet.'}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        fetchStudyPack(activeLesson, { notes: false, formulas: false, flashcards: true, quiz: false })
                      }
                      disabled={studyPackLoading}
                      className="btn-hard btn-lime rounded-full px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {studyPackLoading ? 'Generating...' : 'Generate Flashcards'}
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between text-xs text-[var(--ink-muted)] tabular-nums">
                      <span>
                        Card {cardIndex + 1} of {cards.length}
                      </span>
                      <span>
                        {cards.filter((c) => c.status === 'mastered').length} mastered
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setCardFlipped((f) => !f)}
                      className="w-full text-left perspective-1000 cursor-pointer"
                    >
                      <div
                        className={`relative min-h-[210px] w-full transition-transform duration-300 preserve-3d ${
                          cardFlipped ? 'rotate-y-180' : ''
                        }`}
                      >
                        <div className="absolute inset-0 backface-hidden rounded-xl border border-[var(--rule)] bg-[var(--paper)] p-5 flex flex-col justify-between">
                          <span className="text-[11px] font-mono text-[var(--ink-muted)]">
                            Prompt · Scene {activeCard?.beatRef || 1}
                          </span>
                          <p className="font-display text-base font-semibold text-[var(--ink)]">
                            {activeCard?.front}
                          </p>
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--cobalt)]">
                            <RotateCw className="w-3 h-3" />
                            <span>Tap to reveal answer</span>
                          </span>
                        </div>
                        <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-xl border border-[var(--cobalt)] bg-[var(--paper)] p-5 flex flex-col justify-between">
                          <span className="text-[11px] font-mono text-[var(--cobalt)]">Answer</span>
                          <p className="text-sm leading-relaxed text-[var(--ink)]">{activeCard?.back}</p>
                          <span className="text-[11px] text-[var(--ink-muted)]">Mark mastery below</span>
                        </div>
                      </div>
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleFlashcardStatus('review')}
                        className="rounded-lg border border-[var(--rule)] bg-[var(--paper)] hover:border-amber-500 py-2 text-xs font-medium text-[var(--ink)] cursor-pointer"
                      >
                        Needs Review
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFlashcardStatus('mastered')}
                        className="btn-hard btn-lime rounded-full py-2 text-xs font-bold cursor-pointer"
                      >
                        Got It (Mastered)
                      </button>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-[var(--rule)]">
                      <button
                        type="button"
                        disabled={cardIndex <= 0}
                        onClick={() => {
                          setCardFlipped(false);
                          setCardIndex((i) => Math.max(0, i - 1));
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Previous</span>
                      </button>
                      <button
                        type="button"
                        disabled={cardIndex >= cards.length - 1}
                        onClick={() => {
                          setCardFlipped(false);
                          setCardIndex((i) => Math.min(cards.length - 1, i + 1));
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] disabled:opacity-35 cursor-pointer"
                      >
                        <span>Next</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="space-y-6">
                {/* Multiple-Choice Mastery Check */}
                {practiceQs.length > 0 ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold text-[var(--ink-muted)]">Mastery Quiz</h3>
                      {typeof activeLesson.masteryScore === 'number' && (
                        <span className="text-xs font-mono font-semibold text-[var(--cobalt)] tabular-nums">
                          Best: {activeLesson.masteryScore}%
                        </span>
                      )}
                    </div>

                    {practiceQs.map((q, qIdx) => {
                      const picked = quizAnswers[q.id];
                      return (
                        <div
                          key={q.id}
                          className="rounded-lg border border-[var(--rule)] bg-[var(--paper)] p-3.5 space-y-2.5"
                        >
                          <p className="text-xs font-semibold text-[var(--ink)]">
                            {qIdx + 1}. {q.question}
                          </p>
                          <div className="space-y-1.5">
                            {q.options.map((opt, oIdx) => {
                              const isPicked = picked === oIdx;
                              const isCorrect = q.correctIndex === oIdx;
                              let cls = 'border-[var(--rule)] bg-[var(--surface)] text-[var(--ink)]';
                              if (quizSubmitted) {
                                if (isCorrect) cls = 'border-[var(--edge)] bg-[var(--lime)] text-[#1D1915]';
                                else if (isPicked) cls = 'border-red-500 bg-red-50/70 dark:bg-red-950/30 text-red-900 dark:text-red-200';
                              } else if (isPicked) {
                                cls = 'border-[var(--cobalt)] bg-[var(--lime)]/35';
                              }
                              return (
                                <button
                                  key={oIdx}
                                  type="button"
                                  disabled={quizSubmitted}
                                  onClick={() => setQuizAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                                  className={`w-full text-left rounded-md border px-3 py-2 text-xs transition-colors cursor-pointer ${cls}`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                          {quizSubmitted && (
                            <p className="text-[11px] leading-relaxed text-[var(--ink-muted)] pt-1">
                              {q.explanation}
                            </p>
                          )}
                        </div>
                      );
                    })}

                    {!quizSubmitted ? (
                      <button
                        type="button"
                        disabled={Object.keys(quizAnswers).length < practiceQs.length}
                        onClick={handleSubmitPracticeQuiz}
                        className="w-full btn-hard btn-lime rounded-full disabled:opacity-45 py-2 text-xs font-bold cursor-pointer"
                      >
                        Check Mastery Score
                      </button>
                    ) : (
                      <div className="flex items-center justify-between rounded-lg border-2 border-[var(--edge)] bg-[var(--lime)]/35 p-3">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Score saved: {activeLesson.masteryScore}%</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setQuizAnswers({});
                            setQuizSubmitted(false);
                          }}
                          className="text-xs font-semibold text-[var(--cobalt)] cursor-pointer"
                        >
                          Retake
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      fetchStudyPack(activeLesson, { notes: false, formulas: false, flashcards: false, quiz: true })
                    }
                    disabled={studyPackLoading}
                    className="w-full btn-hard btn-lime rounded-full py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {studyPackLoading ? 'Building Quiz...' : 'Generate Mastery Quiz'}
                  </button>
                )}

                {/* Socratic Open-Ended Tutor Ladder */}
                {socraticQs.length > 0 && (
                  <div className="border-t border-[var(--rule)] pt-4 space-y-3">
                    <h3 className="text-xs font-semibold text-[var(--ink-muted)]">
                      Socratic Tutor Check
                    </h3>
                    <p className="text-xs font-semibold text-[var(--ink)]">
                      {socraticQs[socraticIdx]?.q}
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={socraticInput}
                        onChange={(e) => setSocraticInput(e.target.value)}
                        placeholder="Explain in your own words..."
                        className="flex-1 min-w-0 rounded-lg border border-[var(--rule)] bg-[var(--paper)] px-3 py-1.5 text-xs text-[var(--ink)]"
                      />
                      <button
                        type="button"
                        onClick={handleSocraticCheck}
                        className="rounded-lg bg-[var(--ink)] text-[var(--paper)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        Check
                      </button>
                    </div>
                    {socraticFeedback && (
                      <p className="text-xs leading-relaxed text-[var(--ink-muted)]">{socraticFeedback}</p>
                    )}
                  </div>
                )}
              </div>
            )}
            </motion.div>
          </div>
        </aside>
      </div>

      <AnimatePresence>
        {showPrintGuide && activeLesson && (
          <StudyGuidePrintModal key="print-guide" lesson={activeLesson} onClose={() => setShowPrintGuide(false)} />
        )}
      </AnimatePresence>
    </div>
  );
};
