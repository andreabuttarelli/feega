import { describe, expect, it } from 'vitest';
import { literalText } from './literal-text';

const UNMATCHED_TEXT = 'no longer';

const FILE = 'src/Hero.svelte';
const SOURCE = `<section class="hero">
  <h1 class="title">
    Ship faster
  </h1>
  <p>{subtitle}</p>
  <a href="/">Get <b>started</b></a>
</section>
`;

const read = async () => SOURCE;

describe('literalText', () => {
  it('rewrites only the literal text, keeping the whitespace around it', async () => {
    const out = await literalText(read, { file: FILE, line: 2, col: 3 }, 'Ship today');

    expect(out.ok).toBe(true);
    const after = out.ok ? out.changes[0].after : '';
    expect(after.split('\n').filter((l, i) => l !== SOURCE.split('\n')[i])).toEqual(['    Ship today']);
  });

  it('refuses an expression and says where it is', async () => {
    const out = await literalText(read, { file: FILE, line: 5, col: 3 }, 'x');

    expect(out).toEqual({ ok: false, reason: 'This text comes from `{subtitle}`: edit it in src/Hero.svelte:5', at: { file: FILE, line: 5, col: 6 } });
  });

  it('points at the definition of the data an each block reads', async () => {
    const page = `<script>
  import { AGENT_LOGOS } from './home';
</script>

<ul>
  {#each AGENT_LOGOS as logo (logo.file)}<li>{logo.name}</li>{/each}
</ul>
`;
    const home = `export const TITLE = 'x';\n\nexport const AGENT_LOGOS = [\n  { file: 'a.svg' }\n];\n`;
    const all: Record<string, string> = { 'src/Page.svelte': page, 'src/home.ts': home };
    const out = await literalText(async (p) => all[p] ?? null, { file: 'src/Page.svelte', line: 5, col: 1 }, 'x');

    expect(out).toEqual({ ok: false, reason: 'This text comes from data: `AGENT_LOGOS` (home.ts:3).', at: { file: 'src/home.ts', line: 3, col: 14 } });
  });

  it('points at data declared in the same file', async () => {
    const page = `<script>\n  const items = ['a'];\n</script>\n\n<ul>{#each items as i}<li>{i}</li>{/each}</ul>\n`;
    const out = await literalText(async () => page, { file: 'src/Page.svelte', line: 5, col: 1 }, 'x');

    expect(out).toEqual({ ok: false, reason: 'This text comes from data: `items` (Page.svelte:2).', at: { file: 'src/Page.svelte', line: 2, col: 9 } });
  });

  it('refuses text mixed with markup', async () => {
    const out = await literalText(read, { file: FILE, line: 6, col: 3 }, 'x');

    expect(out.ok).toBe(false);
  });

  it('writes the new text into the constant a child reads', async () => {
    const page = `const TITLE = 'Plan launches';\n\nexport const Hero = () => (\n  <h1>{TITLE}</h1>\n);\n`;
    const out = await literalText(async () => page, { file: 'src/Hero.tsx', line: 4, col: 3 }, 'Plan better launches');

    expect(out).toEqual({ ok: true, changes: [{ path: 'src/Hero.tsx', before: page, after: page.replace('Plan launches', 'Plan better launches') }] });
  });

  it('writes the new text into a constant imported from another file', async () => {
    const page = `import { TITLE } from './copy';\nexport const Hero = () => <h1>{TITLE}</h1>;\n`;
    const copy = `export const TITLE = "Plan launches";\n`;
    const all: Record<string, string> = { 'src/Hero.tsx': page, 'src/copy.ts': copy };
    const out = await literalText(async (p) => all[p] ?? null, { file: 'src/Hero.tsx', line: 2, col: 27 }, 'Ship');

    expect(out).toEqual({ ok: true, changes: [{ path: 'src/copy.ts', before: copy, after: `export const TITLE = "Ship";\n` }] });
  });

  it('refuses text that comes from a prop', async () => {
    const page = `export const Hero = ({ title }) => <h1>{title}</h1>;\n`;
    const out = await literalText(async () => page, { file: 'src/Hero.tsx', line: 1, col: 37 }, 'x');

    expect(out.ok).toBe(false);
  });

  it('refuses text read from a member of an object', async () => {
    const page = `const PLANS = [{ name: 'a' }];\nexport const Hero = () => <h1>{PLANS[0].name}</h1>;\n`;
    const out = await literalText(async () => page, { file: 'src/Hero.tsx', line: 2, col: 30 }, 'x');

    expect(out.ok).toBe(false);
  });

  it('writes a changed segment between inline elements and leaves the rest', async () => {
    const page = `<h1>Build <span class="hot">fast</span> today</h1>\n`;
    const was = 'Build fast today';
    const read = async () => page;
    const inSpan = await literalText(read, { file: FILE, line: 1, col: 1 }, 'Build faster today', was);
    const outside = await literalText(read, { file: FILE, line: 1, col: 1 }, 'Make fast today', was);

    expect(inSpan.ok && inSpan.changes[0].after).toBe(`<h1>Build <span class="hot">faster</span> today</h1>\n`);
    expect(outside.ok && outside.changes[0].after).toBe(`<h1>Make <span class="hot">fast</span> today</h1>\n`);
  });

  it('refuses a change that spans several segments', async () => {
    const page = `<h1>Build <span>fast</span> today</h1>\n`;
    const out = await literalText(async () => page, { file: FILE, line: 1, col: 1 }, 'Make slow today', 'Build fast today');

    expect(out.ok).toBe(false);
  });

  it('writes a line break for a newline typed with shift enter', async () => {
    const page = `<p>One two</p>\n`;
    const out = await literalText(async () => page, { file: FILE, line: 1, col: 1 }, 'One\ntwo');

    expect(out.ok && out.changes[0].after).toBe(`<p>One<br />two</p>\n`);
  });
  it('refuses a plain text that is no longer what was on screen when typing started', async () => {
    const poster = `<p>Pricing that stays simple</p>\n`;
    const out = await literalText(async () => poster, { file: FILE, line: 1, col: 1 }, 'plans and prices', 'pricing');

    expect(out.ok).toBe(false);
    expect(out.ok ? '' : out.reason).toContain(UNMATCHED_TEXT);
  });

  it('writes a plain text when the source still holds what was on screen', async () => {
    const page = `<h1>Fish &amp; chips</h1>\n`;
    const out = await literalText(async () => page, { file: FILE, line: 1, col: 1 }, 'Fish only', 'Fish & chips');

    expect(out.ok && out.changes[0].after).toBe(`<h1>Fish only</h1>\n`);
  });

  it('rewrites text after a nested tag of the same name', async () => {
    const page = '<div>Hello<div>x</div>World</div>\n';
    const out = await literalText(async () => page, { file: 'a.svelte', line: 1, col: 1 }, 'HelloxWORLD', 'HelloxWorld');

    expect(out.ok && out.changes[0].after).toBe('<div>Hello<div>x</div>WORLD</div>\n');
  });
});

describe('React Native elements', () => {
  const SCREEN = `import { Pressable, StyleSheet, Text } from 'react-native';

export default function Paywall() {
  return (
    <Pressable onPress={go}>
      <Text style={styles.title}>Your agents, always on</Text>
      <Text style={styles.hint}>{hint}</Text>
    </Pressable>
  );
}
`;

  it('rewrites the literal text of a Text, keeping its props', async () => {
    const out = await literalText(async () => SCREEN, { file: 'app/paywall.tsx', line: 6, col: 7 }, 'Your agents, all night');

    expect(out.ok && out.changes[0].after).toBe(SCREEN.replace('always on', 'all night'));
  });

  it('refuses a Text that shows an expression and says where it is', async () => {
    const out = await literalText(async () => SCREEN, { file: 'app/paywall.tsx', line: 7, col: 7 }, 'x');

    expect(out.ok).toBe(false);
    expect(out.ok ? '' : out.reason).toContain('{hint}');
  });

  it('rewrites the text of a component written over several lines', async () => {
    const page = `export default function Home() {\n  return (\n    <ThemedText type="code" style={styles.code}>\n      get started\n    </ThemedText>\n  );\n}\n`;
    const out = await literalText(async () => page, { file: 'src/app/index.tsx', line: 3, col: 5 }, 'start here');

    expect(out.ok && out.changes[0].after).toBe(page.replace('get started', 'start here'));
  });
});

describe('literalText, text around an inline component', () => {
  const title = `<span class="line quiet">watch it <span class="avatar">{#if mounted}<Face seed={SEED} />{/if}</span> get better.</span>
`;
  const readTitle = async () => title;
  const at = { file: 'src/Title.svelte', line: 1, col: 1 };

  it('keeps the component and rewrites the words before it', async () => {
    const out = await literalText(readTitle, at, 'look at it get better.', 'watch it get better.');

    expect(out.ok).toBe(true);
    expect(out.ok ? out.changes[0].after : '').toBe(title.replace('watch it ', 'look at it '));
  });

  it('keeps the component and rewrites the words after it', async () => {
    const out = await literalText(readTitle, at, 'watch it get worse.', 'watch it get better.');

    expect(out.ok).toBe(true);
    expect(out.ok ? out.changes[0].after : '').toBe(title.replace('better', 'worse'));
  });

  it('says the change spans the component when words on both sides change', async () => {
    const out = await literalText(readTitle, at, 'look at it get worse.', 'watch it get better.');

    expect(out).toEqual({ ok: false, reason: 'src/Title.svelte:1: the text does not match the source, or the change spans several parts' });
  });
});
