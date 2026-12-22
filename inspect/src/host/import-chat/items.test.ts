import { describe, expect, it } from 'vitest';
import { handoffPrompt } from '../ai/handoff';
import { ItemKind } from '../ai/transcript';
import { itemsOf, Shown } from './items';
import { EntryKind, Role, type Parsed } from './turns';

const PARSED: Parsed = {
  id: 'x',
  cwd: null,
  title: 'T',
  at: 0,
  entries: [
    { kind: EntryKind.Say, role: Role.User, text: 'Shrink the hero' },
    { kind: EntryKind.Edit, path: 'src/Hero.svelte', before: 'a', after: 'b' },
    { kind: EntryKind.Say, role: Role.Assistant, text: 'Done.' }
  ]
};

describe('itemsOf', () => {
  it('shows a resumed history as ordinary items', () => {
    const items = itemsOf(PARSED, Shown.Open);

    expect(items.map((item) => item.kind)).toEqual([ItemKind.User, ItemKind.Tool, ItemKind.Agent]);
    expect(items.some((item) => 'imported' in item)).toBe(false);
  });

  it('marks every item of a summary import as imported', () => {
    const items = itemsOf(PARSED, Shown.Collapsed);

    expect(items.filter((item) => 'imported' in item).map((item) => item.kind)).toEqual([ItemKind.User, ItemKind.Tool, ItemKind.Agent]);
  });

  it('turns an edit into a done tool with the file as diff', () => {
    const tool = itemsOf(PARSED, Shown.Open)[1];

    expect(tool).toMatchObject({ kind: ItemKind.Tool, tool: { title: 'Edited Hero.svelte', status: 'done', diffs: [{ path: 'src/Hero.svelte', before: 'a', after: 'b' }] } });
  });

  it('clips very large diffs', () => {
    const big: Parsed = { ...PARSED, entries: [{ kind: EntryKind.Edit, path: 'a.ts', before: null, after: 'x'.repeat(50_000) }] };
    const tool = itemsOf(big, Shown.Open)[0];

    expect(tool.kind === ItemKind.Tool && tool.tool.diffs[0].after.length).toBeLessThan(10_000);
  });

  it('feeds the existing handoff summary with asks and files touched', () => {
    const prompt = handoffPrompt('Claude.ai', itemsOf(PARSED, Shown.Collapsed));

    expect(prompt).toContain('User: Shrink the hero');
    expect(prompt).toContain('Assistant: Done.');
    expect(prompt).toContain('src/Hero.svelte');
  });
});
