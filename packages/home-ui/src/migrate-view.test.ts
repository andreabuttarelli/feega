// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { FolderEntry, MigrateState, type HomeHost } from './host';
import { emptyDraft, migrateView, dashboardView, type HomeNav } from './home-view';
import { migrateProgressView } from './migrate-view';

const nav = (): HomeNav => ({ newProject: vi.fn(), migrate: vi.fn(), home: vi.fn() });
const hostOf = (): HomeHost => ({ titlebarInset: 0, open: vi.fn(), pickFolder: vi.fn(), pickParent: vi.fn(async () => '/picked'), create: vi.fn(), openInBrowser: vi.fn(), clone: vi.fn(), migrate: vi.fn() });
const OPTIONS = { kicker: 'feega', lead: null, folder: FolderEntry.Native };
const model = { rows: [], documents: '/Users/me/Documents' };
const CRAWL = ['reading https://simon.figma.site/', 'captured https://simon.figma.site/ (1 left)'];
const FINISHED = [...CRAWL, 'downloading assets', '  / at 1440: 0.99 compare/a.png', 'OK: /work/simon'];

describe('the Figma Sites chip sits centered above the start boxes', () => {
  it('lives alone in a centering row between the heading and the boxes', () => {
    const root = dashboardView(model, hostOf(), nav(), OPTIONS).build();
    const row = root.querySelector('.chip-row') as HTMLElement;

    expect(row.parentElement).toBe(root);
    expect(row.children).toHaveLength(1);
    expect(row.firstElementChild?.classList.contains('migrate')).toBe(true);
    expect(row.nextElementSibling?.querySelector('.starts')).not.toBeNull();
  });
});

describe('the migrate page uses the Home components in one centered column', () => {
  const build = () => migrateView(model, hostOf(), nav(), OPTIONS, emptyDraft(), () => undefined).build();

  it('shows logo, title, one line, one address input, the folder and Import', () => {
    const root = build();
    const column = root.querySelector('.migrate-page') as HTMLElement;
    const input = column.querySelector('input[data-field="url"]') as HTMLInputElement;

    expect(column.querySelector('.migrate-logo svg')?.getAttribute('fill')).toBe('#ff5100');
    expect(column.querySelector('h1')?.textContent).toBe('Move your Figma Sites project');
    expect(column.querySelectorAll('p.lead')).toHaveLength(1);
    expect(column.querySelectorAll('input')).toHaveLength(1);
    expect(input.placeholder).toBe('https://yoursite.figma.site');
    expect(column.querySelector('.folder-row')?.textContent).toContain('~/Documents');
    expect(column.querySelector('.pill.primary')?.textContent).toBe('Import');
  });

  it('drops the old form panel and the migrate heading', () => {
    const root = build();

    expect(root.querySelector('.panel')).toBeNull();
    expect(root.textContent).not.toContain('migrate from figma sites');
  });
});

describe('the migrate progress page, one view per state', () => {
  const view = (state: MigrateState, lines: string[], reason = '') => {
    const actions = { open: vi.fn(), retry: vi.fn() };
    const root = migrateProgressView({ name: 'simon', state, lines, reason }, actions).build();

    return { root, actions };
  };
  const primary = (root: HTMLElement) => root.querySelector('.pill.primary') as HTMLElement | null;

  it('running: a row per page, a bar, no buttons', () => {
    const { root } = view(MigrateState.Running, CRAWL);

    expect(root.querySelector('.migrate-logo svg')?.getAttribute('fill')).toBe('#ff5100');
    expect(root.querySelectorAll('.page-row')).toHaveLength(2);
    expect(root.querySelector('.page-row.done')?.textContent).toContain('/');
    expect(root.querySelector('.page-row.working')).not.toBeNull();
    expect((root.querySelector('.meter > span') as HTMLElement).style.width).toBe('40%');
    expect(primary(root)).toBeNull();
  });

  it('done: Open project is primary and the summary says near-identical', () => {
    const { root, actions } = view(MigrateState.Done, FINISHED);

    primary(root)?.click();

    expect(primary(root)?.textContent).toBe('Open project');
    expect(root.querySelector('.fidelity')?.textContent).toContain('Near-identical');
    expect(root.querySelector('.fidelity')?.textContent).toContain('0.99');
    expect((root.querySelector('.meter > span') as HTMLElement).style.width).toBe('100%');
    expect(root.querySelector('.page-row.working')).toBeNull();
    expect(actions.open).toHaveBeenCalled();
  });

  it('failed: shows the reason and a Try again primary', () => {
    const { root, actions } = view(MigrateState.Failed, CRAWL, 'does not match');

    primary(root)?.click();

    expect(root.textContent).toContain('does not match');
    expect(primary(root)?.textContent).toBe('Try again');
    expect(actions.retry).toHaveBeenCalled();
  });
});
