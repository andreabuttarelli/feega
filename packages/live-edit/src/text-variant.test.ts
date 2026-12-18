import { describe, expect, it } from 'vitest';
import { DEFAULT_BREAKPOINTS, type Range } from './breakpoints';
import type { ReadFile } from './files';
import { Scope, scopedRule } from './scoped-rule';
import { TextStyle, textVariant, variantsOf, type RuleWriter } from './text-variant';
import type { LiveAt } from './class-patch';

const PHONE: Range = { low: null, high: 768 };
const TABLET: Range = { low: 768, high: 1024 };
const XL: Range = { low: 1536, high: null };
const FILE = 'src/routes/+page.svelte';

const atOf = (source: string, marker: string): LiveAt => {
  const offset = source.indexOf(marker);
  const before = source.slice(0, offset).split('\n');
  return { file: FILE, line: before.length, col: before.at(-1)!.length + 1 };
};

const reading = (files: Record<string, string>): ReadFile => async (path) => files[path] ?? null;

const refuses: RuleWriter = async () => ({ ok: false, reason: 'no stylesheet' });

const scoped: RuleWriter = async (read, at, css, media) => {
  const out = await scopedRule(read, at, css, undefined, Scope.Class, undefined, undefined, media);
  return out.ok ? { ok: true, changes: [out.change] } : out;
};

const run = (source: string, marker: string, value: string, was: string, range: Range, style = TextStyle.Tailwind, rules: RuleWriter = refuses) =>
  textVariant(reading({ [FILE]: source }), { at: atOf(source, marker), value, was, range, set: DEFAULT_BREAKPOINTS, style, rules });

const afterWrite = async (source: string, marker: string, value: string, was: string, range: Range, style = TextStyle.Tailwind, rules: RuleWriter = refuses) => {
  const out = await run(source, marker, value, was, range, style, rules);
  if (!out.ok) {
    throw new Error(out.reason);
  }
  return out.changes.at(-1)?.after ?? source;
};

const HEADING = '<h1 id="title" class="text-5xl">Plan your launch</h1>';

describe('textVariant with Tailwind', () => {
  it('wraps the base and adds a phone variant', async () => {
    expect(await afterWrite(HEADING, '<h1', 'Plan', 'Plan your launch', PHONE)).toBe(
      '<h1 id="title" class="text-5xl"><span class="max-md:hidden">Plan your launch</span><span class="hidden max-md:inline">Plan</span></h1>'
    );
  });

  it('writes the tablet range and hides the base on it', async () => {
    const out = await afterWrite(HEADING, '<h1', 'Plan it', 'Plan your launch', TABLET);
    expect(out).toContain('<span class="md:max-lg:hidden">Plan your launch</span>');
    expect(out).toContain('<span class="hidden md:max-lg:inline">Plan it</span>');
  });

  it('writes the XL range', async () => {
    const out = await afterWrite(HEADING, '<h1', 'Plan big', 'Plan your launch', XL);
    expect(out).toContain('<span class="2xl:hidden">Plan your launch</span>');
    expect(out).toContain('<span class="hidden 2xl:inline">Plan big</span>');
  });

  it('combines the ranges when a second variant arrives', async () => {
    const first = await afterWrite(HEADING, '<h1', 'Plan', 'Plan your launch', PHONE);
    const out = await afterWrite(first, '<span class="max-md:hidden"', 'Plan it', 'Plan your launch', TABLET);
    expect(out).toBe(
      '<h1 id="title" class="text-5xl"><span class="max-md:hidden md:max-lg:hidden">Plan your launch</span><span class="hidden max-md:inline">Plan</span><span class="hidden md:max-lg:inline">Plan it</span></h1>'
    );
  });

  it('updates the variant it is edited from', async () => {
    const first = await afterWrite(HEADING, '<h1', 'Plan', 'Plan your launch', PHONE);
    const out = await afterWrite(first, '<span class="hidden max-md:inline"', 'Go', 'Plan', PHONE);
    expect(out).toContain('<span class="hidden max-md:inline">Go</span>');
    expect(out).toContain('<span class="max-md:hidden">Plan your launch</span>');
  });

  it('removes a variant that becomes the base text and unwraps the last one', async () => {
    const first = await afterWrite(HEADING, '<h1', 'Plan', 'Plan your launch', PHONE);
    const out = await afterWrite(first, '<span class="hidden max-md:inline"', 'Plan your launch', 'Plan', PHONE);
    expect(out).toBe(HEADING);
  });

  it('keeps the other variants when one is removed', async () => {
    const phone = await afterWrite(HEADING, '<h1', 'Plan', 'Plan your launch', PHONE);
    const both = await afterWrite(phone, '<span class="max-md:hidden"', 'Plan it', 'Plan your launch', TABLET);
    const out = await afterWrite(both, '<span class="hidden max-md:inline"', 'Plan your launch', 'Plan', PHONE);
    expect(out).toBe('<h1 id="title" class="text-5xl"><span class="md:max-lg:hidden">Plan your launch</span><span class="hidden md:max-lg:inline">Plan it</span></h1>');
  });

  it('writes nothing when the text does not change', async () => {
    expect(await run(HEADING, '<h1', 'Plan your launch', 'Plan your launch', PHONE)).toEqual({ ok: true, changes: [] });
  });

  it('refuses text that comes from an expression', async () => {
    expect((await run('<h2>{plans[0].name}</h2>', '<h2', 'Go', 'Starter', PHONE)).ok).toBe(false);
  });

  it('refuses markup characters in the new text', async () => {
    expect((await run(HEADING, '<h1', 'a < b', 'Plan your launch', PHONE)).ok).toBe(false);
  });

  it('refuses a text that no longer matches the source', async () => {
    expect((await run(HEADING, '<h1', 'Plan', 'Something else', PHONE)).ok).toBe(false);
  });

  it('writes className in JSX', async () => {
    const source = 'export const A = () => <h1 className="text-5xl">Plan your launch</h1>;';
    const written = await textVariant(reading({ 'a.tsx': source }), { at: { file: 'a.tsx', line: 1, col: 24 }, value: 'Plan', was: 'Plan your launch', range: PHONE, set: DEFAULT_BREAKPOINTS, style: TextStyle.Tailwind, rules: refuses });
    const out = written.ok ? written.changes[0].after : '';
    expect(out).toContain('<span className="max-md:hidden">Plan your launch</span>');
    expect(out).toContain('<span className="hidden max-md:inline">Plan</span>');
  });

  it('keeps classes added by hand to a variant span', async () => {
    const first = await afterWrite(HEADING, '<h1', 'Plan', 'Plan your launch', PHONE);
    const edited = first.replace('class="hidden max-md:inline"', 'class="font-bold hidden max-md:inline"');
    const out = await afterWrite(edited, '<span class="font-bold', 'Go', 'Plan', PHONE);
    expect(out).toContain('<span class="font-bold hidden max-md:inline">Go</span>');
  });
});

const CSS_PAGE = '<h1 id="title" class="title">Plan your launch</h1>\n\n<style>\n  .title {\n    font-size: 48px;\n  }\n</style>\n';

describe('textVariant with scoped CSS', () => {
  it('writes classes and media rules next to the heading rule', async () => {
    const out = await afterWrite(CSS_PAGE, '<h1', 'Plan', 'Plan your launch', PHONE, TextStyle.Css, scoped);
    expect(out).toContain('<h1 id="title" class="title"><span class="title-base">Plan your launch</span><span class="title-phone">Plan</span></h1>');
    expect(out).toContain('.title-phone {\n    display: none;\n  }');
    expect(out).toContain('@media (max-width: 767px) {\n    .title-base {\n      display: none;\n    }\n    .title-phone {\n      display: inline;\n    }\n  }');
    expect(out).toContain('.title {\n    font-size: 48px;\n  }');
  });

  it('adds a tablet variant beside the phone one', async () => {
    const phone = await afterWrite(CSS_PAGE, '<h1', 'Plan', 'Plan your launch', PHONE, TextStyle.Css, scoped);
    const out = await afterWrite(phone, '<span class="title-base"', 'Plan it', 'Plan your launch', TABLET, TextStyle.Css, scoped);
    expect(out).toContain('<span class="title-tablet">Plan it</span>');
    expect(out).toContain('@media (min-width: 768px) and (max-width: 1023px) {\n    .title-base {\n      display: none;\n    }\n    .title-tablet {\n      display: inline;\n    }\n  }');
    expect(out).toContain('@media (max-width: 767px)');
  });

  it('updates a variant without touching the rules', async () => {
    const phone = await afterWrite(CSS_PAGE, '<h1', 'Plan', 'Plan your launch', PHONE, TextStyle.Css, scoped);
    const out = await afterWrite(phone, '<span class="title-phone"', 'Go', 'Plan', PHONE, TextStyle.Css, scoped);
    expect(out).toBe(phone.replace('>Plan</span>', '>Go</span>'));
  });

  it('removes the variant, its rules and the wrapper when it matches the base', async () => {
    const phone = await afterWrite(CSS_PAGE, '<h1', 'Plan', 'Plan your launch', PHONE, TextStyle.Css, scoped);
    const out = await afterWrite(phone, '<span class="title-phone"', 'Plan your launch', 'Plan', PHONE, TextStyle.Css, scoped);
    expect(out).toBe(CSS_PAGE);
  });

  it('refuses when the file cannot hold a stylesheet rule', async () => {
    expect((await run(CSS_PAGE, '<h1', 'Plan', 'Plan your launch', PHONE, TextStyle.Css, refuses)).ok).toBe(false);
  });

  it('gives a second heading its own class names', async () => {
    const page = CSS_PAGE.replace('\n<style>', '<h2 class="title">Other</h2>\n\n<style>');
    const first = await afterWrite(page, '<h1', 'Plan', 'Plan your launch', PHONE, TextStyle.Css, scoped);
    const out = await afterWrite(first, '<h2', 'Oth', 'Other', PHONE, TextStyle.Css, scoped);
    expect(out).toContain('class="title-2-phone"');
  });
});

describe('variantsOf', () => {
  it('reads the base and each device text from the group or any span of it', async () => {
    const phone = await afterWrite(HEADING, '<h1', 'Plan', 'Plan your launch', PHONE);
    const expected = { base: 'Plan your launch', devices: [{ device: 'phone', text: 'Plan' }] };
    expect(await variantsOf(reading({ [FILE]: phone }), atOf(phone, '<h1'), DEFAULT_BREAKPOINTS, TextStyle.Tailwind)).toEqual(expected);
    expect(await variantsOf(reading({ [FILE]: phone }), atOf(phone, '<span class="hidden'), DEFAULT_BREAKPOINTS, TextStyle.Tailwind)).toEqual(expected);
  });

  it('reads a scoped CSS group', async () => {
    const phone = await afterWrite(CSS_PAGE, '<h1', 'Plan', 'Plan your launch', PHONE, TextStyle.Css, scoped);
    expect(await variantsOf(reading({ [FILE]: phone }), atOf(phone, '<h1'), DEFAULT_BREAKPOINTS, TextStyle.Css)).toEqual({ base: 'Plan your launch', devices: [{ device: 'phone', text: 'Plan' }] });
  });

  it('is null for plain text', async () => {
    expect(await variantsOf(reading({ [FILE]: HEADING }), atOf(HEADING, '<h1'), DEFAULT_BREAKPOINTS, TextStyle.Tailwind)).toBeNull();
  });
});
