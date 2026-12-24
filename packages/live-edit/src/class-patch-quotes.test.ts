import { describe, expect, it } from 'vitest';
import { stylePatch } from './class-patch';
import { LiveProp } from './live-fields';
import { scopedRule } from './scoped-rule';

const AT = { file: 'a.svelte', line: 1, col: 1 };

async function filled(open: string) {
  const out = await stylePatch(async () => `${open}x</div>\n`, AT, { prop: LiveProp.Fill, value: 'red-500' });
  return { after: out.files[0]?.after.trimEnd(), skipped: out.skipped };
}

const classAttributes = (text: string | undefined) => (text ?? '').match(/\sclass(?==|\s|>)/g)?.length ?? 0;

describe('a single-quoted class holding a double quote', () => {
  it('keeps its single quotes', async () => {
    const { after } = await filled(`<div class='before:content-["x"]'>`);

    expect(after).toBe(`<div class='before:content-["x"] bg-red-500'>x</div>`);
  });

  it('keeps single quotes in a scoped rule too', async () => {
    const out = await scopedRule(async () => `<div class='before:content-["x"]'>x</div>\n`, AT, { color: 'red' });

    expect(out.ok && out.change.after).toContain(`class='before:content-["x"] `);
  });
});

describe('a class attribute that is not a plain literal', () => {
  it.each([
    ['an empty single-quoted value', `<div class=''>`],
    ['an empty double-quoted value', '<div class="">'],
    ['no value', '<div class>'],
    ['an unquoted value', '<div class=lead>']
  ])('never gets a second class attribute with %s', async (_name, open) => {
    const { after } = await filled(open);

    expect(classAttributes(after)).toBeLessThanOrEqual(1);
  });

  it('is left alone when it is an expression', async () => {
    const { after, skipped } = await filled(`<div class={on ? 'a' : 'b'}>`);

    expect(after).toBeUndefined();
    expect(skipped.length).toBe(1);
  });

  it.each([
    ['no value', '<div class>'],
    ['an unquoted value', '<div class=lead>']
  ])('is refused by a scoped rule with %s', async (_name, open) => {
    const out = await scopedRule(async () => `${open}x</div>\n`, AT, { color: 'red' });

    expect(out.ok).toBe(false);
  });
});
