import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { EASE_OUT, SPRING_SNAPPY } from '../lib/motionKit';
import type {
  AppSettings,
  CustomProvider,
  DecisionEngineChoice,
  GradeLevel,
  LessonLang,
  ServerConfigResponse,
} from '../types/whiteboard';
import { addCustomProvider, removeCustomProvider } from '../lib/storage';

interface SettingsPageProps {
  settings: AppSettings;
  serverConfig: ServerConfigResponse | null;
  onUpdateSettings: (next: AppSettings) => void;
  onClearLibrary: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  serverConfig,
  onUpdateSettings,
  onClearLibrary,
}) => {
  const [browserVoices, setBrowserVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newKind, setNewKind] = useState<'openai-compatible' | 'ollama'>('ollama');
  const [newBaseUrl, setNewBaseUrl] = useState('http://localhost:11434/v1');
  const [newModelId, setNewModelId] = useState('llama3.2');
  const [formError, setFormError] = useState<string | null>(null);
  const [clearedNote, setClearedNote] = useState(false);

  useEffect(() => {
    if (!('speechSynthesis' in window)) return;
    const load = () => setBrowserVoices(window.speechSynthesis.getVoices());
    load();
    window.speechSynthesis.onvoiceschanged = load;
  }, []);

  const serverProviders = serverConfig?.llm || [
    {
      id: 'gemini',
      label: 'Google Gemini',
      kind: 'gemini',
      configured: true,
      models: [
        {
          id: 'gemini-4-hydrogen',
          label: 'Gemini 4 Hydrogen',
          description: 'Fast, expressive reasoning for diagrams, STEM, and live narration.',
        },
        {
          id: 'gemini-3.1-flash-lite',
          label: 'Gemini 3.1 Flash Lite',
          description: 'Ultra-lightweight model for rapid drafts and quick clarifications.',
        },
      ],
    },
  ];

  const handleSelectModel = (providerId: string, modelId: string) => {
    onUpdateSettings({ ...settings, providerId, modelId });
  };

  const handleAddProvider = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const label = newLabel.trim();
    const baseUrl = newBaseUrl.trim();
    const modelId = newModelId.trim();

    if (!label || !baseUrl || !modelId) {
      setFormError('Please provide a provider name, base URL, and model identifier.');
      return;
    }
    try {
      const parsed = new URL(baseUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        setFormError('Base URL must start with http:// or https://.');
        return;
      }
    } catch {
      setFormError('Please enter a valid Base URL.');
      return;
    }

    const updated = addCustomProvider({
      label,
      kind: newKind,
      baseUrl: baseUrl.replace(/\/$/, ''),
      modelId,
    });
    onUpdateSettings(updated);
    setNewLabel('');
    setShowAddForm(false);
  };

  const handleDeleteCustom = (id: string) => {
    const updated = removeCustomProvider(id);
    onUpdateSettings(updated);
  };

  const activeTts = serverConfig?.tts.find((t) => t.id === settings.ttsProvider);

  return (
    <div className="mx-auto max-w-[920px] px-6 py-10 space-y-10">
      <motion.header initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EASE_OUT }} className="space-y-2 border-b border-[var(--rule)] pb-6">
        <p className="text-xs font-semibold text-[var(--cobalt)]">Studio Preferences</p>
        <h1 className="font-display text-3xl font-bold tracking-tight text-[var(--ink)]"><span className="hl">Settings</span></h1>
        <p className="text-sm text-[var(--ink-muted)]">
          Configure AI model selection, custom local or OpenAI-compatible endpoints, voice narration, and appearance.
        </p>
      </motion.header>

      {/* AI Model Selector & Custom Provider Adder */}
      <motion.section initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }} transition={{ duration: 0.45, ease: EASE_OUT }} className="rounded-xl panel-hard bg-[var(--surface)] p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--rule)] pb-4">
          <div>
            <h2 className="font-display text-xl font-bold text-[var(--ink)]">AI Model &amp; Providers</h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Select which model plans beats, draws scenes, and writes study packs. Server credentials are managed via environment secrets.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--rule)] bg-[var(--paper)] hover:border-[var(--cobalt)] px-3.5 py-2 text-xs font-semibold text-[var(--ink)] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Custom Provider</span>
          </button>
        </div>

        {/* Custom Provider Adder Form (Endpoint + Model ID, no API key fields) */}
        <AnimatePresence initial={false}>
        {showAddForm && (
          <motion.form
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.28, ease: EASE_OUT }}
            style={{ overflow: 'hidden' }}
            onSubmit={handleAddProvider}
            className="rounded-xl border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-[var(--ink)]">
                Add OpenAI-Compatible or Local Endpoint
              </h3>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label htmlFor="cp-label" className="text-xs font-medium text-[var(--ink-muted)]">
                  Provider Name
                </label>
                <input
                  id="cp-label"
                  type="text"
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  placeholder="e.g., Local Ollama"
                  className="w-full rounded-lg border border-[var(--rule)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="cp-kind" className="text-xs font-medium text-[var(--ink-muted)]">
                  Endpoint Protocol
                </label>
                <select
                  id="cp-kind"
                  value={newKind}
                  onChange={(e) => {
                    const k = e.target.value as 'openai-compatible' | 'ollama';
                    setNewKind(k);
                    if (k === 'ollama' && !newBaseUrl) setNewBaseUrl('http://localhost:11434/v1');
                  }}
                  className="w-full rounded-lg border border-[var(--rule)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)]"
                >
                  <option value="ollama">Ollama (/v1 OpenAI Compatible)</option>
                  <option value="openai-compatible">OpenAI-Compatible Gateway</option>
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="cp-url" className="text-xs font-medium text-[var(--ink-muted)]">
                  Base URL
                </label>
                <input
                  id="cp-url"
                  type="url"
                  value={newBaseUrl}
                  onChange={(e) => setNewBaseUrl(e.target.value)}
                  placeholder="http://localhost:11434/v1"
                  className="w-full rounded-lg border border-[var(--rule)] bg-[var(--surface)] px-3 py-2 font-mono text-xs text-[var(--ink)]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="cp-model" className="text-xs font-medium text-[var(--ink-muted)]">
                  Model ID
                </label>
                <input
                  id="cp-model"
                  type="text"
                  value={newModelId}
                  onChange={(e) => setNewModelId(e.target.value)}
                  placeholder="llama3.2"
                  className="w-full rounded-lg border border-[var(--rule)] bg-[var(--surface)] px-3 py-2 font-mono text-xs text-[var(--ink)]"
                />
              </div>
            </div>
            {formError && <p className="text-xs text-red-600">{formError}</p>}
            <div className="flex justify-end">
              <button
                type="submit"
                className="rounded-lg btn-hard btn-lime px-4 py-2 text-xs font-semibold  cursor-pointer"
              >
                Save &amp; Select Provider
              </button>
            </div>
          </motion.form>
        )}
        </AnimatePresence>

        {/* Server-Configured Providers & Models */}
        <div className="space-y-4">
          {serverProviders.map((prov) => (
            <div key={prov.id} className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--ink-muted)]">
                  {prov.label} · {prov.configured ? 'Ready on server' : 'Not configured in environment'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {prov.models.map((m) => {
                  const isSelected = settings.providerId === prov.id && settings.modelId === m.id;
                  return (
                    <motion.button
                      key={m.id}
                      whileHover={prov.configured ? { y: -2 } : undefined}
                      whileTap={prov.configured ? { scale: 0.98 } : undefined}
                      transition={SPRING_SNAPPY}
                      type="button"
                      disabled={!prov.configured}
                      onClick={() => handleSelectModel(prov.id, m.id)}
                      className={`text-left rounded-xl border p-4 transition-colors cursor-pointer disabled:opacity-50 ${
                        isSelected
                          ? 'border-[var(--cobalt)] bg-blue-50/40 dark:bg-blue-950/20'
                          : 'border-[var(--rule)] bg-[var(--paper)] hover:border-[var(--cobalt)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-bold text-[var(--ink)]">{m.label}</span>
                        <AnimatePresence initial={false}>
                          {isSelected && (
                            <motion.span
                              initial={{ opacity: 0, scale: 0.7 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.7 }}
                              transition={SPRING_SNAPPY}
                              className="text-xs font-semibold text-[var(--cobalt)]"
                            >
                              Active
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </div>
                      <p className="mt-1 text-xs text-[var(--ink-muted)]">{m.description}</p>
                      <p className="mt-2 font-mono text-[11px] text-[var(--ink-muted)]">{m.id}</p>
                    </motion.button>
                  );
                })}
              </div>
            </div>
          ))}

          {/* User-Added Custom Providers */}
          {settings.customProviders.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-[var(--rule)]">
              <span className="text-xs font-semibold text-[var(--ink-muted)]">Custom Endpoints</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {settings.customProviders.map((cp: CustomProvider) => {
                  const isSelected = settings.providerId === 'custom' && settings.modelId === cp.modelId;
                  return (
                    <div
                      key={cp.id}
                      className={`rounded-xl border p-4 flex items-start justify-between gap-3 ${
                        isSelected
                          ? 'border-[var(--cobalt)] bg-blue-50/40 dark:bg-blue-950/20'
                          : 'border-[var(--rule)] bg-[var(--paper)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectModel('custom', cp.modelId)}
                        className="text-left flex-1 cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-display text-sm font-bold text-[var(--ink)]">{cp.label}</span>
                          {isSelected && <span className="text-xs font-semibold text-[var(--cobalt)]">Active</span>}
                        </div>
                        <p className="font-mono text-xs text-[var(--ink-muted)] mt-1">{cp.modelId}</p>
                        <p className="font-mono text-[11px] text-[var(--ink-muted)] truncate">{cp.baseUrl}</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCustom(cp.id)}
                        aria-label={`Remove ${cp.label}`}
                        className="p-1.5 text-[var(--ink-muted)] hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </motion.section>

      {/* Dual Decision & Pre-Flight Routing Engine */}
      <motion.section initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }} transition={{ duration: 0.45, ease: EASE_OUT }} className="rounded-xl panel-hard bg-[var(--surface)] p-6 space-y-4">
        <div className="border-b border-[var(--rule)] pb-3">
          <h2 className="font-display text-xl font-bold text-[var(--ink)]">Decision &amp; Routing Engine</h2>
          <p className="text-xs text-[var(--ink-muted)] mt-1">
            Select which calibrated decision classifier picks figure-library modules, study card gating, and mid-session checkpoints before generation.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {(
            [
              {
                id: 'auto' as DecisionEngineChoice,
                title: 'Auto (Best Available)',
                subtitle: 'Gemini Decisions first, falls back cleanly to TypeSafe JEV.',
                ready:
                  Boolean(serverConfig?.decisionEngines?.geminiDecisions) ||
                  Boolean(serverConfig?.decisionEngines?.typesafeJev),
              },
              {
                id: 'gemini' as DecisionEngineChoice,
                title: 'Gemini Decisions',
                subtitle: 'gemini-decision-1 calibrated noul/choice pre-flight router.',
                ready: Boolean(serverConfig?.decisionEngines?.geminiDecisions),
              },
              {
                id: 'jev' as DecisionEngineChoice,
                title: 'TypeSafe JEV',
                subtitle: 'jev-latest policy engine via api.typesafe.ai/v1/systemone.',
                ready: Boolean(serverConfig?.decisionEngines?.typesafeJev ?? serverConfig?.jev),
              },
            ] as const
          ).map((opt) => {
            const active = settings.decisionEngine === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({ ...settings, decisionEngine: opt.id })}
                className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--cobalt)] bg-blue-50/40 dark:bg-blue-950/20'
                    : 'border-[var(--rule)] bg-[var(--paper)] hover:border-[var(--cobalt)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-bold text-[var(--ink)]">{opt.title}</span>
                  {active && <span className="text-xs font-semibold text-[var(--cobalt)]">Active</span>}
                </div>
                <p className="mt-1 text-xs text-[var(--ink-muted)]">{opt.subtitle}</p>
                <p className="mt-2 text-[11px] font-mono text-[var(--ink-muted)]">
                  {opt.ready ? 'Ready on server' : opt.id === 'jev' ? 'Needs TYPESAFE_API_KEY' : 'Needs GEMINI_API_KEY'}
                </p>
              </button>
            );
          })}
        </div>
      </motion.section>

      {/* Defaults & Voice */}
      <motion.section initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }} transition={{ duration: 0.45, ease: EASE_OUT }} className="rounded-xl panel-hard bg-[var(--surface)] p-6 space-y-5">
        <h2 className="font-display text-xl font-bold text-[var(--ink)] border-b border-[var(--rule)] pb-3">
          Voice &amp; Lesson Defaults
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-1.5">
            <label htmlFor="set-tts" className="text-xs font-semibold text-[var(--ink-muted)]">
              Voice Engine
            </label>
            <select
              id="set-tts"
              value={settings.ttsProvider}
              onChange={(e) => onUpdateSettings({ ...settings, ttsProvider: e.target.value, ttsVoice: '' })}
              className="w-full rounded-lg border border-[var(--rule)] bg-[var(--paper)] px-3 py-2 text-sm text-[var(--ink)]"
            >
              <option value="browser">Browser Speech Synthesis (Built-in)</option>
              {(serverConfig?.tts || []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="set-voice" className="text-xs font-semibold text-[var(--ink-muted)]">
              Preferred Voice
            </label>
            <select
              id="set-voice"
              value={settings.ttsVoice}
              onChange={(e) => onUpdateSettings({ ...settings, ttsVoice: e.target.value })}
              className="w-full rounded-lg border border-[var(--rule)] bg-[var(--paper)] px-3 py-2 text-sm text-[var(--ink)]"
            >
              <option value="">Auto (match lesson language)</option>
              {settings.ttsProvider === 'browser'
                ? browserVoices.map((v) => (
                    <option key={v.name} value={v.name}>
                      {v.name} ({v.lang})
                    </option>
                  ))
                : (activeTts?.voices || []).map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="set-grade" className="text-xs font-semibold text-[var(--ink-muted)]">
              Default Grade Level
            </label>
            <select
              id="set-grade"
              value={settings.defaultGradeLevel}
              onChange={(e) =>
                onUpdateSettings({ ...settings, defaultGradeLevel: e.target.value as GradeLevel })
              }
              className="w-full rounded-lg border border-[var(--rule)] bg-[var(--paper)] px-3 py-2 text-sm text-[var(--ink)]"
            >
              <option value="elementary">Elementary (8–11)</option>
              <option value="high_school">High School</option>
              <option value="university">University / Deep</option>
              <option value="visual">Visual Intuition</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="set-lang" className="text-xs font-semibold text-[var(--ink-muted)]">
              Default Lesson Language
            </label>
            <select
              id="set-lang"
              value={settings.defaultLang}
              onChange={(e) => onUpdateSettings({ ...settings, defaultLang: e.target.value as LessonLang })}
              className="w-full rounded-lg border border-[var(--rule)] bg-[var(--paper)] px-3 py-2 text-sm text-[var(--ink)]"
            >
              <option value="en">English</option>
              <option value="hi">Hindi (हिन्दी)</option>
              <option value="ar">Arabic (العربية)</option>
              <option value="ur">Urdu (اردو)</option>
              <option value="es">Spanish (Español)</option>
              <option value="fr">French (Français)</option>
            </select>
          </div>
        </div>
      </motion.section>

      {/* Appearance & Accessibility */}
      <motion.section initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }} transition={{ duration: 0.45, ease: EASE_OUT }} className="rounded-xl panel-hard bg-[var(--surface)] p-6 space-y-5">
        <h2 className="font-display text-xl font-bold text-[var(--ink)] border-b border-[var(--rule)] pb-3">
          Appearance &amp; Accessibility
        </h2>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[var(--ink)]">Studio Theme</p>
            <p className="text-xs text-[var(--ink-muted)]">Warm paper light mode or obsidian dark slate (whiteboard stays crisp white).</p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--paper)] border border-[var(--rule)]">
            {(['light', 'dark', 'system'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onUpdateSettings({ ...settings, theme: mode })}
                className={`relative px-3 py-1.5 rounded-md text-xs font-medium capitalize cursor-pointer transition-colors ${
                  settings.theme === mode ? 'text-[var(--ink)]' : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {settings.theme === mode && (
                  <motion.span layoutId="seg-theme" className="absolute inset-0 rounded-md bg-[var(--surface)] shadow-sm" transition={SPRING_SNAPPY} />
                )}
                <span className="relative">{mode}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-[var(--rule)] pt-4">
          <div>
            <p className="text-sm font-semibold text-[var(--ink)]">Marker Pen Motion</p>
            <p className="text-xs text-[var(--ink-muted)]">Reduced skips stroke animation and displays completed scenes immediately.</p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--paper)] border border-[var(--rule)]">
            {([
              { id: 'system', label: 'System' },
              { id: 'reduce', label: 'Reduced' },
              { id: 'full', label: 'Full' },
            ] as const).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onUpdateSettings({ ...settings, motion: m.id })}
                className={`relative px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  settings.motion === m.id ? 'text-[var(--ink)]' : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {settings.motion === m.id && (
                  <motion.span layoutId="seg-motion" className="absolute inset-0 rounded-md bg-[var(--surface)] shadow-sm" transition={SPRING_SNAPPY} />
                )}
                <span className="relative">{m.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-[var(--rule)] pt-4">
          <div>
            <p className="text-sm font-semibold text-[var(--ink)]">Caption Size</p>
            <p className="text-xs text-[var(--ink-muted)]">Adjust spoken caption scale under the board.</p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--paper)] border border-[var(--rule)]">
            {[
              { val: 0.85, label: 'Small' },
              { val: 1, label: 'Medium' },
              { val: 1.3, label: 'Large' },
              { val: 1.6, label: 'Huge' },
            ].map((c) => (
              <button
                key={c.label}
                type="button"
                onClick={() => onUpdateSettings({ ...settings, captionScale: c.val })}
                className={`relative px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  settings.captionScale === c.val ? 'text-[var(--ink)]' : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {settings.captionScale === c.val && (
                  <motion.span layoutId="seg-caption" className="absolute inset-0 rounded-md bg-[var(--surface)] shadow-sm" transition={SPRING_SNAPPY} />
                )}
                <span className="relative">{c.label}</span>
              </button>
            ))}
          </div>
        </div>
      </motion.section>

      {/* Data */}
      <motion.section initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }} transition={{ duration: 0.45, ease: EASE_OUT }} className="rounded-xl panel-hard bg-[var(--surface)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-bold text-[var(--ink)]">Local Lesson Data</h2>
          <p className="text-xs text-[var(--ink-muted)]">
            {clearedNote ? 'All locally saved lessons have been removed.' : 'Remove all saved lessons and mastery progress from this browser.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            onClearLibrary();
            setClearedNote(true);
          }}
          className="rounded-lg border border-red-300 dark:border-red-900 px-4 py-2 text-xs font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer whitespace-nowrap shrink-0"
        >
          Clear Library
        </button>
      </motion.section>
    </div>
  );
};
