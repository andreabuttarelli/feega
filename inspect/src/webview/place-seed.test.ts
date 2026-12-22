import { describe, expect, it } from 'vitest';
import { EditorMode } from './editor-mode';
import { readSeed, writeSeed, type SeedStore } from './place-seed';

const store = (initial: Record<string, string> = {}): SeedStore => {
  const data = { ...initial };

  return { getItem: (key) => data[key] ?? null, setItem: (key, value) => void (data[key] = value) };
};

const FIRST = { place: EditorMode.Flows, board: null, saved: false };

describe('the place known before the first paint', () => {
  it('is Flows with no board when nothing was saved', () => {
    expect(readSeed(store())).toEqual(FIRST);
  });

  it.each(Object.values(EditorMode))('gives back the saved %s', (place) => {
    const kept = store();
    writeSeed({ place, board: 'box' }, kept);

    expect(readSeed(kept)).toEqual({ place, board: 'box', saved: true });
  });

  it('ignores what is not a place', () => {
    expect(readSeed(store({ 'feega.place': '{"place":"nowhere","board":3}' }))).toEqual(FIRST);
    expect(readSeed(store({ 'feega.place': 'not json' }))).toEqual(FIRST);
  });

  it('survives a store that throws', () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    const broken: SeedStore = { getItem: blocked, setItem: blocked };

    expect(readSeed(broken)).toEqual(FIRST);
    expect(() => writeSeed({ place: EditorMode.Boards, board: null }, broken)).not.toThrow();
  });
});
