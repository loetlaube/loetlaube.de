// The first pad belongs to the reading area. Its position only depends on
// the heading, so adding entries or paragraphs never moves the landing.
import { BREAKPOINTS, layoutBoard } from '../lib/pcb-layout.mjs';
import { homeComponents } from '../lib/home-board.mjs';

const layouts = new Map();
function entranceSide(section) {
  const breakpoint = BREAKPOINTS.findLast((entry) => innerWidth >= entry.minWidth);
  if (!layouts.has(breakpoint)) layouts.set(breakpoint, layoutBoard(homeComponents, breakpoint, { copper: false }));
  const layout = layouts.get(breakpoint);
  const trace = layout.traces.find((item) => item.id === section);
  const end = trace?.points.at(-1);
  if (end?.x === layout.width) return 'left';
  if (end?.x === 0) return 'right';
  return 'top';
}

export function mountSection(section) {
  const ns = 'http://www.w3.org/2000/svg';
  const wire = document.createElementNS(ns, 'svg');
  wire.classList.add('landing-trace');
  wire.setAttribute('aria-hidden', 'true');
  const line = document.createElementNS(ns, 'polyline');
  const pad = document.createElementNS(ns, 'circle');
  pad.setAttribute('r', '4');
  wire.append(line, pad);
  section.closest('.board-surface').prepend(wire);
  const trace = section.querySelector('[data-trace="imprint"]');
  const extension = section.querySelector('[data-extension="imprint"]');
  function extendTrace() {
    const matrix = trace.getScreenCTM();
    const end = trace.points.getItem(trace.points.numberOfItems - 1).matrixTransform(matrix);
    extension.setAttribute('x1', end.x);
    extension.setAttribute('x2', end.x);
    extension.setAttribute('y1', Math.min(end.y, innerHeight - 1));
    extension.setAttribute('y2', innerHeight);
    extension.style.strokeWidth = `${3 * matrix.a}px`;
  }
  function draw() {
    if (trace) extendTrace();
    const box = section.querySelector('.section-content').getBoundingClientRect();
    const side = section.dataset.article ? 'top' : entranceSide(section.dataset.section);
    const right = side === 'right';
    const x = side === 'top' ? box.left + 42 : right ? box.right : box.left;
    const y = box.top + (side === 'top' ? 0 : 52);
    const edge = right ? document.documentElement.clientWidth : 0;
    const bend = right ? -12 : 12;
    const points = side === 'top'
      ? [[x + 16, -scrollY], [x + 16, y - 36], [x, y - 20], [x, y]]
      : [[edge, y - 12], [x - 2 * bend, y - 12], [x - bend, y], [x, y]];
    wire.dataset.side = side;
    line.setAttribute('points', points.map((p) => p.join(',')).join(' '));
    pad.setAttribute('cx', x);
    pad.setAttribute('cy', y);
  }
  draw();
  const observer = new ResizeObserver(draw);
  observer.observe(section);
  if (trace) {
    observer.observe(section.querySelector('.section-content'));
  }
  window.addEventListener('scroll', draw, { passive: true });
  window.addEventListener('resize', draw);
  return () => {
    observer.disconnect();
    window.removeEventListener('scroll', draw);
    window.removeEventListener('resize', draw);
  };
}
