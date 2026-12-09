import { describe, expect, it } from 'vitest';
import { SeoKey, State } from './model';
import { nextAppWriter } from './next-app';

const PAGE = `import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Acme',
  description: 'We build things',
  openGraph: {
    images: ['/og.png']
  }
};

export default function Page() {
  return <h1>Hi</h1>;
}
`;

describe('next app router metadata', () => {
  it('reads literals from the metadata export', () => {
    const read = nextAppWriter.read(PAGE);

    expect(read[SeoKey.Title]).toEqual({ value: 'Acme', state: State.Literal });
    expect(read[SeoKey.Description].value).toBe('We build things');
    expect(read[SeoKey.Image].value).toBe('/og.png');
    expect(read[SeoKey.Canonical].state).toBe(State.Absent);
  });

  it('reads a title object and the robots flag', () => {
    const page = `export const metadata = { title: { default: 'Acme', template: '%s | Acme' }, robots: { index: false } };`;
    const read = nextAppWriter.read(page);

    expect(read[SeoKey.Title].value).toBe('Acme');
    expect(read[SeoKey.Noindex].value).toBe('true');
  });

  it('marks everything dynamic when metadata is generated', () => {
    const page = `export async function generateMetadata({ params }) {\n  return { title: params.slug };\n}\n`;

    expect(nextAppWriter.read(page)[SeoKey.Title].state).toBe(State.Dynamic);
    expect(nextAppWriter.write(page, { [SeoKey.Title]: 'x' })).toMatchObject({ ok: false });
  });

  it('replaces a literal and keeps its quotes and the rest of the file', () => {
    const out = nextAppWriter.write(PAGE, { [SeoKey.Title]: "It's Acme", [SeoKey.Image]: '/new.png' });

    expect(out).toEqual({ ok: true, text: PAGE.replace("'Acme'", "'It\\'s Acme'").replace("['/og.png']", "['/new.png']").replace("  }\n};", "  },\n  twitter: { images: ['/new.png'], card: 'summary_large_image' }\n};") });
  });

  it('adds the twitter image beside the open graph one', () => {
    const out = nextAppWriter.write(PAGE, { [SeoKey.Image]: '/new.png' });

    expect(out).toMatchObject({ ok: true, text: expect.stringContaining("twitter: { images: ['/new.png'], card: 'summary_large_image' }") });
  });

  it('inserts missing properties at the end of the object', () => {
    const out = nextAppWriter.write(PAGE, { [SeoKey.Canonical]: 'https://acme.com/', [SeoKey.Noindex]: 'true' });

    expect(out).toMatchObject({ ok: true, text: expect.stringContaining("  },\n  alternates: { canonical: 'https://acme.com/' },\n  robots: { index: false }\n};") });
  });

  it('removes a property when its value is cleared', () => {
    const out = nextAppWriter.write(PAGE, { [SeoKey.Description]: '' });

    expect(out).toEqual({ ok: true, text: PAGE.replace("  description: 'We build things',\n", '') });
  });

  it('creates the metadata export after the imports when the page has none', () => {
    const bare = `import Link from 'next/link';\n\nexport default function Page() {\n  return <Link href="/">Hi</Link>;\n}\n`;
    const out = nextAppWriter.write(bare, { [SeoKey.Title]: 'Home', [SeoKey.Description]: 'Welcome' });

    expect(out).toEqual({ ok: true, text: `import Link from 'next/link';\n\nexport const metadata = {\n  title: 'Home',\n  description: 'Welcome'\n};\n\nexport default function Page() {\n  return <Link href="/">Hi</Link>;\n}\n` });
  });

  it('refuses client components', () => {
    const page = `'use client';\n\nexport default function Page() {\n  return null;\n}\n`;

    expect(nextAppWriter.write(page, { [SeoKey.Title]: 'x' })).toEqual({ ok: false, reason: expect.stringContaining('client component') });
  });

  it('refuses to overwrite a computed value', () => {
    const page = `const name = 'x';\nexport const metadata = { title: name };\n`;

    expect(nextAppWriter.read(page)[SeoKey.Title].state).toBe(State.Dynamic);
    expect(nextAppWriter.write(page, { [SeoKey.Title]: 'y' })).toMatchObject({ ok: false });
  });

  it('switches robots written as a string', () => {
    const page = `export const metadata = { robots: 'noindex, nofollow' };\n`;

    expect(nextAppWriter.read(page)[SeoKey.Noindex].value).toBe('true');
    expect(nextAppWriter.write(page, { [SeoKey.Noindex]: '' })).toEqual({ ok: true, text: 'export const metadata = {};\n' });
  });
});
