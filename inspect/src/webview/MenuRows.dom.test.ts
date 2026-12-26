import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MenuRows from './MenuRows.svelte';
import { RowKind, type MenuGroup } from './menu-rows';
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
