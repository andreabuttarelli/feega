import { mount, unmount } from 'svelte';
import './diagrams.css';
import DiagramBar from './DiagramBar.svelte';
import DiagramZoom from './DiagramZoom.svelte';
import { draw, drawnBefore, type Drawn } from './diagram-draw';
import { STATE_LOOKS, statesIn } from './diagram-states';
import { NODE, labelOf, nodesOf } from './diagram-svg';
import { pathsIn, targetOf, type Known, type Target } from './diagram-targets';

export type DiagramDeps = Known & { askFiles: (paths: string[]) => void; open: (target: Target) => void; failed: (error: string | null) => void };

const PENDING = '.code[data-lang="mermaid"]:not([data-open]):not([data-diagram]):not([data-diagram-error]):not([inert] *)';
const LINKED = 'data-linked';

const pendingIn = (roots: Iterable<Element>): HTMLElement[] => {
  const found = new Set<HTMLElement>();
  for (const root of roots) {
    root.matches(PENDING) && found.add(root as HTMLElement);
    root.querySelectorAll<HTMLElement>(PENDING).forEach((block) => found.add(block));
  }

  return [...found];
};

const element = (tag: string, className: string, text?: string): HTMLElement => {
  const made = document.createElement(tag);
  made.className = className;
  text !== undefined && (made.textContent = text);

  return made;
};

function legendOf(figure: HTMLElement): HTMLElement | null {
  const states = statesIn(figure);
  if (!states.length) {
    return null;
  }
  const legend = element('div', 'diagram-legend');
  for (const state of states) {
    const { word, stroke, dash, width } = STATE_LOOKS[state];
    const key = element('span', 'diagram-key');
    const swatch = element('i', 'diagram-swatch');
    swatch.style.border = `${width}px ${dash === 'none' ? 'solid' : 'dashed'} ${stroke}`;
    key.append(swatch, word);
    legend.append(key);
  }

  return legend;
}

export function diagrams(node: HTMLElement, deps: DiagramDeps) {
  const mounted = new Map<HTMLElement, () => void>();
  const broken = new Map<HTMLElement, string>();

  const targetAt = (event: Event): { target: Target | null; node: Element } | null => {
    const hit = (event.target as Element).closest(NODE);

    return hit ? { node: hit, target: targetOf(labelOf(hit), deps) } : null;
  };

  const click = (event: MouseEvent) => {
    const found = targetAt(event);
    found?.target && deps.open(found.target);
  };

  const hover = (event: Event) => {
    const found = targetAt(event);
    found && (found.target ? found.node.setAttribute(LINKED, '') : found.node.removeAttribute(LINKED));
  };

  const zoom = (svg: string) => {
    const open = mount(DiagramZoom, { target: document.body, props: { svg, onclose: () => void unmount(open), onclick: click } });
  };

  const report = () => deps.failed([...broken.values()][0] ?? null);

  const sweep = () => {
    for (const [block, drop] of mounted) {
      block.isConnected || (drop(), mounted.delete(block));
    }
    for (const block of [...broken.keys()]) {
      block.isConnected || broken.delete(block);
    }
    report();
  };

  const fail = (block: HTMLElement, error: string) => {
    block.setAttribute('data-diagram-error', '');
    const line = element('p', 'diagram-error', error);
    line.setAttribute('role', 'alert');
    block.prepend(line);
    broken.set(block, error);
    report();
  };

  const place = (block: HTMLElement, source: string, svg: string) => {
    const figure = element('figure', 'diagram');
    const canvas = element('div', 'diagram-canvas');
    canvas.innerHTML = svg;
    figure.append(canvas);
    const footer = element('figcaption', 'diagram-foot');
    const legend = legendOf(figure);
    const slot = element('div', 'diagram-slot');
    legend && footer.append(legend);
    footer.append(slot);
    figure.append(footer);
    figure.addEventListener('click', click);
    figure.addEventListener('pointerover', hover);
    block.setAttribute('data-diagram', '');
    block.append(figure);
    deps.askFiles(nodesOf(canvas).flatMap(({ label }) => pathsIn(label)));
    const bar = mount(DiagramBar, { target: slot, props: { source, svg, onzoom: () => zoom(svg) } });
    mounted.set(block, () => void unmount(bar));
  };

  const show = (block: HTMLElement, drawn: Drawn, source: string) => {
    if (!block.isConnected || block.hasAttribute('data-diagram') || block.hasAttribute('data-diagram-error')) {
      return;
    }
    'error' in drawn ? fail(block, drawn.error) : place(block, source, drawn.svg);
  };

  const paint = (block: HTMLElement) => {
    const source = block.querySelector('code')?.textContent ?? '';
    const known = drawnBefore(source);
    known ? show(block, known, source) : void draw(source).then((drawn) => show(block, drawn, source));
  };

  const watcher = new MutationObserver((records) => {
    pendingIn(records.flatMap((record) => [...record.addedNodes].filter((one): one is Element => one instanceof Element))).forEach(paint);
    records.some((record) => record.removedNodes.length) && sweep();
  });

  watcher.observe(node, { childList: true, subtree: true });
  pendingIn([node]).forEach(paint);

  return {
    destroy() {
      watcher.disconnect();
      mounted.forEach((drop) => drop());
      mounted.clear();
      broken.clear();
      report();
    }
  };
}
