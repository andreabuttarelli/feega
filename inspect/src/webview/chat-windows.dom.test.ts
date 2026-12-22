import { describe, expect, it } from 'vitest';
import { DEFAULT_AGENTS } from '../agents/agent-def';
import { chatWindows } from './chat-windows.svelte';
import { Edge } from './window-geometry';

const AREA = { x: 48, y: 0, w: 1392, h: 900 };
const BAR_PX = 280;
const EDITOR_RIGHT = AREA.x + AREA.w;
const FAR_PX = 5000;

type Wins = ReturnType<typeof chatWindows>;

const setup = () => {
  const state = { area: AREA, bar: BAR_PX };
  const wins = chatWindows({ tohost: () => undefined, chats: () => [], area: () => state.area, avoid: () => state.bar, changed: () => undefined });
  const def = DEFAULT_AGENTS[0];
  wins.open(def);
  wins.float(def.slug, { x: 300, y: 100 });

  return { wins, state, slug: def.slug };
};

const rectOf = (wins: Wins, slug: string) => wins.list.find((one) => one.slug === slug)!.rect;
const rightOf = (wins: Wins, slug: string) => rectOf(wins, slug).x + rectOf(wins, slug).w;

describe('floating chat windows and the right bar', () => {
  it('a window is dragged over the right bar up to the editor edge', () => {
    const { wins, slug } = setup();

    wins.move(slug, FAR_PX, 0);

    expect(rightOf(wins, slug)).toBe(EDITOR_RIGHT);
  });

  it('a window is resized over the right bar up to the editor edge', () => {
    const { wins, slug } = setup();

    wins.resize(slug, Edge.E, FAR_PX, 0);

    expect(rightOf(wins, slug)).toBe(EDITOR_RIGHT);
  });

  it('a window over the right bar stays when the bar changes width', () => {
    const { wins, state, slug } = setup();
    wins.move(slug, FAR_PX, 0);
    const before = rectOf(wins, slug);

    state.bar = 0;
    wins.fit();
    state.bar = BAR_PX;
    wins.fit();

    expect(rectOf(wins, slug)).toEqual(before);
  });

  it('a window over the right bar is brought back inside when the editor shrinks', () => {
    const { wins, state, slug } = setup();
    wins.move(slug, FAR_PX, 0);

    state.area = { ...AREA, w: 900 };
    wins.fit();

    expect(rightOf(wins, slug)).toBe(state.area.x + state.area.w);
  });

  it('a new window opens clear of the right bar', () => {
    const { wins } = setup();
    const next = DEFAULT_AGENTS[1];

    wins.open(next);

    expect(rightOf(wins, next.slug)).toBeLessThanOrEqual(EDITOR_RIGHT - BAR_PX);
  });
});
