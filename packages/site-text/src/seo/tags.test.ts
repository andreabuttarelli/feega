import { describe, expect, it } from 'vitest';
import { htmlWriter, nextPagesWriter, svelteWriter } from './dialects';
import { SeoKey, State } from './model';

const HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Acme &amp; Co</title>
    <meta name="description" content="We build things">
    <meta property="og:image" content="/og.png">
  </head>
  <body><h1>Hi</h1></body>
</html>
`;

describe('html head', () => {
  it('reads the tags with entities decoded', () => {
    const read = htmlWriter.read(HTML);

    expect(read[SeoKey.Title]).toEqual({ value: 'Acme & Co', state: State.Literal });
    expect(read[SeoKey.Description].value).toBe('We build things');
    expect(read[SeoKey.Image].value).toBe('/og.png');
    expect(read[SeoKey.Canonical].state).toBe(State.Absent);
  });

  it('rewrites the title and description in place and keeps the rest byte for byte', () => {
    const out = htmlWriter.write(HTML, { [SeoKey.Title]: 'New <title>', [SeoKey.Description]: 'Short "one"' });

    expect(out).toEqual({ ok: true, text: HTML.replace('Acme &amp; Co', 'New &lt;title&gt;').replace('We build things', 'Short &quot;one&quot;') });
  });

  it('inserts missing tags before the closing head with the siblings indent and style', () => {
    const out = htmlWriter.write(HTML, { [SeoKey.Canonical]: 'https://acme.com/', [SeoKey.Noindex]: 'true' });

    expect(out).toEqual({ ok: true, text: HTML.replace('  </head>', '    <link rel="canonical" href="https://acme.com/">\n    <meta name="robots" content="noindex">\n  </head>') });
  });

  it('writes the social image to open graph and twitter and adds the large card', () => {
    const out = htmlWriter.write(HTML, { [SeoKey.Image]: '/new.png' });

    expect(out).toMatchObject({ ok: true, text: expect.stringContaining('<meta property="og:image" content="/new.png">') });
    expect(out).toMatchObject({ text: expect.stringContaining('<meta name="twitter:image" content="/new.png">') });
    expect(out).toMatchObject({ text: expect.stringContaining('<meta name="twitter:card" content="summary_large_image">') });
  });

  it('removes a tag when its value is cleared', () => {
    const out = htmlWriter.write(HTML, { [SeoKey.Description]: '' });

    expect(out).toEqual({ ok: true, text: HTML.replace('    <meta name="description" content="We build things">\n', '') });
  });

  it('keeps other robots directives when noindex is switched', () => {
    const page = HTML.replace('</head>', '<meta name="robots" content="noindex, nofollow"></head>');
    const read = htmlWriter.read(page);
    const out = htmlWriter.write(page, { [SeoKey.Noindex]: '' });

    expect(read[SeoKey.Noindex].value).toBe('true');
    expect(out).toMatchObject({ ok: true, text: expect.stringContaining('content="nofollow"') });
  });

  it('refuses a page without a head', () => {
    expect(htmlWriter.write('<h1>x</h1>', { [SeoKey.Title]: 'a' })).toMatchObject({ ok: false });
  });
});

const SVELTE = `<script lang="ts">
  let count = 0;
</script>

<svelte:head>
  <title>Home</title>
  <meta name="description" content="Hello" />
</svelte:head>

<h1>Hi</h1>
`;

describe('svelte head', () => {
  it('rewrites a value and keeps formatting', () => {
    const out = svelteWriter.write(SVELTE, { [SeoKey.Title]: 'Welcome {home}' });

    expect(out).toEqual({ ok: true, text: SVELTE.replace('Home', 'Welcome &#123;home&#125;') });
  });

  it('reads a title built with an expression as dynamic and refuses to write it', () => {
    const page = SVELTE.replace('Home', '{data.title}');

    expect(svelteWriter.read(page)[SeoKey.Title].state).toBe(State.Dynamic);
    expect(svelteWriter.write(page, { [SeoKey.Title]: 'x' })).toMatchObject({ ok: false });
  });

  it('inserts a missing tag with the self closing style of its siblings', () => {
    const out = svelteWriter.write(SVELTE, { [SeoKey.Canonical]: 'https://a.co/' });

    expect(out).toEqual({ ok: true, text: SVELTE.replace('</svelte:head>', '  <link rel="canonical" href="https://a.co/" />\n</svelte:head>') });
  });

  it('creates the head after the script block when the page has none', () => {
    const bare = `<script>\n  let a = 1;\n</script>\n\n<h1>Hi</h1>\n`;
    const out = svelteWriter.write(bare, { [SeoKey.Title]: 'Hi' });

    expect(out).toEqual({ ok: true, text: `<script>\n  let a = 1;\n</script>\n\n<svelte:head>\n  <title>Hi</title>\n</svelte:head>\n\n<h1>Hi</h1>\n` });
  });

  it('creates the head at the top of a page without a script', () => {
    const out = svelteWriter.write('<h1>Hi</h1>\n', { [SeoKey.Title]: 'Hi' });

    expect(out).toEqual({ ok: true, text: `<svelte:head>\n  <title>Hi</title>\n</svelte:head>\n\n<h1>Hi</h1>\n` });
  });
});

const NEXT = `import Head from 'next/head';

export default function Home() {
  return (
    <>
      <Head>
        <title>Home</title>
        <meta name="description" content="Hello" />
      </Head>
      <h1>Hi</h1>
    </>
  );
}
`;

describe('next pages head', () => {
  it('reads and rewrites inside next/head', () => {
    const out = nextPagesWriter.write(NEXT, { [SeoKey.Description]: 'Bye' });

    expect(nextPagesWriter.read(NEXT)[SeoKey.Title].value).toBe('Home');
    expect(out).toEqual({ ok: true, text: NEXT.replace('Hello', 'Bye') });
  });

  it('adds the head and its import when the page has none', () => {
    const bare = `import { useState } from 'react';\n\nexport default function Home() {\n  return (\n    <main>\n      <h1>Hi</h1>\n    </main>\n  );\n}\n`;
    const out = nextPagesWriter.write(bare, { [SeoKey.Title]: 'Home' });

    expect(out).toEqual({ ok: true, text: `import { useState } from 'react';\nimport Head from 'next/head';\n\nexport default function Home() {\n  return (\n    <main>\n      <Head>\n        <title>Home</title>\n      </Head>\n      <h1>Hi</h1>\n    </main>\n  );\n}\n` });
  });
});
