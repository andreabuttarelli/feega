import { describe, expect, it } from 'vitest';
import { FLOWS_VIEW_VERSION, emptyFlowsView, parseFlowsView, prunedView, serializeFlowsView, type FlowsViewState } from './flows-view-state';
import { Size } from './sizes';

const saved: FlowsViewState = { v: FLOWS_VIEW_VERSION, view: { scale: 0.4, x: -120, y: 80 }, devices: { '/': [Size.Phone] }, open: ['/pricing'], navOpen: ['/->/about'], externals: ['http://localhost:4001/', 'https://www.feega.app/'], runs: [{ at: 5, names: ['Ada'], yes: 1, total: 1, report: '# UX test' }], removed: ['/::branch:b2'] };

describe('the Flows canvas state kept per project', () => {
  it('has no camera the first time, so the canvas fits the pages', () => {
    expect(parseFlowsView(undefined)).toEqual(emptyFlowsView());
    expect(emptyFlowsView().view).toBeNull();
  });

  it('comes back exactly as it was saved', () => {
    expect(parseFlowsView(JSON.parse(JSON.stringify(serializeFlowsView(saved))))).toEqual(saved);
  });

  it('ignores a state written by another version', () => {
    expect(parseFlowsView({ ...saved, v: FLOWS_VIEW_VERSION + 1 })).toEqual(emptyFlowsView());
  });

  it('drops unknown fields and keeps the known ones', () => {
    expect(parseFlowsView({ ...saved, colour: 'red' })).toEqual(saved);
  });

  it('refuses a camera that is not a finite number', () => {
    expect(parseFlowsView({ ...saved, view: { scale: 'big', x: 0, y: 0 } }).view).toBeNull();
    expect(parseFlowsView({ ...saved, view: { scale: 1, x: Infinity, y: 0 } }).view).toBeNull();
    expect(parseFlowsView({ ...saved, view: { scale: 0, x: 0, y: 0 } }).view).toBeNull();
  });

  it('keeps the web pages added from outside the project, per project', () => {
    expect(parseFlowsView(JSON.parse(JSON.stringify(serializeFlowsView(saved)))).externals).toEqual(['http://localhost:4001/', 'https://www.feega.app/']);
  });

  it('keeps the state and branch cards the user removed', () => {
    expect(parseFlowsView(JSON.parse(JSON.stringify(serializeFlowsView(saved)))).removed).toEqual(['/::branch:b2']);
  });

  it('reads a state saved before cards could be removed as having none removed', () => {
    const { removed: _, ...older } = saved;

    expect(parseFlowsView(older).removed).toEqual([]);
  });

  it('reads a state saved before external pages existed as having none', () => {
    const { externals: _, ...older } = saved;

    expect(parseFlowsView(older).externals).toEqual([]);
  });

  it('keeps only strings in the list of external pages', () => {
    expect(parseFlowsView({ ...saved, externals: ['http://localhost:4001/', 7, null] }).externals).toEqual(['http://localhost:4001/']);
  });

  it('keeps only real extra devices and string lists', () => {
    const state = parseFlowsView({ ...saved, devices: { '/': [Size.Phone, Size.Xl, 'watch', Size.Desktop], '/a': 'phone' }, open: ['/a', 3], navOpen: 'x' });

    expect(state.devices).toEqual({ '/': [Size.Phone, Size.Xl] });
    expect(state.open).toEqual(['/a']);
    expect(state.navOpen).toEqual([]);
  });

  it('forgets pages that are gone when it is saved', () => {
    const state = prunedView(saved, ['/']);

    expect(state.open).toEqual([]);
    expect(state.devices).toEqual({ '/': [Size.Phone] });
    expect(prunedView(saved, ['/pricing']).devices).toEqual({});
  });

  it('keeps everything while the pages are not known yet', () => {
    expect(prunedView(saved, [])).toEqual(saved);
  });
});
