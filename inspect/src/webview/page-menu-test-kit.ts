import { flushSync, mount, unmount } from 'svelte';
import { expect, vi } from 'vitest';
import type { VariantsView } from '../host/page-variants';
import { PageStateChoice } from './page-states';
import PageMenu from './PageMenu.svelte';

export type Mounted = ReturnType<typeof mount>;

export function showMenu(extra: Record<string, unknown> = {}) {
  const on = { onstate: vi.fn(), onreview: vi.fn(), onproposalopen: vi.fn(), onproposalaccept: vi.fn(), onproposaldiscard: vi.fn(), onvariantuse: vi.fn(), onvariantnew: vi.fn(), onvariantapply: vi.fn(), onvariantdiscard: vi.fn(), onvariantshare: vi.fn(), onvariantsave: vi.fn() };
  const variantView: VariantsView | null = null;
  const props = { pageState: PageStateChoice.Default, personas: [], proposals: [], variantView, ...on, ...extra };
  const mounted = mount(PageMenu, { target: document.body, props });
  flushSync();

  return { mounted, on, unmount: () => unmount(mounted) };
}

export async function openMenu() {
  const more = document.querySelector('[data-testid="page-more"]') as HTMLButtonElement;
  more.focus();
  more.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await vi.waitFor(() => expect(document.querySelector('[role="menu"]')).not.toBeNull());
}

export async function openSub(testid: string) {
  await openMenu();
  const trigger = document.querySelector(`[data-testid="${testid}"]`) as HTMLElement;
  trigger.focus();
  trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  await vi.waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('true'));
}
