import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const ctx: { F?: any } = {};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(new URL('../../public/engine/figures.js', import.meta.url), 'utf8') + ';this.F=Figures', ctx);
const F = ctx.F;

test('graph ticks are round numbers and auto ranges reach them', () => {
  assert.deepEqual([...F.niceTicks(-1.5, 1.5)], [-1.5, -1, -0.5, 0, 0.5, 1, 1.5]);
  assert.deepEqual([...F.niceTicks(0, 7.3)], [0, 1, 2, 3, 4, 5, 6, 7]);
  const sin = F.graph({ fn: 'sin(x)', xrange: [-3, 3] });
  assert.deepEqual([...sin.yrange], [-1, 1]);
  assert.deepEqual([...sin.ticks.y], [-1, -0.5, 0, 0.5, 1]);
});

test('vectors make an equal-scale plane that contains every tip', () => {
  const g = F.graph({ vectors: [{ to: [0.8, 0.6] }, { to: [-0.6, 0.8] }] });
  assert.equal(g.equal, true);
  assert.ok(g.xrange[0] <= -0.6 && g.xrange[1] >= 0.8 && g.yrange[1] >= 0.8);
  assert.equal(F.graph({ fn: 'x^2' }).equal, false);
  assert.equal(F.graph({}), null);
});
