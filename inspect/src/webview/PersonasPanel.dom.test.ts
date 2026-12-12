import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { Device, type BuyerPersona } from '../personas/persona';
import { personasView } from './personas-view.svelte';
import PersonasPanel from './PersonasPanel.svelte';
import { ANIMAL_COUNT } from './pixel-animals';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const mia: BuyerPersona = { slug: 'mia', name: 'Mia', role: 'Designer', companyType: 'Agency', goals: 'Find the price', frustrations: '', techSavvy: 3, device: Device.Desktop, patience: 3, priceSensitivity: 3, wouldPay: '', notes: '' };

function show(list: BuyerPersona[], onask?: (prompt: string) => void, onstart?: () => void) {
  const view = personasView();
  const saved: BuyerPersona[] = [];
  const removed: string[] = [];
  view.connect({ save: (p) => saved.push(p), remove: (slug) => removed.push(slug), update: () => undefined, removeNote: () => undefined, reveal: () => undefined });
  view.listed(list);
  mounted = mount(PersonasPanel, { target: document.body, props: { view, onask, onstart } });
  flushSync();

  return { view, saved, removed };
}

const one = (testid: string) => document.querySelector(`[data-testid="${testid}"]`) as HTMLElement;
const all = (testid: string) => [...document.querySelectorAll(`[data-testid="${testid}"]`)] as HTMLElement[];

const open = (at = 0) => {
  all('persona-card')[at].click();
  flushSync();
};

const animals = () => all('persona-card').map((card) => card.querySelector('[data-testid=persona-avatar]')?.getAttribute('data-animal'));

describe('personas cards', () => {
  it('shows a card per persona with its fields', () => {
    show([mia, { ...mia, slug: 'leo', name: 'Leo' }]);

    expect(all('persona-card')).toHaveLength(2);
    expect(one('persona-card-name').textContent).toBe('Mia');
    expect(one('persona-editor')).toBeNull();
  });

  it('opens the editor on click and closes it on Escape', () => {
    show([mia]);

    open();
    expect((one('persona-role') as HTMLInputElement).value).toBe('Designer');
    expect(one('persona-card').getAttribute('aria-pressed')).toBe('true');

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    flushSync();

    expect(one('persona-editor')).toBeNull();
  });

  it('closes the editor on a click outside', () => {
    show([mia]);
    open();

    document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    flushSync();

    expect(one('persona-editor')).toBeNull();
  });

  it('gives each persona its own animal', () => {
    const many = Array.from({ length: ANIMAL_COUNT }, (_, at) => ({ ...mia, slug: `p${at}`, name: `P${at}` }));
    show(many);

    expect(new Set(animals()).size).toBe(ANIMAL_COUNT);
  });

  it('starts testing from the hero button and links to the docs', () => {
    let started = 0;
    show([mia], undefined, () => started++);

    one('persona-start').click();

    expect(started).toBe(1);
    expect(one('personas-title').textContent).toBe('your simulated customers');
    expect(one('personas-how').getAttribute('href')).toBe('https://docs.feega.app/editing/personas/');
  });

  it('disables start testing with no persona', () => {
    show([]);

    expect((one('persona-start') as HTMLButtonElement).disabled).toBe(true);
  });

  it('says there are none and offers to add one', () => {
    show([]);

    expect(one('personas-empty')).not.toBeNull();
    expect(one('persona-add')).not.toBeNull();
  });

  it('saves the persona when a field is edited and left', () => {
    const { saved } = show([mia]);
    open();
    const role = one('persona-role') as HTMLInputElement;

    role.value = 'Head of design';
    role.dispatchEvent(new Event('input', { bubbles: true }));
    role.dispatchEvent(new Event('blur'));
    flushSync();

    expect(saved).toEqual([{ ...mia, role: 'Head of design' }]);
  });

  it('saves nothing when a field is left unchanged', () => {
    const { saved } = show([mia]);
    open();

    one('persona-role').dispatchEvent(new Event('blur'));

    expect(saved).toEqual([]);
  });

  it('saves a level picked in the segmented control', () => {
    const { saved } = show([mia]);
    open();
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
    open();

    one('persona-duplicate').click();

    expect(saved[0]).toMatchObject({ slug: '', name: 'Mia copy', role: 'Designer' });
  });

  it('deletes a persona by slug', () => {
    const { removed } = show([mia]);
    open();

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

  it('shows the animal of the persona seed, or of its slug', () => {
    show([mia, { ...mia, slug: 'leo', name: 'Leo', seed: 'x1y2' }]);

    expect(animals().every(Boolean)).toBe(true);
    expect(animals()[0]).not.toBe(animals()[1]);
  });

  it('regenerates the avatar by saving a new seed, and nothing else', () => {
    const { saved } = show([mia]);
    open();

    one('persona-regenerate').click();

    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ ...mia });
    expect(saved[0].seed).toBeTruthy();
    expect(saved[0].seed).not.toBe('mia');
  });
});
