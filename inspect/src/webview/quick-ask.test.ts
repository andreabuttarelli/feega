import { describe, expect, it } from 'vitest';
import { AiState } from '../messages';
import { Phase, Side, phaseOf, placeOf, promptOf, unionOf } from './quick-ask';

describe('quick ask placement', () => {
  it('sits above the selection, left aligned', () => {
    const place = placeOf({ x: 100, y: 200, width: 50, height: 40 }, 1);

    expect(place.side).toBe(Side.Above);
    expect(place.left).toBe(100);
    expect(place.top).toBeLessThan(200);
  });

  it('follows the preview scale', () => {
    expect(placeOf({ x: 100, y: 400, width: 50, height: 40 }, 0.5).left).toBe(50);
  });

  it('drops below the selection when there is no room above', () => {
    const place = placeOf({ x: 10, y: 4, width: 50, height: 40 }, 1);

    expect(place.side).toBe(Side.Below);
    expect(place.top).toBeGreaterThan(44);
  });

  it('never leaves the left edge', () => {
    expect(placeOf({ x: -30, y: 300, width: 50, height: 40 }, 1).left).toBe(0);
  });
});

describe('selection box', () => {
  it('is null for no elements', () => {
    expect(unionOf([])).toBeNull();
  });

  it('covers every selected element', () => {
    expect(unionOf([{ x: 10, y: 20, width: 100, height: 50 }, { x: 200, y: 10, width: 30, height: 30 }])).toEqual({ x: 10, y: 10, width: 220, height: 60 });
  });
});

describe('quick ask prompt', () => {
  it('puts the instruction before the selection context', () => {
    expect(promptOf('make these equal', 'Feega selection\nsource: a.svelte:1:1')).toBe('make these equal\n\nFeega selection\nsource: a.svelte:1:1');
  });

  it('is the bare instruction without context', () => {
    expect(promptOf('make these equal', null)).toBe('make these equal');
  });
});

describe('a new thread waits until the agent is ready', () => {
  const pending = { before: 'old', thread: null };

  it('waits while the old chat is still shown', () => {
    expect(phaseOf(pending, { chat: 'old', state: AiState.Ready }).phase).toBe(Phase.Wait);
  });

  it('waits while the new chat connects', () => {
    expect(phaseOf(pending, { chat: 'new', state: AiState.Starting })).toEqual({ phase: Phase.Wait, thread: 'new' });
  });

  it('sends once the new chat is ready', () => {
    expect(phaseOf(pending, { chat: 'new', state: AiState.Ready })).toEqual({ phase: Phase.Send, thread: 'new' });
  });

  it('gives up when the new chat is dropped', () => {
    expect(phaseOf({ before: 'old', thread: 'new' }, { chat: 'old', state: AiState.Ready }).phase).toBe(Phase.Abandon);
  });

  it('starts from no chat at all', () => {
    expect(phaseOf({ before: null, thread: null }, { chat: 'first', state: AiState.Ready })).toEqual({ phase: Phase.Send, thread: 'first' });
  });
});
