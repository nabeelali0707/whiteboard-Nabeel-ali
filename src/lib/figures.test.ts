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

test('fn knows pi, e and ln', () => {
  assert.ok(Math.abs(F.parseFn('sin(pi*x)')(0.5) - 1) < 1e-12);
  assert.ok(Math.abs(F.parseFn('ln(e*x)')(1) - 1) < 1e-12);
  assert.equal(F.parseFn('exp(1)')(0), Math.E);
});

test('turtle programs run here and come out exact and fitted', () => {
  const sq = F.compile({ t: 'turtle', program: [['repeat', 4, [['fd', 10], ['rt', 90]]]] });
  assert.equal(sq.parts.length, 1);
  assert.deepEqual([...sq.bounds].map(Math.round), [6, 6, 94, 94]);   // a closed square, centred and scaled to fit
  const hex = F.compile({ t: 'turtle', program: [['name', 'edge'], ['repeat', 6, [['fd', 5], ['lt', 60]]], ['text', 'hex']] });
  assert.ok(hex.anchors.edge && hex.parts.some((p: any) => p.s === 'text'));
  const spiral = F.compile({ t: 'turtle', program: [['repeat', 360, [['repeat', 360, [['fd', 1], ['rt', 1]]]]]] });
  assert.ok(spiral && spiral.parts.length <= 41);   // runaway loops stop at the op budget
  const flower = F.compile({ t: 'turtle', program: [['repeat', 8, [['name', 'petal'], ['arc', 40, 60], ['lt', 120], ['arc', 40, 60], ['lt', 120], ['rt', 45]]]] });
  assert.equal(flower.dropped, 0);
  assert.ok(flower.anchors.petal && flower.anchors.petal8);
  assert.deepEqual([...flower.bounds].map(Math.round), [6, 6, 94, 94]);   // symmetric around its centre
  assert.equal(F.compile({ t: 'turtle', program: 'alert(1)' }), null);
});

test('lint warns (never errors) when a spoken key term is not on the board', () => {
  const c: { L?: any } = {};
  vm.createContext(c);
  const rd = (f: string) => fs.readFileSync(new URL(`../../public/engine/${f}`, import.meta.url), 'utf8');
  vm.runInContext(rd('figures.js') + ';' + rd('lint.js') + ';this.L=Lint', c);
  const sc = { say: 'The commutator flips the current. बिजली भी देखें', draw: [{ t: 'text', text: 'Current flows', at: 'title' }] };
  const r = c.L.lintScene(sc, new Map(), ['commutator', 'current', 'बिजली']);
  const u = r.issues.filter((i: any) => i.code === 'uncovered_term');
  assert.deepEqual([...u.map((i: any) => i.sev)], ['warn', 'warn']);
  assert.equal(c.L.errors(r).length, 0);
  assert.equal(c.L.lintScene({ ...sc, say: 'nothing' }, new Map(), ['commutator']).issues.length, 0);
});
