import { describe, expect, it } from 'vitest';
import { AiState } from '../messages';
import { Phase, connectorOf, phaseOf, promptOf, unionOf } from './quick-ask';

describe('quick ask connector', () => {
  it('runs from the bar to the top centre of the selection', () => {
    const line = connectorOf({ x: 100, y: 400, width: 200, height: 40 }, 1)!;

    expect(line.x2).toBe(200);
    expect(line.y2).toBe(400);
    expect(line.y1).toBeLessThan(line.y2);
  });

  it('follows the preview scale', () => {
    const line = connectorOf({ x: 100, y: 400, width: 200, height: 40 }, 0.5)!;

    expect(line.x2).toBe(100);
    expect(line.y2).toBe(200);
  });

  it('is absent when the selection reaches the bar', () => {
    expect(connectorOf({ x: 100, y: 10, width: 200, height: 40 }, 1)).toBeNull();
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
