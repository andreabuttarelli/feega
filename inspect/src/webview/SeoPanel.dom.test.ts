import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Framework, Origin, SeoKey, type Seo } from '@feega/site-text/seo/index';
import SeoPanel from '../../../packages/cms-ui/src/SeoPanel.svelte';

const LONG_TITLE = 'a'.repeat(61);
const LOCK_TIP = 'Set by the developer, edit it in code';

const seoOf = (fields: Partial<Record<SeoKey, { value: string; origin: Origin }>>): Seo => ({
  framework: Framework.SvelteKit,
  file: 'src/routes/+page.svelte',
  fields: Object.entries(fields).map(([key, field]) => ({ key: key as SeoKey, state: 'literal', note: '', ...field }))
}) as unknown as Seo;

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const shown = (seo: Seo, onsave = vi.fn()) => {
  mounted = mount(SeoPanel, { target: document.body, props: { seo, route: '/', origin: 'https://acme.com', base: 'https://acme.com', developer: true, uploads: true, onsave, onupload: () => undefined } });
  flushSync();
  return onsave;
};

const byId = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement;

describe('the SEO panel', () => {
  it('opens with the preview first and the advanced fields folded', () => {
    shown(seoOf({ [SeoKey.Title]: { value: 'Home', origin: Origin.Page } }));

    const order = [...document.querySelectorAll('[data-testid^="seo-section-"]')].map((section) => section.getAttribute('data-testid'));

    expect(order).toEqual(['seo-section-preview', 'seo-section-search', 'seo-section-social', 'seo-section-advanced']);
    expect(byId('seo-google')).not.toBeNull();
    expect(byId('seo-canonical')).toBeNull();

    byId('seo-toggle-advanced').click();
    flushSync();

    expect(byId('seo-canonical')).not.toBeNull();
    expect(byId('seo-noindex')).not.toBeNull();
    expect(byId('seo-video')).not.toBeNull();
  });

  it('previews on four networks', () => {
    shown(seoOf({}));

    expect([...document.querySelectorAll('[data-testid="seo-network"]')].map((tab) => tab.textContent)).toEqual(['Google', 'X', 'LinkedIn', 'WhatsApp']);
  });

  it('counts right in the label row and flags a title that is too long', () => {
    shown(seoOf({ [SeoKey.Title]: { value: LONG_TITLE, origin: Origin.Page } }));

    const count = byId(`seo-count-${SeoKey.Title}`);

    expect(count.textContent).toBe('61/60');
    expect(count.getAttribute('data-state')).toBe('long');
    expect(count.parentElement?.classList.contains('head')).toBe(true);
  });

  it('shows a locked value as plain text with one lock and no chip', () => {
    shown(seoOf({ [SeoKey.Title]: { value: 'Computed in code', origin: Origin.Locked } }));

    const title = byId('seo-title');

    expect(title.tagName).toBe('P');
    expect(title.textContent).toBe('Computed in code');
    expect(byId(`seo-lock-${SeoKey.Title}`).getAttribute('title')).toBe(LOCK_TIP);
    expect(document.querySelector('.badge')).toBeNull();
    expect(document.body.textContent).not.toContain('Locked');
  });

  it('shows a share value equal to the search value as a same as placeholder', () => {
    const onsave = shown(seoOf({ [SeoKey.Title]: { value: 'Home', origin: Origin.Page }, [SeoKey.OgTitle]: { value: 'Home', origin: Origin.Page } }));

    const share = byId('seo-og-title') as HTMLInputElement;

    expect(share.value).toBe('');
    expect(share.placeholder).toBe('Same as title');

    share.dispatchEvent(new Event('blur'));

    expect(onsave).not.toHaveBeenCalled();
  });

  it('saves an edited title on blur', () => {
    const onsave = shown(seoOf({ [SeoKey.Title]: { value: 'Home', origin: Origin.Page } }));

    const title = byId('seo-title') as HTMLInputElement;
    title.value = 'Welcome';
    title.dispatchEvent(new Event('input'));
    title.dispatchEvent(new Event('blur'));

    expect(onsave).toHaveBeenCalledWith({ [SeoKey.Title]: 'Welcome' });
  });
});
