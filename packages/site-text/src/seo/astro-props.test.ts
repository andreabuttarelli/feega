import { describe, expect, it } from 'vitest';
import { SeoKey, State } from './model';
import { astroPropsWriter } from './astro-props';

const PAGE = `---
import Layout from '../layouts/Layout.astro';
---

<Layout title="Acme" description="We build things">
  <h1>Hi</h1>
</Layout>
`;

describe('astro layout props', () => {
  it('reads the props of the layout component', () => {
    const read = astroPropsWriter.read(PAGE);

    expect(read[SeoKey.Title]).toEqual({ value: 'Acme', state: State.Literal });
    expect(read[SeoKey.Description].value).toBe('We build things');
    expect(read[SeoKey.Image].state).toBe(State.Absent);
  });

  it('rewrites a prop in place', () => {
    const out = astroPropsWriter.write(PAGE, { [SeoKey.Title]: 'Acme "Pro"' });

    expect(out).toEqual({ ok: true, text: PAGE.replace('"Acme"', '"Acme &quot;Pro&quot;"') });
  });

  it('adds missing props to the tag, inline', () => {
    const out = astroPropsWriter.write(PAGE, { [SeoKey.Image]: '/og.png', [SeoKey.Noindex]: 'true' });

    expect(out).toEqual({ ok: true, text: PAGE.replace('description="We build things">', 'description="We build things" image="/og.png" noindex>') });
  });

  it('adds missing props on their own line when the tag spans lines', () => {
    const page = `<Layout\n  title="Acme"\n>\n  <h1>Hi</h1>\n</Layout>\n`;
    const out = astroPropsWriter.write(page, { [SeoKey.Description]: 'Hello' });

    expect(out).toEqual({ ok: true, text: `<Layout\n  title="Acme"\n  description="Hello"\n>\n  <h1>Hi</h1>\n</Layout>\n` });
  });

  it('keeps the name the layout already uses for the image', () => {
    const page = `<Base title="a" ogImage="/a.png"><p/></Base>\n`;

    expect(astroPropsWriter.read(page)[SeoKey.Image].value).toBe('/a.png');
    expect(astroPropsWriter.write(page, { [SeoKey.Image]: '/b.png' })).toEqual({ ok: true, text: `<Base title="a" ogImage="/b.png"><p/></Base>\n` });
  });

  it('switches noindex off by removing the attribute', () => {
    const page = `<Layout title="a" noindex>\n</Layout>\n`;

    expect(astroPropsWriter.read(page)[SeoKey.Noindex].value).toBe('true');
    expect(astroPropsWriter.write(page, { [SeoKey.Noindex]: '' })).toEqual({ ok: true, text: `<Layout title="a">\n</Layout>\n` });
  });

  it('refuses a prop taken from a variable', () => {
    const page = `---\nconst title = 'x';\n---\n<Layout title={title}>\n</Layout>\n`;

    expect(astroPropsWriter.read(page)[SeoKey.Title].state).toBe(State.Dynamic);
    expect(astroPropsWriter.write(page, { [SeoKey.Title]: 'y' })).toMatchObject({ ok: false });
  });

  it('refuses a page with no layout component', () => {
    expect(astroPropsWriter.write('<h1>Hi</h1>\n', { [SeoKey.Title]: 'y' })).toMatchObject({ ok: false });
  });
});
