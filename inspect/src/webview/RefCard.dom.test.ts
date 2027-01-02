vi.hoisted(() => {
  globalThis.WebSocket = class {
    close() {}
    send() {}
    addEventListener() {}
  } as never;
});

vi.mock('./host', async (original) => ({ ...(await original<typeof import('./host')>()), toHost: vi.fn() }));

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import RefCard from './RefCard.svelte';
import { closeCard, openRefChip } from './git-refs.svelte';

const CARD_HEIGHT_PX = 200;
const CHIP_HEIGHT_PX = 30;
const GAP_PX = 6;

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  closeCard();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

function openAt(top: number) {
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(CARD_HEIGHT_PX);
  const chip = document.body.appendChild(document.createElement('button'));
  chip.className = 'ref-chip';
  chip.dataset.ref = 'dev';
  chip.dataset.type = 'branch';
  const bottom = top + CHIP_HEIGHT_PX;
  chip.getBoundingClientRect = () => ({ left: 100, top, bottom, right: 180, width: 80, height: CHIP_HEIGHT_PX, x: 100, y: top, toJSON: () => ({}) }) as DOMRect;
  openRefChip({ target: chip } as unknown as MouseEvent);
  mounted = mount(RefCard, { target: document.body });
  flushSync();

  return document.querySelector<HTMLElement>('[data-testid=ref-card]')!;
}

describe('the reference card', () => {
  it('flips above the chip when the space below is too small', () => {
    const top = window.innerHeight - CHIP_HEIGHT_PX - 20;
    const card = openAt(top);

    expect(parseFloat(card.style.top)).toBe(top - GAP_PX - CARD_HEIGHT_PX);
  });

  it('opens below the chip when there is room', () => {
    const top = 100;
    const card = openAt(top);

    expect(parseFloat(card.style.top)).toBe(top + CHIP_HEIGHT_PX + GAP_PX);
  });
});
