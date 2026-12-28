import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NeverWhere } from '../../never-again/never-again';
import { NEVER_AGAIN_FILE, neverAgainStore } from './never-again-store';

function rig() {
  const root = mkdtempSync(join(tmpdir(), 'never-again-'));
  let clock = 1000;
  let seq = 0;
  const store = neverAgainStore(() => root, { now: () => ++clock, newId: () => `n${++seq}` });

  return { root, store };
}

describe('the never-again store', () => {
  it('starts empty and produces no prompt', async () => {
    const { store } = rig();

    expect(await store.load()).toEqual([]);
    expect(await store.prompt()).toBeNull();
  });

  it('saves an entry with words, timestamp and where it was said', async () => {
    const { root, store } = rig();

    const saved = await store.add({ text: 'Stop suggesting cookie banners', where: NeverWhere.Chat });

    expect(saved).toEqual({ id: 'n1', text: 'Stop suggesting cookie banners', at: 1001, where: NeverWhere.Chat });
    expect(await store.load()).toEqual([saved]);
    expect(JSON.parse(readFileSync(join(root, NEVER_AGAIN_FILE), 'utf8'))).toEqual([saved]);
  });

  it('keeps entries in any language verbatim', async () => {
    const { store } = rig();

    await store.add({ text: 'Non propormi mai il tema scuro', where: NeverWhere.Chat });
    await store.add({ text: 'ポップアップを提案しないで', where: NeverWhere.Phone });

    expect((await store.load()).map((entry) => entry.text)).toEqual(['Non propormi mai il tema scuro', 'ポップアップを提案しないで']);
  });

  it('keeps one entry when the same thing is saved twice', async () => {
    const { store } = rig();

    const first = await store.add({ text: 'Newsletter modal', where: NeverWhere.Card });
    const second = await store.add({ text: '  newsletter   modal ', where: NeverWhere.Chat });

    expect(second).toEqual(first);
    expect(await store.load()).toHaveLength(1);
  });

  it('ignores blank text and writes nothing', async () => {
    const { root, store } = rig();

    expect(await store.add({ text: '   ', where: NeverWhere.Chat })).toBeNull();
    expect(existsSync(join(root, NEVER_AGAIN_FILE))).toBe(false);
  });

  it('removes an entry by id and leaves the others', async () => {
    const { store } = rig();
    const first = await store.add({ text: 'Hero video', where: NeverWhere.Card });
    const second = await store.add({ text: 'Chat widget', where: NeverWhere.Chat });

    const left = await store.remove(first!.id);

    expect(left).toEqual([second]);
    expect(await store.load()).toEqual([second]);
  });

  it('keeps both entries when two saves run at once', async () => {
    const { store } = rig();

    await Promise.all([
      store.add({ text: 'First thing', where: NeverWhere.Chat }),
      store.add({ text: 'Second thing', where: NeverWhere.Card })
    ]);

    expect((await store.load()).map((entry) => entry.text).sort()).toEqual(['First thing', 'Second thing']);
  });

  it('survives a broken file', async () => {
    const { root, store } = rig();
    mkdirSync(join(root, '.feega'), { recursive: true });
    writeFileSync(join(root, NEVER_AGAIN_FILE), '{not json');

    expect(await store.load()).toEqual([]);
  });

  it('builds standing instructions from saved entries and drops them once removed', async () => {
    const { store } = rig();
    const entry = await store.add({ text: 'Never suggest adding a chatbot', where: NeverWhere.Chat });

    expect(await store.prompt()).toContain('Never suggest adding a chatbot');

    await store.remove(entry!.id);

    expect(await store.prompt()).toBeNull();
  });
});
