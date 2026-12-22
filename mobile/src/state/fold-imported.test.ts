import { describe, expect, it } from 'vitest';
import { ItemKind, type Item } from '../transport/types';
import { foldImported, turnsIn } from './fold-imported';

const user = (text: string, imported = false): Item => ({ kind: ItemKind.User, text, ...(imported && { imported: true as const }) });
const agent = (text: string, imported = false): Item => ({ kind: ItemKind.Agent, text, ...(imported && { imported: true as const }) });

describe('foldImported', () => {
  it('leaves a chat with nothing imported as it is', () => {
    const items = [user('a'), agent('b')];

    expect(foldImported(items)).toEqual(items);
  });

  it('folds the imported part into one block ahead of the new messages', () => {
    const folded = foldImported([user('old q', true), agent('old a', true), user('new q'), agent('new a')]);

    expect(folded.map((item) => item.kind)).toEqual([ItemKind.Imported, ItemKind.User, ItemKind.Agent]);
    expect(folded[0]).toMatchObject({ items: [{ text: 'old q' }, { text: 'old a' }] });
  });

  it('does not change the list it was given', () => {
    const items = [user('old q', true), agent('old a', true)];
    foldImported(items);

    expect(items).toHaveLength(2);
  });

  it('counts the questions asked in the imported part', () => {
    const folded = foldImported([user('1', true), agent('a', true), user('2', true)]);

    expect(folded[0].kind === ItemKind.Imported && turnsIn(folded[0].items)).toBe(2);
  });
});
