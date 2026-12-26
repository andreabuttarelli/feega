import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MenuRows from './MenuRows.svelte';
import { PAGE_SIZE, RowKind, SEARCH_CAP, type MenuGroup } from './menu-rows';
import { markOf } from './ai-view';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

describe('MenuRows provider logos', () => {
  it('renders the svg logo for every known provider and an initial fallback for unknown ones', () => {
    const providers = [
      { id: 'claude', label: 'Claude Code' },
      { id: 'codex', label: 'Codex' },
      { id: 'opencode', label: 'OpenCode' },
      { id: 'gemini', label: 'Gemini CLI' },
      { id: 'goose', label: 'Goose' },
      { id: 'feega', label: 'Feega' },
      { id: 'mystery', label: 'Mystery' }
    ];

    const groups: MenuGroup[] = [
      [
        {
          kind: RowKind.Page,
          id: 'provider',
          label: 'provider',
          groups: [
            providers.map((one) => ({
              kind: RowKind.Pick as const,
              id: `agent-${one.id}`,
              label: one.label,
              mark: markOf(one.id, one.label),
              on: one.id === 'claude',
              run: vi.fn()
            }))
          ]
        }
      ]
    ];

    mounted = mount(MenuRows, { target: document.body, props: { groups, onclose: vi.fn(), page: 'provider' } });
    flushSync();

    for (const one of providers) {
      const row = document.querySelector(`[data-testid="menu-row-agent-${one.id}"]`) as HTMLButtonElement | null;
      expect(row).not.toBeNull();
      const mark = markOf(one.id, one.label);
      if (mark.logo) {
        const svg = row!.querySelector('svg[data-testid="menu-mark"]');
        expect(svg).not.toBeNull();
        expect(svg!.getAttribute('viewBox')).toBe(mark.logo.viewBox);
        expect(svg!.querySelector('path')?.getAttribute('d')).toBe(mark.logo.path);
      } else {
        const initial = row!.querySelector('[data-testid="menu-mark-initial"]');
        expect(initial?.textContent).toBe(mark.initial);
      }
    }
  });
});

describe('MenuRows search and pagination', () => {
  const manyModels = (count: number): MenuGroup[] => [
    [
      {
        kind: RowKind.Page,
        id: 'model',
        label: 'model',
        search: true,
        groups: [
          Array.from({ length: count }, (_, i) => ({
            kind: RowKind.Pick as const,
            id: `model-provider/model-${i}`,
            label: i === 250 ? 'Claude Opus 4.6' : `Model ${i}`,
            on: i === 0,
            run: vi.fn()
          }))
        ]
      }
    ]
  ];

  it('paginates long lists to PAGE_SIZE initially and reveals more on click', () => {
    mounted = mount(MenuRows, { target: document.body, props: { groups: manyModels(320), onclose: vi.fn(), page: 'model' } });
    flushSync();

    expect(document.querySelectorAll('[role="menuitemradio"]').length).toBe(PAGE_SIZE);
    const more = document.querySelector('[data-testid="menu-show-more"]') as HTMLButtonElement | null;
    expect(more).not.toBeNull();
    expect(more!.textContent).toContain(`${320 - PAGE_SIZE}`);

    more!.click();
    flushSync();
    expect(document.querySelectorAll('[role="menuitemradio"]').length).toBe(PAGE_SIZE * 2);
  });

  it('searches across all 320 models by name or id immediately and caps broad queries cleanly', () => {
    mounted = mount(MenuRows, { target: document.body, props: { groups: manyModels(320), onclose: vi.fn(), page: 'model' } });
    flushSync();

    const input = document.querySelector('[data-testid="menu-search"]') as HTMLInputElement | null;
    expect(input).not.toBeNull();
    expect(document.activeElement).toBe(input);

    input!.value = 'opus 4.6';
    input!.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(document.querySelectorAll('[role="menuitemradio"]').length).toBe(1);
    expect(document.querySelector('[data-testid="menu-row-model-provider/model-250"]')).not.toBeNull();

    input!.value = 'provider/model-299';
    input!.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(document.querySelectorAll('[role="menuitemradio"]').length).toBe(1);
    expect(document.querySelector('[data-testid="menu-row-model-provider/model-299"]')).not.toBeNull();

    input!.value = 'model';
    input!.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(document.querySelectorAll('[role="menuitemradio"]').length).toBe(SEARCH_CAP);
    expect(document.querySelector('[data-testid="menu-show-more"]')).not.toBeNull();

    input!.value = 'does-not-exist';
    input!.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(document.querySelectorAll('[role="menuitemradio"]').length).toBe(0);
    expect(document.querySelector('[data-testid="menu-empty"]')).not.toBeNull();
  });
});
