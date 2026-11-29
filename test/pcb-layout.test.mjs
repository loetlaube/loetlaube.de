import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BREAKPOINTS, GRID, layoutBoard } from '../src/lib/pcb-layout.mjs';

const items = ['blog', 'projects', 'live', 'about'].map((id) => ({ id }));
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
    assert.ok(board.smallChips.length >= 1);
    assert.ok(board.auxiliaryTraces.some((trace) => trace.kind === 'connection'));
    assert.ok(board.auxiliaryTraces.some((trace) => trace.kind === 'local'));
    for (const trace of board.auxiliaryTraces) {
      for (const [i, point] of trace.points.entries()) {
        if (i === 0) continue;
        const previous = trace.points[i - 1];
        const dx = Math.sign(point.x - previous.x) * GRID;
        const dy = Math.sign(point.y - previous.y) * GRID;
        assert.ok((dx === 0) !== (dy === 0), 'trace segment must be orthogonal');
        for (let x = previous.x + dx, y = previous.y + dy; ; x += dx, y += dy) {
          const key = `${x},${y}`;
          assert.ok(!used.has(key), `auxiliary trace collides at ${key}`);
          used.add(key);
          const isConnectionPin = trace.kind === 'connection' && x === point.x && y === point.y && i === trace.points.length - 1;
          for (const chip of board.components) {
            assert.ok(isConnectionPin || x < chip.x || x > chip.x + chip.width || y < chip.y || y > chip.y + chip.height, `auxiliary trace enters ${chip.id}`);
          }
          if (x === point.x && y === point.y) break;
        }
      }
    }
    for (const chip of board.smallChips) {
      for (const other of board.components) assert.ok(chip.x + 60 < other.x || chip.x > other.x + other.width || chip.y + 40 < other.y || chip.y > other.y + other.height);
    }
    for (const detail of board.decorations) {
      assert.ok(detail.x >= GRID && detail.x + 40 < board.width && detail.y >= GRID && detail.y + GRID < board.height);
      for (const chip of board.components) {
        assert.ok(detail.x + 40 < chip.x || detail.x > chip.x + chip.width || detail.y + 10 < chip.y || detail.y - 10 > chip.y + chip.height);
      }
      for (const trace of board.traces) for (const point of trace.points) {
        assert.ok(point.x < detail.x - GRID || point.x > detail.x + 60 || point.y < detail.y - GRID || point.y > detail.y + GRID, `decoration intersects trace at ${point.x},${point.y}`);
      }
    }
  });
}
test('the four-link desktop board keeps one top exit', () => {
  const board = layoutBoard(items, BREAKPOINTS.find((size) => size.width === 1200));
  const topExits = board.traces.filter((trace) => trace.points.at(-1).y === 0);
  assert.equal(topExits.length, 1);
});

test('rejects duplicate component IDs and layouts too narrow for components', () => {
  assert.throws(() => layoutBoard([{ id: 'x' }, { id: 'x' }], BREAKPOINTS[0]));
  assert.throws(() => layoutBoard(items, { width: 400, columns: 3 }));
});
