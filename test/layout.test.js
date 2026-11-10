const test = require('node:test'), assert = require('node:assert/strict');
const {checkScene, nudgeScene} = require('../src/layout.js');
const el = (id, kind, bbox, extra = {}) => ({id, kind, bbox, ...extra});
const types = iss => iss.map(i => i.type);
const hline = (x0, x1, y, n = 41) => Array.from({length: n}, (_, i) => [x0 + (x1 - x0) * i / (n - 1), y]);

test('clean scene has no issues', () => {
  const s = [el('a', 'box', [100, 100, 300, 200]), el('b', 'box', [500, 100, 700, 200]), el('t', 'text', [300, 20, 660, 80], {fontSize: 46})];
  assert.deepEqual(checkScene(s), []);
});
test('overlap: two boxes, with area and minimum displacement', () => {
  const s = [el('a', 'box', [100, 100, 300, 200]), el('b', 'box', [250, 120, 450, 220])];
  const [i] = checkScene(s);
  assert.equal(i.type, 'overlap'); assert.equal(i.a, 'a'); assert.equal(i.b, 'b');
  assert.equal(i.area, 50 * 80);
  assert.equal(i.dy, 0); assert.ok(i.dx < 0 && Math.abs(i.dx) >= 50);   // the x overlap (50) is smaller than y (80)
});
test('overlap: text on text', () => {
  const s = [el('a', 'text', [100, 100, 300, 150], {fontSize: 34}), el('b', 'text', [150, 120, 350, 170], {fontSize: 34})];
  assert.deepEqual(types(checkScene(s)), ['overlap']);
});
test('out of bounds, with the move that brings it back', () => {
  const [i] = checkScene([el('a', 'box', [900, 100, 1000, 200])]);
  assert.equal(i.type, 'out-of-bounds'); assert.ok(i.dx < 0); assert.equal(i.dy, 0);
  const [j] = checkScene([el('b', 'box', [100, -20, 200, 60])]);
  assert.ok(j.dy > 0);
});
test('a label outside its shape counts toward the bounds', () => {
  const iss = checkScene([el('a', 'icon', [100, 440, 200, 520], {labelBox: [90, 520, 220, 575]})]);
  assert.deepEqual(types(iss), ['out-of-bounds']);
});
test('small text', () => {
  assert.deepEqual(types(checkScene([el('a', 'text', [100, 100, 200, 120], {fontSize: 14})])), ['small-text']);
  assert.deepEqual(checkScene([el('a', 'text', [100, 100, 200, 130], {fontSize: 26})]), []);
});
test('too close: centres almost the same without overlapping much', () => {
  const s = [el('a', 'circle', [100, 100, 130, 130]), el('b', 'circle', [132, 100, 162, 130])];
  assert.deepEqual(types(checkScene(s)), ['too-close']);
});

/* intentional overlaps are not flagged */
test('exempt: label inside its box or circle', () => {
  assert.deepEqual(checkScene([el('b', 'box', [100, 100, 300, 200]), el('t', 'text', [150, 130, 250, 170], {fontSize: 34})]), []);
  assert.deepEqual(checkScene([el('c', 'circle', [100, 100, 200, 200]), el('t', 'text', [120, 135, 180, 165], {fontSize: 34})]), []);
});
test('exempt: arrow endpoint touching a shape', () => {
  const s = [el('a', 'box', [100, 100, 300, 200]), el('b', 'box', [500, 100, 700, 200]), el('ar', 'arrow', [298, 148, 502, 152], {pts: hline(298, 502, 150)})];
  assert.deepEqual(checkScene(s), []);
});
test('exempt: arrow crossing a graph, and arrows crossing each other', () => {
  assert.deepEqual(checkScene([el('g', 'graph', [200, 100, 600, 400]), el('ar', 'arrow', [100, 250, 700, 250], {pts: hline(100, 700, 250)})]), []);
  const a1 = el('a1', 'arrow', [100, 100, 300, 300], {pts: [[100, 100], [200, 200], [300, 300]]}), a2 = el('a2', 'arrow', [100, 100, 300, 300], {pts: [[100, 300], [200, 200], [300, 100]]});
  assert.deepEqual(checkScene([a1, a2]), []);
});
test('exempt: container arrow (both ends inside one box)', () => {
  assert.deepEqual(checkScene([el('x', 'box', [100, 100, 500, 400]), el('ar', 'arrow', [150, 250, 450, 250], {pts: hline(150, 450, 250, 7)})]), []);
});
test('exempt: clear:false scene adding into empty space beside earlier elements', () => {
  const earlier = [el('a', 'box', [100, 100, 300, 200], {scene: 0})];
  assert.deepEqual(checkScene([el('n', 'box', [500, 100, 700, 200], {scene: 1})], {earlier}), []);
});
test('exempt: shape nested in another shape', () => {
  assert.deepEqual(checkScene([el('o', 'box', [100, 100, 500, 400]), el('i', 'circle', [200, 200, 300, 300])]), []);
});

/* real problems still caught */
test('a clear:false scene landing on an earlier element is flagged, against the new element', () => {
  const earlier = [el('a', 'box', [100, 100, 300, 200], {scene: 0})];
  const iss = checkScene([el('n', 'box', [250, 120, 450, 220], {scene: 1})], {earlier});
  assert.deepEqual(types(iss), ['overlap']); assert.equal(iss[0].a, 'n');
});
test('earlier elements are never reported against each other', () => {
  const earlier = [el('a', 'box', [100, 100, 300, 200]), el('b', 'box', [250, 120, 450, 220])];
  assert.deepEqual(checkScene([], {earlier}), []);
});
test('arrow through a third shape is flagged; a label sitting on a line is flagged', () => {
  assert.deepEqual(types(checkScene([el('x', 'box', [300, 200, 500, 300]), el('ar', 'arrow', [100, 250, 700, 250], {pts: hline(100, 700, 250)})])), ['overlap']);
  const t = el('t', 'text', [380, 235, 480, 265], {fontSize: 28});
  assert.deepEqual(types(checkScene([t, el('l', 'line', [100, 250, 700, 250], {pts: hline(100, 700, 250)})])), ['overlap']);
});

/* tier 1 */
test('nudge separates two boxes and does not mutate its input', () => {
  const s = [el('a', 'box', [100, 100, 300, 200]), el('b', 'box', [250, 120, 450, 220])];
  const r = nudgeScene(s);
  assert.deepEqual(r.issues, []); assert.equal(r.moves.length, 1); assert.equal(r.moves[0].id, 'a');
  assert.equal(s[0].bbox[0], 100);
});
test('nudge never pushes an element off the board', () => {
  const s = [el('a', 'box', [6, 100, 206, 200]), el('b', 'box', [150, 120, 350, 220])];
  const r = nudgeScene(s);
  for (const m of r.moves) assert.ok(m.dx > -1);
});

/* circles are curves, not their bounding boxes */
test('a label near a circle bounding-box corner but clear of the curve is fine', () => {
  const c = el('c', 'circle', [100, 100, 300, 300]), t = el('t', 'text', [100, 100, 150, 130], {fontSize: 28});   // sits in the empty corner
  assert.deepEqual(checkScene([c, t]), []);
});
test('a label that reaches the curve is flagged', () => {
  const c = el('c', 'circle', [100, 100, 300, 300]), t = el('t', 'text', [250, 180, 340, 210], {fontSize: 28});   // straddles the right edge
  assert.deepEqual(types(checkScene([c, t])), ['overlap']);
});
test('an arrow passing through a circle is flagged, one passing its corner is not', () => {
  const c = el('c', 'circle', [300, 200, 500, 400]);
  assert.deepEqual(types(checkScene([c, el('a', 'arrow', [100, 300, 700, 300], {pts: hline(100, 700, 300)})])), ['overlap']);
  const corner = Array.from({length: 41}, (_, i) => [310 + i * 4, 205 + 0]);   // runs along the top edge region inside the bbox corner but outside the curve
  assert.deepEqual(checkScene([c, el('a2', 'arrow', [310, 200, 470, 206], {pts: corner.slice(0, 5)})]), []);
});

test('a line that only grazes a label is not flagged; one crossing it is, with a sensible move', () => {
  const graze = el('t', 'text', [380, 249, 480, 279], {fontSize: 28});   // the line at y=250 touches the top edge only
  assert.deepEqual(checkScene([graze, el('l', 'line', [100, 250, 700, 250], {pts: [[100, 250], [390, 250]]})]), []);
  const t = el('t2', 'text', [380, 235, 480, 265], {fontSize: 28});
  const [i] = checkScene([t, el('l2', 'line', [100, 250, 700, 250], {pts: hline(100, 700, 250)})]);
  assert.equal(i.type, 'overlap'); assert.ok(Math.abs(i.dy) >= 14 && Math.abs(i.dy) <= 40, 'dy ' + i.dy);   // about half the label height, not 2 px
});

/* data structures: their bounding box is not a container */
test('a stack drawn over a tree is flagged, not treated as nested', () => {
  assert.deepEqual(types(checkScene([el('t', 'tree', [6, 264, 570, 536]), el('s', 'stack', [319, 272, 536, 462])])), ['overlap']);
});
test('text sitting on an array is flagged (it is not a label inside a box)', () => {
  assert.deepEqual(types(checkScene([el('a', 'array', [100, 100, 500, 200]), el('t', 'text', [200, 130, 300, 160], {fontSize: 28})])), ['overlap']);
});
test('two data structures side by side are fine', () => {
  assert.deepEqual(checkScene([el('a', 'array', [50, 100, 450, 200]), el('l', 'list', [500, 100, 900, 200])]), []);
});

const {frameScene} = require('../src/layout.js');
test('frameScene zooms a small drawing to fill the stage below the title', () => {
  const f = frameScene([
    {kind: 'text', title: true, bbox: [330, 40, 630, 100]},
    {kind: 'icon', bbox: [440, 240, 520, 320], labelBox: [450, 330, 510, 350]},
  ]);
  assert.ok(f && f.s >= 1.25 && f.s <= 1.6, JSON.stringify(f));
  assert.deepEqual(f.from, [480, 295]);
  assert.ok(f.to[1] > 128, 'stage starts below the title');
});
test('frameScene leaves full boards, text-only boards and data structures alone', () => {
  assert.equal(frameScene([{kind: 'box', bbox: [60, 120, 900, 520]}]), null);
  assert.equal(frameScene([{kind: 'text', bbox: [440, 240, 520, 280]}]), null);
  assert.equal(frameScene([{kind: 'array', bbox: [440, 240, 520, 280]}, {kind: 'icon', bbox: [100, 100, 140, 140]}]), null);
});
