import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Framework, Origin, SeoKey, type Seo } from '@feega/site-text/seo/index';
import SeoPanel from '../../../packages/cms-ui/src/SeoPanel.svelte';

const seoOf = (title: string): Seo => ({ framework: Framework.SvelteKit, file: 'src/routes/+page.svelte', fields: [{ key: SeoKey.Title, state: 'literal', note: '', value: title, origin: Origin.Page }] }) as unknown as Seo;

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const titleInput = () => document.querySelector<HTMLInputElement>('[data-testid="seo-title"]')!;

function open(onsave = vi.fn()) {
  const props = $state({ seo: seoOf('Home') as Seo | null });
  mounted = mount(SeoPanel, { target: document.body, props: { get seo() { return props.seo; }, route: '/', origin: 'https://acme.com', base: 'https://acme.com', developer: true, uploads: true, onsave, onupload: () => undefined } });
  flushSync();

  return { props, onsave };
}

describe('the SEO panel keeps what the person is typing', () => {
  it('an answer from the host does not wipe a title being typed', () => {
    const { props } = open();
    titleInput().value = 'Home sw';
    titleInput().dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();

    props.seo = seoOf('Home page');
    flushSync();

    expect(titleInput().value).toBe('Home sw');
  });

  it('a saved title stays on screen until the host confirms it', () => {
    const { props, onsave } = open();
    titleInput().value = 'New title';
    titleInput().dispatchEvent(new Event('input', { bubbles: true }));
    titleInput().dispatchEvent(new Event('blur'));
    flushSync();

    expect(onsave).toHaveBeenCalledWith({ [SeoKey.Title]: 'New title' });
    expect(titleInput().value).toBe('New title');

    props.seo = seoOf('New title');
    flushSync();

    expect(titleInput().value).toBe('New title');
  });
});
