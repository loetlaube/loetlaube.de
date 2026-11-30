const STEP = 10;
const DIRECTIONS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export const LINK_PIN_ROWS = [20, 40, 60, 80];

const key = ({ x, y }) => `${x},${y}`;
const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const move = ({ x, y }, dx, dy) => ({ x: x + dx, y: y + dy });
const snap = (value) => Math.round(value / STEP) * STEP;

function pinsFor(part) {
  if (part.type === 'resistor' || part.type === 'capacitor') {
    const { x, y, vertical } = part;
    return [
      { x, y, dx: vertical ? 0 : -1, dy: vertical ? -1 : 0 },
      { x: x + (vertical ? 0 : 20), y: y + (vertical ? 20 : 0), dx: vertical ? 0 : 1, dy: vertical ? 1 : 0 },
    ];
  }
  const link = part.type === 'link';
  const lead = link ? 20 : 10;
  const rows = link ? LINK_PIN_ROWS : [10, 20, 30];
  return [-1, 1].flatMap((dx) => rows.map((row) => ({
    x: dx < 0 ? part.x - lead : part.x + part.width + lead,
    y: part.y + row,
    dx,
    dy: 0,
    navigation: link && dx === 1 && row === 60,
  })));
}

function footprint(part) {
  if (part.type === 'capacitor' || part.type === 'resistor') {
    return { x: part.x, y: part.y, width: part.vertical ? 0 : 20, height: part.vertical ? 20 : 0 };
  }
  return { x: part.x, y: part.y, width: part.width, height: part.height };
}

function cellsFor(part, pins) {
  const box = footprint(part);
  const cells = [];
  for (let x = box.x; x <= box.x + box.width; x += STEP) {
    for (let y = box.y; y <= box.y + box.height; y += STEP) cells.push({ x, y });
  }
  for (const pin of pins) {
    cells.push(pin, pin.escape);
    if (part.type === 'link') cells.push(move(pin, -pin.dx * STEP, 0));
  }
  return cells;
}

/** Lay signal tracks and ground fan-outs around the navigation traces. */
export function layoutCopper(width, height, fixedParts, navigation = [], populate = false) {
  const occupied = new Set();
  const navigationIds = new Set(navigation.map((trace) => trace.id));
  const inside = ({ x, y }) => x >= STEP && x <= width - STEP && y >= STEP && y <= height - STEP;
  const free = (point) => inside(point) && !occupied.has(key(point));

  for (const { points } of navigation) {
    for (let i = 1; i < points.length; i++) {
      const start = points[i - 1];
      const end = points[i];
      const steps = Math.ceil(distance(start, end) / (STEP / 2));
      for (let j = 0; j <= steps; j++) {
        const t = steps ? j / steps : 0;
        occupied.add(key({ x: snap(start.x + (end.x - start.x) * t), y: snap(start.y + (end.y - start.y) * t) }));
      }
    }
  }

  const parts = [];
  const partIds = new Set(fixedParts.map((part) => part.id));
  function decorationId(reference) {
    let id = reference;
    while (partIds.has(id)) id = `_${id}`;
    partIds.add(id);
    return id;
  }
  function place(part, fixed = false) {
    const pins = pinsFor(part).map((pin, index) => ({
      ...pin,
      id: `${part.id}:${index + 1}`,
      escape: move(pin, pin.dx * STEP, pin.dy * STEP),
      navigation: !!pin.navigation && navigationIds.has(part.id),
      used: !!pin.navigation && navigationIds.has(part.id),
    }));
    const cells = cellsFor(part, pins);
    if (!fixed && !cells.every(free)) return false;
    for (const cell of cells) occupied.add(key(cell));
    parts.push({ ...part, pins });
    return true;
  }
  for (const part of fixedParts) place(part, true);

  if (populate) {
    const columns = Math.max(1, Math.floor(width / 250));
    const rows = Math.ceil(height / 210);
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const x = snap((column + 0.5) * width / columns) - 30 + ((row + column) % 2 ? 10 : -10);
        const y = snap((row + 0.5) * height / rows) - 20;
        const reference = `U${fixedParts.length + row * columns + column + 1}`;
        const id = decorationId(reference);
        // Look for a free package footprint close to the centre of each patch.
        for (const [dx, dy] of offsets) {
          if (y + dy < 30) continue;
          if (place({ id, reference, type: 'ic', x: x + dx, y: y + dy, width: 60, height: 40 })) break;
        }
      }
    }

    for (const [index, part] of [...parts].entries()) {
      for (const side of [-1, 1]) {
        const vertical = (index + (side + 1) / 2) % 2 === 0;
        const candidates = [
          { x: side < 0 ? part.x - 50 : part.x + part.width + 50, y: part.y + 20 },
          { x: part.x + (side < 0 ? 10 : part.width - 30), y: part.y + (side < 0 ? -30 : part.height + 30) },
        ];
        const type = vertical ? 'capacitor' : 'resistor';
        const id = decorationId(`${vertical ? 'C' : 'R'}${index + 1}`);
        for (const point of candidates) {
          if (place({ ...point, id, type, vertical, neighbor: part.id })) break;
        }
      }
    }
  }

  function route(start, goal, limit) {
    const goalKey = key(goal);
    const queue = [{ ...start, steps: 0 }];
    const previous = new Map([[key(start), null]]);
    for (const point of queue) {
      if (key(point) === goalKey) {
        const path = [];
        for (let cell = point; cell; cell = previous.get(key(cell))) path.push({ x: cell.x, y: cell.y });
        return path.reverse();
      }
      for (const [dx, dy] of DIRECTIONS) {
        const next = move(point, dx * STEP, dy * STEP);
        const nextKey = key(next);
        if (previous.has(nextKey) || (nextKey !== goalKey && !free(next))) continue;
        if ((point.steps + 1) * STEP + distance(next, goal) > limit) continue;
        previous.set(nextKey, point);
        queue.push({ ...next, steps: point.steps + 1 });
      }
    }
    return null;
  }

  const traces = [];
  const vias = [];
  function addTrace(start, path, end) {
    for (const point of path) occupied.add(key(point));
    const points = [{ x: start.x, y: start.y }, ...path];
    if (end) points.push({ x: end.x, y: end.y });
    start.used = true;
    if (end) end.used = true;
    traces.push({ id: start.id, from: start.id, to: end?.id, points });
  }

  function connect(a, b, limit) {
    const candidates = a.pins.filter((pin) => !pin.used).flatMap((start) =>
      b.pins.filter((pin) => !pin.used).map((end) => ({ start, end, distance: distance(start.escape, end.escape) })),
    ).sort((a, b) => a.distance - b.distance);
    for (const { start, end, distance } of candidates) {
      if (distance > limit) break;
      const path = route(start.escape, end.escape, limit);
      if (!path) continue;
      addTrace(start, path, end);
      return true;
    }
    return false;
  }

  const chips = parts.filter((part) => part.type === 'link' || part.type === 'ic');
  for (const part of parts.filter((part) => part.type === 'resistor' || part.type === 'capacitor')) {
    const neighbors = [...chips].sort((a, b) => (a.id !== part.neighbor) - (b.id !== part.neighbor) || distance(part, a) - distance(part, b));
    if (neighbors.some((chip) => connect(chip, part, 160))) continue;
    // Leave room for copper when no chip can reach this footprint.
    if (populate) {
      for (const cell of cellsFor(part, part.pins)) occupied.delete(key(cell));
      parts.splice(parts.indexOf(part), 1);
    }
  }

  if (populate && width > 400) {
    // Give the larger boards longer signal runs between the navigation ICs.
    const links = chips.filter((part) => part.type === 'link');
    for (const [index, chip] of links.entries()) {
      if (index === 0) continue;
      const neighbors = links.slice(0, index).sort((a, b) => distance(chip, a) - distance(chip, b));
      const neighbor = neighbors.find((other) => connect(chip, other, 620));
      if (neighbor) connect(chip, neighbor, 620);
    }
  }

  for (const [index, chip] of chips.entries()) {
    const neighbors = chips.slice(index + 1).sort((a, b) => distance(chip, a) - distance(chip, b));
    const linked = neighbors.find((neighbor) => connect(chip, neighbor, populate ? 280 : 220));
    if (linked) connect(chip, linked, populate ? 280 : 220);
  }

  for (const [index, part] of parts.entries()) {
    for (const [number, pin] of part.pins.entries()) {
      if (pin.used) continue;
      const reach = 20 + ((index + number) % 4) * STEP;
      // Stagger the dogbones, with more room for visible parallel traces.
      const landings = [0, 20, -20, 40, -40].map((offset) => move(pin.escape, pin.dx * reach + pin.dy * offset, pin.dy * reach + pin.dx * offset));
      let path;
      for (const landing of landings) {
        if (!free(landing)) continue;
        path = route(pin.escape, landing, reach + 60);
        if (path) break;
      }
      path ??= [pin.escape];
      const landing = path.at(-1);
      const nearEdge = landing.x <= STEP || landing.x >= width - STEP || landing.y <= STEP || landing.y >= height - STEP;
      // Ground vias can share copper with the surface pour.
      const ground = !nearEdge && (part.type === 'capacitor' || (part.type === 'resistor' ? number === 1 : (index + number) % 2 === 0));
      vias.push({ ...landing, trace: pin.id, ground });
      addTrace(pin, path);
    }
  }

  return { width, height, parts, navigation, traces, vias };
}

const offsets = [];
for (let x = -70; x <= 70; x += STEP) {
  for (let y = -60; y <= 60; y += STEP) offsets.push([x, y]);
}
offsets.sort(([ax, ay], [bx, by]) => Math.abs(ax) + Math.abs(ay) - Math.abs(bx) - Math.abs(by));

export function layoutMargin(right) {
  const left = [
    [['resistor', 30, 40], ['ic', 30, 80], ['capacitor', 70, 150, true], ['ic', 40, 210]],
    [['resistor', 30, 40], ['capacitor', 30, 80, true], ['ic', 30, 140], ['resistor', 60, 230]],
  ];
  const opposite = [
    [['capacitor', 30, 40], ['ic', 40, 80], ['resistor', 90, 140, true], ['ic', 30, 210]],
    [['capacitor', 30, 40], ['resistor', 70, 80, true], ['ic', 40, 140], ['capacitor', 50, 230]],
  ];
  const groups = right ? [...opposite, ...left] : [...left, ...opposite];
  const references = { ic: 'U', resistor: 'R', capacitor: 'C' };
  const counts = { ic: right ? 6 : 0, resistor: right ? 5 : 0, capacitor: right ? 5 : 0 };
  return groups.map((group) => {
    const parts = group.map(([type, x, y, vertical]) => ({
      id: references[type] + ++counts[type],
      type, x, y, vertical,
      ...(type === 'ic' && { width: 30, height: 40 }),
    }));
    return layoutCopper(100, 300, parts);
  });
}

export function tracePath(points, chamfer = 5) {
  const coordinates = ({ x, y }) => `${x} ${y}`;
  if (!chamfer) return `M${points.map(coordinates).join('L')}`;
  const corners = points.filter((point, index) => {
    const before = points[index - 1];
    const after = points[index + 1];
    return !before || !after || !((before.x === point.x && after.x === point.x) || (before.y === point.y && after.y === point.y));
  });
  return corners.map((corner, index) => {
    if (index === 0) return `M${coordinates(corner)}`;
    if (index === corners.length - 1) return `L${coordinates(corner)}`;
    const before = corners[index - 1];
    const after = corners[index + 1];
    const inset = (point) => {
      const cut = Math.min(chamfer, distance(corner, point) / 2);
      return move(corner, Math.sign(point.x - corner.x) * cut, Math.sign(point.y - corner.y) * cut);
    };
    return `L${coordinates(inset(before))}L${coordinates(inset(after))}`;
  }).join('');
}
