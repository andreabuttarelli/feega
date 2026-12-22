import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { statesOf } from './forced-state.js';
import { inspectElement } from './runtime.js';

const RULES = 400;
const plain = Array.from({ length: RULES }, (_, i) => `.r${i} { margin: ${i}px; }`).join('\n');

function pageWith(css: string) {
  const win = new JSDOM(`<head><style>${plain}</style><style id="app">${css}</style></head><body><main data-feega-src="a.svelte:1:1"><p data-feega-src="a.svelte:2:1">x</p></main></body>`).window;
  const p = win.document.querySelector('p')!;

  return { win, p, app: win.document.getElementById('app')!, variables: () => inspectElement(p)!.variables.map((one: { name: string }) => one.name) };
}

describe('reading an element on a page with many rules', () => {
  it('tests only the rules that can say something, not every rule of the page', () => {
    const { p } = pageWith('p { --ink: #111111; }');
    inspectElement(p);
    const tested = vi.spyOn(p, 'matches');

    inspectElement(p);
    statesOf(p);

    expect(tested.mock.calls.length).toBeLessThan(RULES / 10);
  });

  it('sees a variable renamed by a hot reload, also when the text keeps its length', () => {
    const { app, variables } = pageWith('p { --ink: #111111; }');
    expect(variables()).toEqual(['--ink']);

    app.textContent = 'p { --sky: #111111; }';

    expect(variables()).toEqual(['--sky']);
  });

  it('sees a hover rule that a hot reload turned into another state', () => {
    const { p, app } = pageWith('p:hover { color: red; }');
    expect(statesOf(p)).toEqual(['hover']);

    app.textContent = 'p:focus { color: red; }';

    expect(statesOf(p)).toEqual(['focus']);
  });

  it('keeps the variables of the rules and of the element itself, in that order', () => {
    const { p, variables } = pageWith('p { --ink: #111111; }');
    p.setAttribute('style', '--own: #222222');

    expect(variables()).toEqual(['--ink', '--own']);
  });
});
