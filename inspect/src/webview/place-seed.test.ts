import { describe, expect, it } from 'vitest';
import { EditorMode, editorModeOf } from './editor-mode';
import { readSeed, writeSeed, type SeedStore } from './place-seed';

const storeOf = (initial?: string): SeedStore & { value: string | null } => {
  const held = { value: initial ?? null };

  return { ...held, getItem: () => held.value, setItem: (_key, value) => void (held.value = value), get value() { return held.value; } } as SeedStore & { value: string | null };
};

describe('where the editor opens', () => {
  it('opens a first visit on the page editor', () => {
    expect(readSeed(storeOf())).toEqual({ place: EditorMode.Design, board: null, saved: false });
  });

  it('opens empty prefs on the page editor', () => {
    expect(editorModeOf(undefined)).toBe(EditorMode.Design);
  });

  it('keeps a saved flow', () => {
    expect(readSeed(storeOf(JSON.stringify({ place: EditorMode.Flows, board: null })))).toMatchObject({ place: EditorMode.Flows, saved: true });
    expect(editorModeOf(EditorMode.Flows)).toBe(EditorMode.Flows);
  });

  it('keeps a saved board', () => {
    expect(readSeed(storeOf(JSON.stringify({ place: EditorMode.Boards, board: 'b1' })))).toEqual({ place: EditorMode.Boards, board: 'b1', saved: true });
  });

  it('remembers where the person left off', () => {
    const store = storeOf();
    writeSeed({ place: EditorMode.Flows, board: null }, store);

    expect(readSeed(store).place).toBe(EditorMode.Flows);
  });
});
