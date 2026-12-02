import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cueStarts } from './cues.ts';

test('cued elements start at their phrase; uncued share the narration; never backwards', () => {
  const say = 'Sunlight hits the air. Short blue waves scatter the most, so the sky looks blue.';
  const at = (p: string) => say.toLowerCase().indexOf(p);
  assert.deepEqual(cueStarts(say, [{ cue: 'Sunlight' }, { cue: 'blue waves' }, { cue: 'sky looks' }]), [0, at('blue waves'), at('sky looks')]);
  assert.deepEqual(cueStarts(say, [{}, {}]), [0, Math.round(say.length / 2)]);
  const back = cueStarts(say, [{ cue: 'sky looks' }, { cue: 'Sunlight' }]);
  assert.equal(back[1], back[0]);
  assert.deepEqual(cueStarts(say, [{ cue: 'not in text' }]), [0]);
});
