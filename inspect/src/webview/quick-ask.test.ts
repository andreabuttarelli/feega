import { describe, expect, it } from 'vitest';
import { AiState } from '../messages';
import { Phase, Side, phaseOf, placeOf, promptOf, unionOf } from './quick-ask';

describe('quick ask placement', () => {
  const box = { x: 100, y: 200, width: 50, height: 40 };

  it('sits 8px above the selection, centred on it', () => {
    expect(placeOf(box, 1, 0)).toEqual({ centre: 125, top: 152, side: Side.Above });
  });

  it('sits 8px above the label that rises over the selection', () => {
    expect(placeOf(box, 1, 18).top).toBe(134);
  });

  it('follows the preview scale', () => {
    expect(placeOf({ ...box, y: 400 }, 0.5, 0)).toEqual({ centre: 62.5, top: 152, side: Side.Above });
  });

  it('drops just below the selection when there is no room above', () => {
    expect(placeOf({ x: 10, y: 20, width: 50, height: 40 }, 1, 18)).toEqual({ centre: 35, top: 68, side: Side.Below });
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
