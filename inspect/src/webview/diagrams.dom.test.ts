import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Drawn } from './diagram-draw';

const drawn = new Map<string, Drawn>();
const drawing = vi.fn(async (source: string): Promise<Drawn> => {
  const made = drawn.get(source) ?? { error: 'Parse error on line 2' };
  cache.set(source, made);

  return made;
});
const cache = new Map<string, Drawn>();

vi.mock('./diagram-draw', () => ({ draw: (source: string) => drawing(source), drawnBefore: (source: string) => cache.get(source) }));
vi.mock('./DiagramBar.svelte', () => ({ default: {} }));
vi.mock('./DiagramZoom.svelte', () => ({ default: {} }));
vi.mock('svelte', () => ({ mount: vi.fn(() => ({})), unmount: vi.fn() }));

const { diagrams } = await import('./diagrams');

const SVG = '<svg viewBox="0 0 10 10" width="10"><g class="node todo" data-id="A"><text>src/a.ts</text></g></svg>';

const block = (source: string, open = false) => `<div class="code" data-lang="mermaid"${open ? ' data-open' : ''}><pre><code>${source}</code></pre></div>`;

const deps = () => ({ file: () => undefined, board: () => false, askFiles: vi.fn(), open: vi.fn(), failed: vi.fn() });

let host: HTMLElement;
let stop: () => void;
let given: ReturnType<typeof deps>;

const tick = () => new Promise((done) => setTimeout(done, 10));

beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  given = deps();
  stop = diagrams(host, given).destroy;
  drawn.clear();
  cache.clear();
  drawing.mockClear();
});

afterEach(() => {
  stop();
  document.body.innerHTML = '';
});

describe('a diagram in the page', () => {
  it('waits while its message is still streaming, then draws', async () => {
    drawn.set('flowchart LR', { svg: SVG });
    host.innerHTML = block('flowchart LR', true);
    await tick();

    expect(host.querySelector('.diagram')).toBeNull();
    expect(drawing).not.toHaveBeenCalled();

    host.innerHTML = block('flowchart LR');
    await tick();

    expect(host.querySelector('.diagram svg')).not.toBeNull();
    expect(host.querySelector('.code')!.hasAttribute('data-diagram')).toBe(true);
  });

  it('does not draw the same text twice', async () => {
    drawn.set('flowchart LR', { svg: SVG });
    host.innerHTML = block('flowchart LR');
    await tick();
    host.innerHTML = block('flowchart LR');
    await tick();

    expect(drawing).toHaveBeenCalledTimes(1);
    expect(host.querySelector('.diagram svg')).not.toBeNull();
  });

  it('shows the text and one line of error when it does not draw, and tells the agent', async () => {
    host.innerHTML = block('flowchart LR\nA ->');
    await tick();

    expect(host.querySelector('.diagram')).toBeNull();
    expect(host.querySelector('pre')).not.toBeNull();
    expect(host.querySelector('.diagram-error')!.textContent).toBe('Parse error on line 2');
    expect(given.failed).toHaveBeenLastCalledWith('Parse error on line 2');
  });

  it('stops telling the agent once the broken diagram is gone', async () => {
    host.innerHTML = block('flowchart LR\nA ->');
    await tick();
    host.innerHTML = '';
    await tick();

    expect(given.failed).toHaveBeenLastCalledWith(null);
  });

  it('opens what a node names once the engine says it exists', async () => {
    drawn.set('flowchart LR', { svg: SVG });
    host.innerHTML = block('flowchart LR');
    await tick();
    const node = host.querySelector<SVGGElement>('g.node')!;
    node.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(given.open).not.toHaveBeenCalled();

    given.file = (path) => (path === 'src/a.ts' ? '/p/src/a.ts' : undefined);
    node.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(given.open).toHaveBeenCalledWith({ kind: 'file', path: '/p/src/a.ts' });
  });

  it('asks the engine whether the files a node names exist', async () => {
    drawn.set('flowchart LR', { svg: SVG });
    host.innerHTML = block('flowchart LR');
    await tick();

    expect(given.askFiles).toHaveBeenCalledWith(['src/a.ts']);
  });
});
