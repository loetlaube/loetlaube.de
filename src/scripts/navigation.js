import { mountBoard } from './board.js';
import { mountSection } from './section.js';
import { mountTools } from './tools.js';

let unmount;
function mountSurface() {
  unmount?.();
  const board = document.querySelector('[data-board]');
  const section = document.querySelector('.section-board');
  unmount = board ? mountBoard(board) : section && mountSection(section);
}
mountSurface();
document.addEventListener('astro:after-swap', mountSurface);
document.addEventListener('astro:page-load', mountTools);

function matchingLink(root, selector, url) {
  const pagePath = (pathname) => pathname.replace(/\/$/, '');
  return [...root.querySelectorAll(selector)].find((link) =>
    pagePath(new URL(link.getAttribute('href'), url.origin).pathname) === pagePath(url.pathname));
}

// All geometry is in viewport pixels relative to the camera centre.
function centered(x, y) {
  return { x: x - innerWidth / 2, y: y - innerHeight / 2 };
}

function entryPin(link) {
  const rect = link.getBoundingClientRect();
  return { x: rect.right, y: rect.top + 26, bus: Math.min(innerWidth - 4, rect.right + 16) };
}

function departure(link) {
  if (link.dataset.destination) {
    const line = document.querySelector(`[data-extension="${link.dataset.destination}"]`);
    const x = line.x2.baseVal.value;
    const y = line.y2.baseVal.value;
    return { point: centered(x, y), turn: y === 0 && x !== 0 && x !== innerWidth ? Math.PI : 0 };
  }
  return { point: centered(entryPin(link).bus, innerHeight), turn: 0 };
}

function entrance() {
  const wire = document.querySelector('.landing-trace');
  const start = wire.querySelector('polyline').points.getItem(0);
  const edge = wire.dataset.side;
  return { point: centered(edge === 'right' ? innerWidth : start.x, edge === 'top' ? 0 : start.y), side: edge };
}

function rotate(point, angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return { x: point.x * c - point.y * s, y: point.x * s + point.y * c };
}

// Move the child one bridge length past the parent edge. The landing
// marker spans this gap, and unused vias fit between the two viewports.
function cameraStyles({ point, turn }, entry, returning) {
  const gap = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--board-gap'));
  const outward = rotate({
    x: entry.side === 'left' ? -gap : entry.side === 'right' ? gap : 0,
    y: entry.side === 'top' ? -gap : 0,
  }, turn);
  const port = rotate(entry.point, turn);
  const destination = { x: point.x - port.x - outward.x, y: point.y - port.y - outward.y };
  const homeFrames = [], destinationFrames = [];
  for (let i = 0; i <= 48; i++) {
    const time = returning ? 1 - i / 48 : i / 48;
    const t = time * time * (3 - 2 * time);
    const angle = -turn * t;
    // Pass through the middle of the bridge halfway through travel.
    const bend = 4 * t * (1 - t);
    const camera = {
      x: destination.x * t + (point.x - outward.x / 2 - destination.x / 2) * bend,
      y: destination.y * t + (point.y - outward.y / 2 - destination.y / 2) * bend,
    };
    function frame(origin, orientation) {
      const offset = rotate({ x: origin.x - camera.x, y: origin.y - camera.y }, angle);
      return `${i / 48 * 100}% { transform: translate(${offset.x.toFixed(2)}px, ${offset.y.toFixed(2)}px) rotate(${angle + orientation}rad) }`;
    }
    homeFrames.push(frame({ x: 0, y: 0 }, 0));
    destinationFrames.push(frame(destination, turn));
  }
  const duration = turn ? 1100 : 800;
  function animate(snapshot, board) {
    return ['root', 'board']
      .map((name) => `::view-transition-${snapshot}(${name})`).join(', ')
      + ` { animation: pcb-${board} ${duration}ms linear both; }`;
  }
  return `@keyframes pcb-parent { ${homeFrames.join('\n')} }
    @keyframes pcb-child { ${destinationFrames.join('\n')} }
    ${animate('old', returning ? 'child' : 'parent')}
    ${animate('new', returning ? 'parent' : 'child')}`;
}

const links = '[data-destination], a.entry';
function lightRoute(link) {
  const nodes = [link];
  let wire;
  if (link.dataset.destination) {
    const id = link.dataset.destination;
    nodes.push(document.querySelector(`[data-trace="${id}"]`), document.querySelector(`[data-extension="${id}"]`));
  } else if (link.matches('.entry')) {
    const { x, y, bus } = entryPin(link);
    wire = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    wire.classList.add('trace-extensions', 'entry-route');
    wire.setAttribute('aria-hidden', 'true');
    const line = document.createElementNS(wire.namespaceURI, 'polyline');
    line.setAttribute('points', `${x},${y} ${bus - 6},${y} ${bus},${y + 6} ${bus},${innerHeight}`);
    wire.append(line);
    link.closest('.board-surface').append(wire);
  }
  nodes.forEach((node) => node.classList.add('is-selected'));
  return () => {
    nodes.forEach((node) => node.classList.remove('is-selected'));
    wire?.remove();
  };
}

function captureBoard(role) {
  const body = document.body;
  const content = body.querySelector('.board-content');
  const offset = window.scrollY;
  body.style.setProperty('--page-height', document.documentElement.scrollHeight + 'px');
  body.dataset.camera = role;
  content.scrollTop = offset;
  return () => {
    delete body.dataset.camera;
    body.style.removeProperty('--page-height');
  };
}

document.addEventListener('astro:before-preparation', (event) => {
  document.querySelector('.tools[open]')?.close();
  const link = matchingLink(document, links, event.to);
  if (link) event.signal.addEventListener('abort', lightRoute(link), { once: true });
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.addEventListener('astro:after-preparation', () => {
    if (!link && !matchingLink(event.newDocument, links, event.from)) return;
    const body = document.body;
    const releaseBoard = captureBoard(link ? 'parent' : 'child');
    const landing = !link && body.querySelector('.landing-trace');
    if (landing) landing.classList.add('is-selected');
    event.signal.addEventListener('abort', () => {
      releaseBoard();
      if (landing) landing.classList.remove('is-selected');
    }, { once: true });
  }, { once: true, signal: event.signal });
});

document.addEventListener('astro:before-swap', (event) => {
  const theme = document.documentElement.dataset.theme;
  if (theme) event.newDocument.documentElement.dataset.theme = theme;
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const outgoing = matchingLink(document, links, event.to);
  const returning = !outgoing && !!matchingLink(event.newDocument, links, event.from);
  if (!outgoing && !returning) return;
  const exit = outgoing && departure(outgoing);
  const entry = returning && entrance();
  document.addEventListener('astro:after-swap', () => {
    const style = document.createElement('style');
    const parentLink = returning && matchingLink(document, links, event.from);
    const from = exit || departure(parentLink);
    const release = returning ? lightRoute(parentLink) : lightRoute(document.querySelector('.landing-trace'));
    const releaseBoard = captureBoard(returning ? 'parent' : 'child');
    style.textContent = cameraStyles(from, entry || entrance(), returning);
    document.head.append(style);
    event.viewTransition.finished.finally(() => {
      releaseBoard();
      release();
      style.remove();
    });
  }, { once: true });
});
