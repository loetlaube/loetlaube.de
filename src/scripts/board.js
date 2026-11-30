import { BREAKPOINTS, layoutBoard } from '../lib/pcb-layout.mjs';
import { homeComponents } from '../lib/home-board.mjs';

export function mountBoard(svg) {
  const listeners = new AbortController();
  const layouts = new Map(BREAKPOINTS.map((entry) => [entry.name, layoutBoard(homeComponents, entry, { copper: false })]));
  let current = layouts.get(BREAKPOINTS.at(-1).name);
  let animation;
  let activeBreakpoint = BREAKPOINTS.at(-1).name;
  const chips = new Map([...svg.querySelectorAll('[data-chip]')].map((node) => [node.dataset.chip, node]));
  const traces = new Map([...svg.querySelectorAll('[data-trace]')].map((node) => [node.dataset.trace, node]));
  const copper = [...svg.querySelectorAll('[data-copper]')];
  const extensions = new Map([...document.querySelectorAll('[data-extension]')].map((node) => [node.dataset.extension, node]));
  const mix = (a, b, t) => a + (b - a) * t;

  function showCopper(name, opacity = 1) {
    for (const layer of copper) {
      layer.setAttribute('visibility', layer.dataset.copper === name ? 'visible' : 'hidden');
      layer.style.opacity = opacity;
    }
  }

  function drawExtensions() {
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    for (const trace of current.traces) {
      const line = extensions.get(trace.id);
      if (!line) continue;
      const end = trace.points.at(-1);
      const point = new DOMPoint(end.x, end.y).matrixTransform(matrix);
      const target = { x: point.x, y: point.y };
      // Identify the exit side from the settled layout; it remains stable during camera motion.
      const settled = layouts.get(activeBreakpoint);
      const originalEnd = settled.traces.find((item) => item.id === trace.id).points.at(-1);
      // Even when the board is clipped, leave a pixel pointing outward
      // so the SVG end marker faces away from the viewport.
      if (originalEnd.x === 0) {
        target.x = 0;
        point.x = Math.max(point.x, 1);
      } else if (originalEnd.x === settled.width) {
        target.x = innerWidth;
        point.x = Math.min(point.x, target.x - 1);
      } else if (originalEnd.y === 0) {
        target.y = 0;
        point.y = Math.max(point.y, 1);
      } else {
        target.y = innerHeight;
        point.y = Math.min(point.y, target.y - 1);
      }
      line.setAttribute('x1', point.x); line.setAttribute('y1', point.y);
      line.setAttribute('x2', target.x); line.setAttribute('y2', target.y);
      line.style.strokeWidth = `${3 * Math.hypot(matrix.a, matrix.b)}px`;
    }
  }

  // Sample by distance so paths with different numbers of bends can morph smoothly.
  function sample(points, count = 80) {
    const distances = [0];
    for (let i = 1; i < points.length; i++) {
      distances.push(distances[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
    }
    return Array.from({ length: count }, (_, i) => {
      const distance = distances.at(-1) * i / (count - 1);
      let segment = 1;
      while (segment < distances.length - 1 && distances[segment] < distance) segment++;
      const length = distances[segment] - distances[segment - 1];
      const t = length ? (distance - distances[segment - 1]) / length : 0;
      return { x: mix(points[segment - 1].x, points[segment].x, t), y: mix(points[segment - 1].y, points[segment].y, t) };
    });
  }

  function draw(board) {
    svg.setAttribute('viewBox', `0 0 ${board.width} ${board.height}`);
    for (const chip of board.components) chips.get(chip.id).setAttribute('transform', `translate(${chip.x} ${chip.y})`);
    for (const trace of board.traces) traces.get(trace.id).setAttribute('points', trace.points.map(({ x, y }) => `${x},${y}`).join(' '));
    drawExtensions();
  }

  function resize() {
    const breakpoint = [...BREAKPOINTS].reverse().find((entry) => window.innerWidth >= entry.minWidth);
    if (breakpoint.name === activeBreakpoint) { drawExtensions(); return; }
    const fromName = activeBreakpoint;
    activeBreakpoint = breakpoint.name;
    const target = layouts.get(breakpoint.name);
    cancelAnimationFrame(animation);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      current = target;
      showCopper(activeBreakpoint);
      draw(current);
      return;
    }
    const from = current;
    const fromPaths = from.traces.map((trace) => sample(trace.points));
    const toPaths = target.traces.map((trace) => sample(trace.points));
    const start = performance.now();
    function frame(now) {
      const progress = Math.min((now - start) / 450, 1);
      const t = 1 - (1 - progress) ** 3;
      current = {
        width: mix(from.width, target.width, t),
        height: mix(from.height, target.height, t),
        components: target.components.map((chip, i) => ({ ...chip, x: mix(from.components[i].x, chip.x, t), y: mix(from.components[i].y, chip.y, t) })),
        traces: target.traces.map((trace, i) => ({ ...trace, points: toPaths[i].map((point, j) => ({ x: mix(fromPaths[i][j].x, point.x, t), y: mix(fromPaths[i][j].y, point.y, t) })) })),
      };
      // Keep each pour, footprint and secondary trace registered while the navigation artwork morphs.
      showCopper(progress < 0.15 ? fromName : activeBreakpoint, Math.max(0, 1 - progress / 0.15, (progress - 0.7) / 0.3));
      draw(current);
      if (progress < 1) animation = requestAnimationFrame(frame);
      else { current = target; showCopper(activeBreakpoint); draw(current); }
    }
    animation = requestAnimationFrame(frame);
  }
  window.addEventListener('resize', resize, { passive: true, signal: listeners.signal });
  window.addEventListener('scroll', drawExtensions, { passive: true, signal: listeners.signal });
  const initial = [...BREAKPOINTS].reverse().find((entry) => innerWidth >= entry.minWidth);
  activeBreakpoint = initial.name;
  current = layouts.get(initial.name);
  showCopper(initial.name);
  draw(current);
  return () => {
    listeners.abort();
    cancelAnimationFrame(animation);
  };
}
