import { layoutCopper } from './pcb-copper.mjs';

/** A small grid-based PCB layout engine. Coordinates are in board units. */
export const GRID = 20;
export const BREAKPOINTS = [
  { name: 'small', minWidth: 0, width: 400, columns: 1 },
  { name: 'medium', minWidth: 640, width: 800, columns: 2 },
  { name: 'large', minWidth: 1100, width: 1200, columns: 3 },
];

const CHIP_WIDTH = 200;
const CHIP_HEIGHT = 100;
const GAP_X = 100;
const GAP_Y = 120;
const MARGIN = 60;
// A top exit turns the camera through 180°. Prefer up to ten extra grid steps to avoid it.
const TOP_EXIT_PENALTY = 10;

/** Arrange components in a stable, staggered pattern with room for routing. */
export function layoutBoard(items, breakpoint, { copper = true } = {}) {
  if (!breakpoint || breakpoint.width < CHIP_WIDTH + MARGIN * 2 || breakpoint.columns < 1) {
    throw new Error('Invalid board breakpoint');
  }
  if (new Set(items.map((item) => item.id)).size !== items.length) {
    throw new Error('Component IDs must be unique');
  }
  const columns = Math.min(breakpoint.columns, Math.max(1, items.length));
  const usable = breakpoint.width - MARGIN * 2;
  if (columns * CHIP_WIDTH + (columns - 1) * GAP_X > usable) {
    throw new Error('Components do not fit at this breakpoint');
  }
  const columnStep = columns > 1 ? Math.floor((usable - CHIP_WIDTH) / (columns - 1) / GRID) * GRID : 0;
  const rows = Math.ceil(items.length / columns);
  const height = Math.max(440, MARGIN * 2 + rows * (CHIP_HEIGHT + GAP_Y));
  const components = items.map((item, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    return {
      ...item,
      x: columns === 1 ? Math.floor((breakpoint.width - CHIP_WIDTH) / 2 / GRID) * GRID + (row % 2 ? GRID : -GRID) : MARGIN + column * columnStep + (row % 2 ? (column === columns - 1 ? -GRID * 2 : GRID * 2) : 0),
      y: MARGIN + row * (CHIP_HEIGHT + GAP_Y) + [0, 60, 20][column % 3],
      width: CHIP_WIDTH,
      height: CHIP_HEIGHT,
    };
  });

  const occupied = new Set();
  const key = (x, y) => `${x},${y}`;
  // Reserve a clearance around each chip, leaving a single pin exit on its right.
  for (const chip of components) {
    for (let x = chip.x - GRID; x <= chip.x + chip.width + GRID; x += GRID) {
      for (let y = chip.y - GRID; y <= chip.y + chip.height + GRID; y += GRID) {
        occupied.add(key(x, y));
      }
    }
  }
  const traces = components.map((chip) => {
    const start = { x: chip.x + chip.width + GRID * 2, y: chip.y + CHIP_HEIGHT / 2 + GRID / 2 };
    // Pins are aligned to the routing grid even when the chip height has an odd grid count.
    start.y = Math.round(start.y / GRID) * GRID;
    const queue = [{ ...start, steps: 0 }];
    const previous = new Map([[key(start.x, start.y), null]]);
    let end;
    let bestCost = Infinity;
    for (let i = 0; i < queue.length; i++) {
      const current = queue[i];
      if (current.steps > bestCost) break;
      if (current.x === 0 || current.y === 0 || current.x === breakpoint.width || current.y === height) {
        const cost = current.steps + (current.y === 0 ? TOP_EXIT_PENALTY : 0);
        if (cost < bestCost || (cost === bestCost && current.y !== 0)) {
          end = current;
          bestCost = cost;
        }
        if (current.y !== 0) break;
        continue;
      }
      for (const [dx, dy] of [[GRID, 0], [0, GRID], [0, -GRID], [-GRID, 0]]) {
        const next = { x: current.x + dx, y: current.y + dy };
        const nextKey = key(next.x, next.y);
        if (next.x < 0 || next.y < 0 || next.x > breakpoint.width || next.y > height || occupied.has(nextKey) || previous.has(nextKey)) continue;
        previous.set(nextKey, current);
        queue.push({ ...next, steps: current.steps + 1 });
      }
    }
    if (!end) throw new Error(`Unable to route component ${chip.id}`);
    const points = [];
    for (let point = end; point; point = previous.get(key(point.x, point.y))) points.push({ x: point.x, y: point.y });
    points.reverse();
    points.unshift({ x: chip.x + chip.width, y: start.y });
    for (const point of points.slice(1)) occupied.add(key(point.x, point.y));
    return { id: chip.id, points };
  });
  const width = breakpoint.width;
  return {
    width, height, components, traces,
    ...(copper && { copper: layoutCopper(width, height, components.map((chip) => ({ ...chip, type: 'link' })), traces, true) }),
  };
}
