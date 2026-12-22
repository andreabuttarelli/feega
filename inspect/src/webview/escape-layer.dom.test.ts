import { afterEach, describe, expect, it } from 'vitest';
import { escapeHeldByLayer, noteEscape } from './escape-layer';

const keydown = (key: string) => new KeyboardEvent('keydown', { key });

describe('escape layer', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('un popover aperto trattiene Escape', () => {
    document.body.innerHTML = '<div data-popover-content=""></div>';
    const escape = keydown('Escape');

    noteEscape(escape);

    expect(escapeHeldByLayer(escape)).toBe(true);
  });

  it('un dialogo modale aperto trattiene Escape', () => {
    document.body.innerHTML = '<div role="alertdialog" aria-modal="true"></div>';
    const escape = keydown('Escape');

    noteEscape(escape);

    expect(escapeHeldByLayer(escape)).toBe(true);
  });

  it('an open menu holds Escape, so closing it does not also leave the page', () => {
    document.body.innerHTML = '<div role="menu"></div>';
    const escape = keydown('Escape');

    noteEscape(escape);

    expect(escapeHeldByLayer(escape)).toBe(true);
  });

  it('senza popover Escape passa', () => {
    const escape = keydown('Escape');

    noteEscape(escape);

    expect(escapeHeldByLayer(escape)).toBe(false);
  });

  it('un altro tasto non viene trattenuto', () => {
    document.body.innerHTML = '<div data-popover-content=""></div>';
    const other = keydown('a');

    noteEscape(other);

    expect(escapeHeldByLayer(other)).toBe(false);
  });
});
