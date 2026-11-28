import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildLesson } from './lesson.ts';
import { whiteboardGuide } from './guide.ts';
import { FIXTURES } from '../../widget/fixtures.ts';

const title = { t: 'text', text: 'Photosynthesis', at: 'title', size: 'xl' };

test('grid spans become coordinates and arrows between kept figures survive', () => {
  const { lesson, problems, unusable } = buildLesson({
    title: 'Photosynthesis',
    scenes: [
      { say: 'Light arrives.', draw: [title, { t: 'box', id: 'leaf', at: 'F3:H5', label: 'Leaf' }] },
      {
        say: 'It makes sugar.',
        clear: false,
        draw: [
          { t: 'box', id: 'sugar', at: 'J3:L5', label: 'Sugar' },
          { t: 'arrow', from: 'leaf', to: 'sugar' },
        ],
      },
    ],
  });
  assert.equal(unusable, false);
  assert.deepEqual(problems, []);
  assert.equal(lesson.scenes[1].draw.length, 2);
  assert.ok(Array.isArray(lesson.scenes[0].draw[1].at));
});

test('a dangling arrow is dropped and reported', () => {
  const { lesson, problems, unusable } = buildLesson({
    title: 'x',
    scenes: [{ say: 'a', draw: [title, { t: 'arrow', from: 'nothing', to: 'nowhere' }] }],
  });
  assert.equal(unusable, false);
  assert.equal(lesson.scenes[0].draw.length, 1);
  assert.match(problems[0], /scene 1, element 2/);
});

test('a lesson with nothing drawable is unusable', () => {
  const built = buildLesson({ title: 'x', scenes: [{ say: 'a', draw: [{ t: 'hologram' }] }] });
  assert.equal(built.unusable, true);
  assert.match(built.problems.join(' '), /unknown element type/);
});

test('unplaced figures are spread out instead of stacked', () => {
  const { lesson } = buildLesson({
    title: 'x',
    scenes: [{ say: 'a', draw: [{ t: 'box', label: 'One' }, { t: 'box', label: 'Two' }] }],
  });
  const [a, b] = lesson.scenes[0].draw.map((e) => (e.at as number[])[0]);
  assert.ok(Math.abs(a - b) > 3);
});

test('the guide covers the elements the engine draws', () => {
  const guide = whiteboardGuide();
  for (const t of ['"box"', '"flowchart"', '"array"', '"graph"', '"organic"', 'ICON NAMES']) assert.ok(guide.includes(t), t);
});

test('the five test topics keep every element', () => {
  for (const [name, args] of Object.entries(FIXTURES)) {
    const built = buildLesson(args);
    assert.deepEqual(built.problems, [], name);
    built.lesson.scenes.forEach((s, i) => assert.equal(s.draw.length, args.scenes[i].draw.length, `${name} scene ${i + 1}`));
  }
});
