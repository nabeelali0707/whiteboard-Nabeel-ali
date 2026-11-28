// Turns the scenes a chat model wrote into a lesson that is safe to draw: every scene goes through the
// same lint and layout repair the website uses. No model calls here.
import { repairSceneWithEngine, type SceneElement, type SceneRecord } from '../engineBridge.ts';

export type Lesson = { title: string; lang: string; scenes: SceneRecord[] };

export type BuiltLesson = {
  lesson: Lesson;
  /** What had to be dropped, in words the model can act on. */
  problems: string[];
  /** True when too much was lost to show: the model should fix the scenes and call again. */
  unusable: boolean;
};

const MAX_SCENES = 10;
const POINTERS = new Set(['arrow', 'line', 'highlight', 'erase', 'animate', 'zoom', 'move', 'arrayState', 'graphSecant', 'tag', 'bubble']);

/** A scene with unplaced figures and no layout would stack them all in the middle of the board. */
function withLayout(scene: Record<string, unknown>): Record<string, unknown> {
  if (scene.layout || !Array.isArray(scene.draw)) return scene;
  const unplaced = (scene.draw as SceneElement[]).filter((e) => e && !e.at && !POINTERS.has(e.t));
  return unplaced.length > 1 ? { ...scene, layout: 'row' } : scene;
}

/** `from`: scenes before it are already on screen, so only later ones are reported or judged. */
export function buildLesson(
  input: { title: string; lang?: string; scenes: Array<Record<string, unknown>> },
  { from = 0, max = MAX_SCENES }: { from?: number; max?: number } = {}
): BuiltLesson {
  const scenes: SceneRecord[] = [];
  const problems: string[] = [];
  let known = new Map<string, Set<string> | null>();
  let prior: SceneElement[] = [];
  let emptied = 0;

  input.scenes.slice(0, max).forEach((raw, i) => {
    const checked = repairSceneWithEngine({
      rawScene: withLayout(raw),
      isFirst: i === 0,
      knownBefore: known,
      priorDraws: prior,
    });
    known = checked.knownAfter;
    prior = checked.nextPriorDraws;
    // quizzes are not part of the in-chat player yet, so don't carry them or their pauses
    const { checkpoint, stopAfter, inserted, ...scene } = checked.scene;
    scenes.push(scene);

    if (i < from) return;
    for (const err of checked.lintErrors) problems.push(`scene ${i + 1}, ${err}`);
    if (Array.isArray(raw.draw) && raw.draw.length && !scene.draw.length) emptied++;
  });

  const added = scenes.slice(from);
  const drawn = added.reduce((n, s) => n + s.draw.length, 0);
  return {
    lesson: { title: input.title.trim().slice(0, 80) || 'Whiteboard lesson', lang: input.lang || 'en', scenes },
    problems: problems.slice(0, 12),
    unusable: drawn === 0 || emptied > added.length / 3,
  };
}
