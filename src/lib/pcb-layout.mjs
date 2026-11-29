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
export function layoutBoard(items, breakpoint) {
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
  // Route between spare left-hand pins, without crossing existing traces.
  function route(start, goal) {
    if (occupied.has(key(start.x, start.y)) || occupied.has(key(goal.x, goal.y))) return null;
    const queue = [start];
    const previous = new Map([[key(start.x, start.y), null]]);
    let end;
    for (let i = 0; i < queue.length; i++) {
      const current = queue[i];
      if (current.x === goal.x && current.y === goal.y) { end = current; break; }
      for (const [dx, dy] of [[GRID, 0], [0, GRID], [0, -GRID], [-GRID, 0]]) {
        const next = { x: current.x + dx, y: current.y + dy };
        const nextKey = key(next.x, next.y);
        if (next.x < GRID || next.y < GRID || next.x > breakpoint.width - GRID || next.y > height - GRID || occupied.has(nextKey) || previous.has(nextKey)) continue;
        previous.set(nextKey, current);
        queue.push(next);
      }
    }
    if (!end) return null;
    const result = [];
    for (let point = end; point; point = previous.get(key(point.x, point.y))) result.push(point);
    return result.reverse();
  }
  const auxiliaryTraces = [];
  for (let i = 0; i + 1 < components.length; i += 2) {
    const a = components[i];
    const b = components[i + 1];
    const start = { x: a.x - GRID * 2, y: a.y + GRID * 2 };
    const end = { x: b.x - GRID * 2, y: b.y + GRID * 2 };
    const path = route(start, end);
    if (!path) continue;
    for (const point of path) occupied.add(key(point.x, point.y));
    auxiliaryTraces.push({ id: `connection${i}`, kind: 'connection', points: [{ x: a.x, y: start.y }, ...path, { x: b.x, y: end.y }] });
  }
  // Place small passive components in free routing cells, deterministically.
  const decorations = [];
  const candidates = [];
  for (let y = GRID * 2; y < height - GRID * 2; y += GRID * 2) {
    for (let x = GRID * 2; x < breakpoint.width - GRID * 3; x += GRID * 3) {
      candidates.push({ x, y });
    }
  }
  // Spread the scan over the board rather than filling one corner first.
  const ranked = candidates.map((point, i) => {
    let rank = Math.imul(i + 1, 0x9e3779b1);
    rank = Math.imul(rank ^ (rank >>> 16), 0x85ebca6b);
    return { ...point, rank: (rank ^ (rank >>> 13)) >>> 0 };
  }).sort((a, b) => breakpoint.columns === 1 ? a.y - b.y || a.rank - b.rank : a.rank - b.rank);
  const smallChips = [];
  for (const point of ranked) {
    if (point.x + GRID * 5 >= breakpoint.width || point.y + GRID * 3 >= height) continue;
    const cells = [];
    for (let dx = -GRID; dx <= GRID * 4; dx += GRID) for (let dy = 0; dy <= GRID * 2; dy += GRID) cells.push(key(point.x + dx, point.y + dy));
    const start = { x: point.x + GRID * 5, y: point.y + GRID };
    if (cells.some((cell) => occupied.has(cell)) || occupied.has(key(start.x, start.y))) continue;
    const destinations = ranked.filter((candidate) => {
      const distance = Math.abs(candidate.x - start.x) + Math.abs(candidate.y - start.y);
      return distance >= GRID * 5 && distance <= GRID * 12 && !occupied.has(key(candidate.x, candidate.y)) && !cells.includes(key(candidate.x, candidate.y));
    });
    for (const cell of cells) occupied.add(cell);
    let path;
    for (const destination of destinations) { path = route(start, destination); if (path) break; }
    if (!path) { for (const cell of cells) occupied.delete(cell); continue; }
    for (const cell of path) occupied.add(key(cell.x, cell.y));
    const id = `small${smallChips.length}`;
    smallChips.push({ id, x: point.x, y: point.y });
    auxiliaryTraces.push({ id, kind: 'local', points: [{ x: point.x + GRID * 3, y: start.y }, ...path] });
    if (smallChips.length === 3) break;
  }
  for (const point of ranked) {
    const cells = [];
    for (let dx = -GRID; dx <= GRID * 3; dx += GRID) for (let dy = -GRID; dy <= GRID; dy += GRID) cells.push(key(point.x + dx, point.y + dy));
    if (cells.some((cell) => occupied.has(cell))) continue;
    for (const cell of cells) occupied.add(cell);
    decorations.push({ id: `d${decorations.length}`, x: point.x, y: point.y, kind: decorations.length % 3 === 0 ? 'via' : 'resistor' });
    if (decorations.length === 8) break;
  }
  return { width: breakpoint.width, height, components, traces, auxiliaryTraces, smallChips, decorations };
}
