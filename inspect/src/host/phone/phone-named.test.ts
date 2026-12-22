import { describe, expect, it } from 'vitest';
import { ItemKind } from '../ai/transcript';
import { namedInChat } from './phone-named';

const ROOT = '/work/app';

const said = (text: string) => ({ kind: ItemKind.Agent as const, text });

const tool = (fields: { paths?: string[]; diffs?: { path: string; before: string | null; after: string }[] }) => ({
  kind: ItemKind.Tool as const,
  tool: { id: 't', title: 'Edit', kind: 'edit', status: 'completed' as never, diffs: fields.diffs ?? [], paths: fields.paths }
});

const named = (items: Parameters<typeof namedInChat>[0], path: string) => namedInChat(items, path, ROOT);

describe('a path a chat reply named', () => {
  it('is found in the text of a reply', () => {
    expect(named([said('I made `out/logo.svg` for you.')], 'out/logo.svg')).toBe(true);
  });

  it('is found by its absolute form or its relative form', () => {
    expect(named([said('Saved /work/app/out/logo.svg.')], 'out/logo.svg')).toBe(true);
    expect(named([said('Saved out/logo.svg.')], '/work/app/out/logo.svg')).toBe(true);
  });

  it('is found in a tool step that wrote or read it', () => {
    expect(named([tool({ paths: ['notes/plan.md'] })], 'notes/plan.md')).toBe(true);
    expect(named([tool({ diffs: [{ path: '/work/app/src/a.ts', before: null, after: 'x' }] })], 'src/a.ts')).toBe(true);
  });

  it('is not found when nobody named it', () => {
    expect(named([said('Done.'), tool({ paths: ['src/a.ts'] })], 'src/secret.ts')).toBe(false);
  });

  it('is not found inside a longer name', () => {
    expect(named([said('I changed data.png and src/logo.svg.x')], 'a.png')).toBe(false);
    expect(named([said('I changed my-logo.svg')], 'logo.svg')).toBe(false);
    expect(named([said('I changed out/logo.svg.bak')], 'out/logo.svg')).toBe(false);
  });

  it('is not found in what the person typed', () => {
    expect(named([{ kind: ItemKind.User, text: 'show me .env', context: null }], '.env')).toBe(false);
  });
});
