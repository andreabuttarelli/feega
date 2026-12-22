import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CardKind } from '../../../../packages/swipe-model/src';
import { swipeStore } from './swipe-store';

const store = () => {
  const root = mkdtempSync(join(tmpdir(), 'swipes-'));

  return swipeStore(() => root);
};

describe('the swipe store', () => {
  it('starts empty', async () => {
    expect(await store().load()).toEqual({ dismissed: [], hush: { agents: [], kinds: [] } });
  });

  it('remembers what was dismissed and can bring it back', async () => {
    const s = store();

    await s.dismiss(['flow:a', 'flow:b']);
    expect((await s.load()).dismissed).toEqual(['flow:a', 'flow:b']);
    await s.restore(['flow:a']);

    expect((await s.load()).dismissed).toEqual(['flow:b']);
  });

  it('dismissing twice keeps one entry', async () => {
    const s = store();

    await s.dismiss(['x']);
    await s.dismiss(['x']);

    expect((await s.load()).dismissed).toEqual(['x']);
  });

  it('hushes an agent and a kind, and unhushes them', async () => {
    const s = store();

    await s.hushAgent('Designer');
    await s.hushKind(CardKind.Offer);
    expect((await s.load()).hush).toEqual({ agents: ['Designer'], kinds: [CardKind.Offer] });
    await s.unhushAgent('Designer');
    await s.unhushKind(CardKind.Offer);

    expect((await s.load()).hush).toEqual({ agents: [], kinds: [] });
  });

  it('survives a broken file', async () => {
    const s = store();
    await s.dismiss(['x']);

    expect(await swipeStore(() => '/nonexistent/place').load()).toEqual({ dismissed: [], hush: { agents: [], kinds: [] } });
  });
});
