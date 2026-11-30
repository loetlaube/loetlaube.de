import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BREAKPOINTS, GRID, layoutBoard } from '../src/lib/pcb-layout.mjs';
import { layoutMargin } from '../src/lib/pcb-copper.mjs';

const items = ['blog', 'projects', 'live', 'about'].map((id) => ({ id }));
function checkCopper(board, occupied = new Set()) {
  const pins = new Map(board.parts.flatMap((part) => part.pins.map((pin) => [pin.id, pin])));
  const connected = new Set();
  for (const part of board.parts.filter((part) => part.type === 'resistor' || part.type === 'capacitor')) {
    assert.ok(board.traces.some((trace) => part.pins.some((pin) => trace.to === pin.id)), `${part.id} should connect to an IC`);
  }
  const vias = new Map(board.vias.map((via) => [via.trace, via]));
  assert.ok(board.vias.some((via) => via.ground));
  assert.equal(vias.size, board.vias.length);
  assert.equal(vias.size, board.traces.filter((trace) => !trace.to).length);
  for (const trace of board.traces) {
    for (const [i, point] of trace.points.entries()) {
      assert.ok(point.x > 0 && point.x < board.width && point.y > 0 && point.y < board.height);
      const key = `${point.x},${point.y}`;
      assert.ok(!occupied.has(key), `traces collide at ${key}`);
      occupied.add(key);
      if (i > 0) {
        const previous = trace.points[i - 1];
        assert.equal(Math.abs(point.x - previous.x) + Math.abs(point.y - previous.y), 10);
      }
    }
    const start = pins.get(trace.from);
    assert.deepEqual(trace.points[0], { x: start.x, y: start.y });
    assert.ok(!connected.has(trace.from));
    connected.add(trace.from);
    const end = trace.to ? pins.get(trace.to) : vias.get(trace.id);
    assert.ok(end, `missing endpoint for ${trace.id}`);
    assert.deepEqual(trace.points.at(-1), { x: end.x, y: end.y });
    if (trace.to) {
      assert.ok(!connected.has(trace.to));
      connected.add(trace.to);
    }
  }
  assert.deepEqual(connected, new Set([...pins.values()].filter((pin) => !pin.navigation).map((pin) => pin.id)));
}

for (const breakpoint of BREAKPOINTS) {
  test(`${breakpoint.name}: deterministic layout, clear components and routed traces`, () => {
    const board = layoutBoard(items, breakpoint);
    assert.deepEqual(board, layoutBoard(items, breakpoint));
    for (const [i, chip] of board.components.entries()) {
      assert.ok(chip.x >= 0 && chip.y >= 0 && chip.x + chip.width <= board.width && chip.y + chip.height <= board.height);
      for (const other of board.components.slice(i + 1)) {
        assert.ok(chip.x + chip.width < other.x || other.x + other.width < chip.x || chip.y + chip.height < other.y || other.y + other.height < chip.y);
      }
    }
    const used = new Set();
    for (const trace of board.traces) {
      const end = trace.points.at(-1);
      assert.ok(end.x === 0 || end.y === 0 || end.x === board.width || end.y === board.height);
      for (const [i, point] of trace.points.entries()) {
        if (i > 0) {
          const prev = trace.points[i - 1];
          assert.ok((point.x === prev.x) !== (point.y === prev.y));
          assert.ok(Math.abs(point.x - prev.x) + Math.abs(point.y - prev.y) <= GRID * 2);
          const key = `${point.x},${point.y}`;
          assert.ok(!used.has(key), `traces collide at ${key}`);
          used.add(key);
          for (const chip of board.components) {
            assert.ok(point.x < chip.x || point.x > chip.x + chip.width || point.y < chip.y || point.y > chip.y + chip.height, `trace enters ${chip.id}`);
          }
        }
      }
    }
    const copper = board.copper;
    assert.ok(copper.parts.some((part) => part.type === 'ic'));
    assert.ok(copper.parts.some((part) => part.type === 'capacitor'));
    assert.ok(copper.parts.some((part) => part.type === 'resistor'));
    assert.ok(copper.traces.length > board.traces.length * 8);
    assert.ok(copper.traces.some((trace) => trace.to));
    for (const trace of board.traces) {
      // The detail router uses a finer grid than the navigation routes.
      for (const [i, point] of trace.points.entries()) {
        if (i === 0) continue;
        const previous = trace.points[i - 1];
        for (let step = 0; step < Math.abs(point.x - previous.x) + Math.abs(point.y - previous.y); step += 10) {
          used.add(`${previous.x + step * Math.sign(point.x - previous.x)},${previous.y + step * Math.sign(point.y - previous.y)}`);
        }
      }
    }
    checkCopper(copper, used);
  });
}
test('the four-link desktop board keeps one top exit', () => {
  const board = layoutBoard(items, BREAKPOINTS.find((size) => size.width === 1200));
  const topExits = board.traces.filter((trace) => trace.points.at(-1).y === 0);
  assert.equal(topExits.length, 1);
  const linkPins = new Set(board.copper.parts.filter((part) => part.type === 'link').flatMap((part) => part.pins.map((pin) => pin.id)));
  assert.ok(board.copper.traces.some((trace) => linkPins.has(trace.from) && linkPins.has(trace.to) && trace.points.length > 30));
});

test('rejects duplicate component IDs and layouts too narrow for components', () => {
  assert.throws(() => layoutBoard([{ id: 'x' }, { id: 'x' }], BREAKPOINTS[0]));
  assert.throws(() => layoutBoard(items, { width: 400, columns: 3 }));
});

test('both reading gutters have varied layouts with routed components', () => {
  const left = layoutMargin(false);
  const right = layoutMargin(true);
  assert.notDeepEqual(left, right);
  for (const panels of [left, right]) {
    for (const panel of panels) {
      assert.equal(panel.height, panels[0].height);
      checkCopper(panel);
    }
  }
});
