import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getEngine } from './engineBridge.ts';

test('repairGeometry fixes a crowded overlap locally', () => {
  const draw = [
    { t: 'box', id: 'a', at: [6, 3.5], w: 4, h: 3, label: 'A' },
    { t: 'box', id: 'b', at: [6, 3.5], w: 4, h: 3, label: 'B' },
  ];
  const r = getEngine().Layout.repairGeometry(draw as never, 'free', []);
  assert.equal(r.remainingErrors.length, 0);
});
