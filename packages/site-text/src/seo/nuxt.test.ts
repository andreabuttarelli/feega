import { describe, expect, it } from 'vitest';
import { SeoKey, State } from './model';
import { nuxtWriter } from './nuxt';

const PAGE = `<script setup lang="ts">
useSeoMeta({
  title: 'Acme',
  description: 'We build things',
  ogImage: '/og.png'
});
</script>

<template>
  <h1>Hi</h1>
</template>
`;

describe('nuxt head', () => {
  it('reads useSeoMeta', () => {
    const read = nuxtWriter.read(PAGE);

    expect(read[SeoKey.Title]).toEqual({ value: 'Acme', state: State.Literal });
    expect(read[SeoKey.Image].value).toBe('/og.png');
  });

  it('reads useHead title, meta and links', () => {
    const page = `<script setup>\nuseHead({\n  title: 'Acme',\n  meta: [{ name: 'description', content: 'Hello' }, { name: 'robots', content: 'noindex' }],\n  link: [{ rel: 'canonical', href: 'https://a.co/' }]\n});\n</script>\n`;
    const read = nuxtWriter.read(page);

    expect(read[SeoKey.Description].value).toBe('Hello');
    expect(read[SeoKey.Canonical].value).toBe('https://a.co/');
    expect(read[SeoKey.Noindex].value).toBe('true');
  });

  it('rewrites a value in place and adds missing ones to useSeoMeta', () => {
    const out = nuxtWriter.write(PAGE, { [SeoKey.Title]: 'New', [SeoKey.Noindex]: 'true' });

    expect(out).toEqual({ ok: true, text: PAGE.replace("'Acme'", "'New'").replace("  ogImage: '/og.png'\n", "  ogImage: '/og.png',\n  robots: 'noindex'\n") });
  });

  it('writes the social image to the open graph and twitter keys', () => {
    const out = nuxtWriter.write(PAGE, { [SeoKey.Image]: '/new.png' });

    expect(out).toMatchObject({ ok: true, text: expect.stringContaining("ogImage: '/new.png',\n  twitterImage: '/new.png'") });
  });

  it('updates a useHead meta entry where it lives', () => {
    const page = `<script setup>\nuseHead({\n  meta: [{ name: 'description', content: 'Hello' }]\n});\n</script>\n`;
    const out = nuxtWriter.write(page, { [SeoKey.Description]: 'Bye' });

    expect(out).toEqual({ ok: true, text: page.replace('Hello', 'Bye') });
  });

  it('puts the canonical link in useHead', () => {
    const out = nuxtWriter.write(PAGE, { [SeoKey.Canonical]: 'https://a.co/' });

    expect(out).toMatchObject({ ok: true, text: expect.stringContaining("useHead({\n  link: [{ rel: 'canonical', href: 'https://a.co/' }]\n});") });
  });

  it('adds a script setup when the page has none', () => {
    const bare = `<template>\n  <h1>Hi</h1>\n</template>\n`;
    const out = nuxtWriter.write(bare, { [SeoKey.Title]: 'Home' });

    expect(out).toEqual({ ok: true, text: `<script setup>\nuseSeoMeta({\n  title: 'Home'\n});\n</script>\n\n<template>\n  <h1>Hi</h1>\n</template>\n` });
  });

  it('refuses computed values', () => {
    const page = `<script setup>\nuseSeoMeta({ title: t('x') });\n</script>\n`;

    expect(nuxtWriter.read(page)[SeoKey.Title].state).toBe(State.Dynamic);
    expect(nuxtWriter.write(page, { [SeoKey.Title]: 'y' })).toMatchObject({ ok: false });
  });
});
