import { describe, expect, it } from 'vitest';
import { Direction, nextOf, noteOf } from './history-order';

const reach = (key: string, undo: number | null, redo: number | null = null) => ({ key, undo, redo });

describe('which project a shared undo or redo belongs to', () => {
  it('undoes the project that was edited last', () => {
    expect(nextOf([reach('app', 10), reach('landing', 20)], 'app', Direction.Undo)).toBe('landing');
  });

  it('redoes the project whose change is the oldest of those undone', () => {
    expect(nextOf([reach('app', null, 10), reach('landing', null, 20)], 'landing', Direction.Redo)).toBe('app');
  });

  it('prefers the project in view on a tie', () => {
    expect(nextOf([reach('app', 10), reach('landing', 10)], 'landing', Direction.Undo)).toBe('landing');
  });

  it('skips projects with nothing to undo, and answers null when none has', () => {
    expect(nextOf([reach('app', null), reach('landing', 5)], 'app', Direction.Undo)).toBe('landing');
    expect(nextOf([reach('app', null)], 'app', Direction.Undo)).toBeNull();
  });
});

describe('the note about an undo', () => {
  const change = { id: 1, at: 'src/Hero.tsx:4:10', prop: 'padding', value: '8px', scope: '', files: [], time: 1, page: '/pricing' };

  it('names the property, the element, the page and the project', () => {
    expect(noteOf(Direction.Undo, change, 'landing')).toBe('Undid: padding on Hero · /pricing (landing)');
  });

  it('leaves out the project of a single-project editor', () => {
    expect(noteOf(Direction.Redo, change, null)).toBe('Redid: padding on Hero · /pricing');
  });
});
