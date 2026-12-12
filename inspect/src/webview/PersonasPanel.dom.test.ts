import { avatarOf } from '@feega/cms-ui/pixel-avatar';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { Device, type BuyerPersona } from '../personas/persona';
import { personasView } from './personas-view.svelte';
import PersonasPanel from './PersonasPanel.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const mia: BuyerPersona = { slug: 'mia', name: 'Mia', role: 'Designer', companyType: 'Agency', goals: 'Find the price', frustrations: '', techSavvy: 3, device: Device.Desktop, patience: 3, priceSensitivity: 3, wouldPay: '', notes: '' };

function show(list: BuyerPersona[], onask?: (prompt: string) => void) {
  const view = personasView();
  const saved: BuyerPersona[] = [];
  const removed: string[] = [];
  view.connect({ save: (p) => saved.push(p), remove: (slug) => removed.push(slug), update: () => undefined, removeNote: () => undefined, reveal: () => undefined });
  view.listed(list);
  mounted = mount(PersonasPanel, { target: document.body, props: { view, onask } });
  flushSync();

  return { view, saved, removed };
}

const one = (testid: string) => document.querySelector(`[data-testid="${testid}"]`) as HTMLElement;
const all = (testid: string) => [...document.querySelectorAll(`[data-testid="${testid}"]`)] as HTMLElement[];

const pixelsOf = (seed: string) => {
  const { cells, color } = avatarOf(seed);

  return `${color}:${cells.flat().filter(Boolean).length}`;
};

const pixelsDrawn = (svg: Element | null) => {
  const rects = [...(svg?.querySelectorAll('rect') ?? [])];

  return `${rects[0]?.getAttribute('fill')}:${rects.length}`;
};

describe('personas cards', () => {
  it('shows a card per persona with its fields', () => {
    show([mia, { ...mia, slug: 'leo', name: 'Leo' }]);

    expect(all('persona-card')).toHaveLength(2);
    expect((one('persona-name') as HTMLInputElement).value).toBe('Mia');
    expect((one('persona-role') as HTMLInputElement).value).toBe('Designer');
  });

  it('says there are none and offers to add one', () => {
    show([]);

    expect(one('personas-empty')).not.toBeNull();
    expect(one('persona-add')).not.toBeNull();
  });

  it('saves the persona when a field is edited and left', () => {
    const { saved } = show([mia]);
    const role = one('persona-role') as HTMLInputElement;

    role.value = 'Head of design';
    role.dispatchEvent(new Event('input', { bubbles: true }));
    role.dispatchEvent(new Event('blur'));
    flushSync();

    expect(saved).toEqual([{ ...mia, role: 'Head of design' }]);
  });

  it('saves nothing when a field is left unchanged', () => {
    const { saved } = show([mia]);

    one('persona-role').dispatchEvent(new Event('blur'));

    expect(saved).toEqual([]);
  });

  it('saves a level picked in the segmented control', () => {
    const { saved } = show([mia]);
    const patience = all('segmented')[2].querySelectorAll('button')[0];

    patience.click();
    flushSync();

    expect(saved[0]).toMatchObject({ patience: 1 });
  });

  it('adds a blank persona', () => {
    const { saved } = show([mia]);

    one('persona-add').click();

    expect(saved[0]).toMatchObject({ slug: '', name: 'New persona' });
  });

  it('duplicates a persona under a new name', () => {
    const { saved } = show([mia]);

    one('persona-duplicate').click();

    expect(saved[0]).toMatchObject({ slug: '', name: 'Mia copy', role: 'Designer' });
  });

  it('deletes a persona by slug', () => {
    const { removed } = show([mia]);

    one('persona-delete').click();

    expect(removed).toEqual(['mia']);
  });

  it('asks the in-app agent to generate personas when it is wired', () => {
    const asked: string[] = [];
    show([], (prompt) => asked.push(prompt));

    one('persona-generate').click();

    expect(asked[0]).toContain('feega_personas_suggest');
  });

  it('copies the prompt when there is no in-app agent', async () => {
    const copied: string[] = [];
    Object.assign(navigator, { clipboard: { writeText: async (text: string) => void copied.push(text) } });
    show([]);

    one('persona-generate').click();

    expect(copied[0]).toContain('feega_personas_write');
  });

  it('shows the pixel avatar of the persona seed, or of its slug', () => {
    show([mia, { ...mia, slug: 'leo', name: 'Leo', seed: 'x1y2' }]);

    expect(all('pixel-avatar').map(pixelsDrawn)).toEqual([pixelsOf('mia'), pixelsOf('x1y2')]);
  });

  it('regenerates the avatar by saving a new seed, and nothing else', () => {
    const { saved } = show([mia]);

    one('persona-regenerate').click();

    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ ...mia });
    expect(saved[0].seed).toBeTruthy();
    expect(saved[0].seed).not.toBe('mia');
  });
});
