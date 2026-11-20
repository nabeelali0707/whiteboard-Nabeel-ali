export type GradeLevel = 'elementary' | 'high_school' | 'university' | 'visual';
export type DepthTier = 'quick' | 'default' | 'complex';
export type LessonLang = 'en' | 'hi' | 'ar' | 'ur' | 'es' | 'fr';
export type DecisionEngineChoice = 'auto' | 'gemini' | 'jev';
export type SubjectScope =
  | 'auto'
  | 'math'
  | 'chemistry'
  | 'physics'
  | 'cs'
  | 'biology'
  | 'data'
  | 'humanities';

export interface SceneCheckpoint {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  highlightIds?: string[];
}

export interface RoutingMetadata {
  engineUsed: 'gemini-decision-1' | 'jev-latest' | 'manual';
  subject: Exclude<SubjectScope, 'auto'>;
  modules: string[];
  needsNotes: boolean;
  needsFormulas: boolean;
  needsFlashcards: boolean;
  needsMidCheckpoints: boolean;
  confidence: number;
  latencyMs: number;
}

export interface SceneElement {
  t: string;
  id?: string;
  cue?: string;
  color?: string;
  label?: string;
  text?: string;
  at?: number[] | string;
  from?: number[] | string;
  to?: number[] | string;
  size?: number | string;
  [key: string]: unknown;
}

export interface WhiteboardScene {
  say: string;
  clear?: boolean;
  layout?: string;
  draw: SceneElement[];
  pause?: number;
  beat?: number;
  inserted?: boolean;
  stopAfter?: boolean;
  checkpoint?: SceneCheckpoint;
  dur?: number;
  placed?: boolean;
  crowdingChecked?: boolean;
}

export interface LessonPlan {
  title: string;
  lang: string;
  goal: string;
  beats: string[];
  terms: string[];
  stage?: string;
  visuals?: Array<{ beat: number; figure: string; layout: string }>;
}

export interface FormulaItem {
  label: string;
  expression: string;
  variables: string;
  note: string;
}

export interface FlashcardItem {
  id: string;
  front: string;
  back: string;
  beatRef: number;
  status?: 'unseen' | 'review' | 'mastered';
}

export interface PracticeQuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface SocraticQuizItem {
  q: string;
  key: string;
  hint1: string;
  hint2: string;
  explain: string;
  example?: {
    say: string;
    clear: boolean;
    draw: SceneElement[];
  } | null;
}

export interface StudyCompanionPack {
  takeaways: string[];
  formulas: FormulaItem[];
  flashcards: FlashcardItem[];
  practiceQuiz: PracticeQuizQuestion[];
}

export interface SavedLesson {
  id: string;
  title: string;
  topic: string;
  subject?: string;
  gradeLevel?: GradeLevel;
  lang: string;
  createdAt: number;
  updatedAt: number;
  curated?: boolean;
  plan?: LessonPlan | null;
  routing?: RoutingMetadata | null;
  scenes: WhiteboardScene[];
  quiz?: SocraticQuizItem[];
  studyPack?: StudyCompanionPack | null;
  masteryScore?: number; // 0..100
  quizAttempts?: number;
  flashcardsMastered?: number;
}

export interface CustomProvider {
  id: string;
  label: string;
  kind: 'openai-compatible' | 'ollama';
  baseUrl: string;
  modelId: string;
  deepModelId?: string;
}

export interface ServerProviderInfo {
  id: string;
  label: string;
  kind: string;
  configured: boolean;
  models: Array<{ id: string; label: string; description: string }>;
}

export interface ServerConfigResponse {
  llm: ServerProviderInfo[];
  tts: Array<{
    id: string;
    label: string;
    voices?: Array<[string, string]>;
    langVoices?: Record<string, string>;
  }>;
  jev: boolean;
  decisionEngines?: {
    geminiDecisions: boolean;
    typesafeJev: boolean;
  };
  dev: boolean;
}

export interface AppSettings {
  theme: 'system' | 'light' | 'dark';
  motion: 'system' | 'reduce' | 'full';
  captionScale: number;
  providerId: string;
  modelId: string;
  decisionEngine: DecisionEngineChoice;
  customProviders: CustomProvider[];
  ttsProvider: string;
  ttsVoice: string;
  defaultGradeLevel: GradeLevel;
  defaultLang: LessonLang;
}

export interface CuratedTopicMeta {
  slug: string;
  fixtureFile: string;
  title: string;
  question: string;
  subject: 'Physics' | 'Computer Science' | 'Mathematics' | 'Biology' | 'Economics & Earth';
  gradeLevel: GradeLevel;
  durationLabel: string;
  summary: string;
  studyPack: StudyCompanionPack;
  socraticQuiz?: SocraticQuizItem[];
}

export interface MultimodalAttachment {
  name: string;
  mimeType: string;
  base64Data: string;
  sizeBytes?: number;
}

export type SceneVariationMode = 'simpler' | 'deeper' | 'example' | 'relayout';

export interface SceneRepairSummary {
  nudged: number;
  moved: number;
  renamed: number;
  removedCount: number;
  remainingErrorCount: number;
  remainingErrors: string[];
  repairedByModel?: boolean;
}
