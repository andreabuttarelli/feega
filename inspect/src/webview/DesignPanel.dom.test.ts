import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Kind } from '@feega/live-edit/design-kind';
import type { DesignEdit } from '@feega/live-edit/design-system';
import { Origin } from '@feega/live-edit/type-origin';
import type { TypeRow } from '@feega/live-edit/type-styles';
import type { ButtonReport } from '@feega/live-edit/detached-buttons';
import { DriftScope, type DesignItem, type DriftPlace, type DriftView, type Palette, type Source, type TextDriftView } from '../messages';
import { FALLBACK_COLUMNS, Section, pageSizeOf } from './design-groups';
import type { ComponentRow } from '../host/component-list';
import { NO_PREVIEWS, type ComponentPreviews } from './component-previews.svelte';
import DesignPanel from './DesignPanel.svelte';

const SOURCE_CSS = /<style>([\s\S]*)<\/style>/.exec(readFileSync(resolve(__dirname, 'DesignPanel.svelte'), 'utf8'))![1].replace(/:global\(([^)]*)\)/g, '$1');

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  vi.unstubAllGlobals();
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  document.head.innerHTML = '';
});

const use = { file: 'src/lib/Card.svelte', line: 18, col: 3, text: 'color: var(--brand)', part: '' };
const brand: DesignItem = { id: '--brand', kind: Kind.Colour, token: '--brand', value: '#ff6a1a', modes: { Light: '#ff6a1a', Dark: '#ff8a4a' }, count: 1, uses: [use] };
const note: DesignItem = { id: '--note', kind: Kind.Other, token: '--note', value: 'dashed', count: 0, uses: [] };
const heading: DesignItem = { id: 'h1', kind: Kind.TextStyle, value: '48px / 600', parts: { size: '48px', weight: '600' }, count: 1, uses: [{ ...use, part: 'size' }] };
const palette: Palette = { document: [], tokens: [], fonts: [], missing: [] };

function show(items: DesignItem[], extra: { drift?: DriftView; typography?: TypeRow[]; palette?: Palette; textDrift?: TextDriftView; buttons?: ButtonReport; components?: ComponentRow[]; previews?: ComponentPreviews } = {}) {
  document.head.insertAdjacentHTML('beforeend', `<style>${SOURCE_CSS}</style>`);
  const edits: DesignEdit[] = [];
  const opened: Source[] = [];
  const restored: [DriftScope, string, DriftPlace][] = [];
  const linked: [DriftScope, string, DriftPlace | undefined][] = [];
  const excepted: [DriftScope, string, DriftPlace][] = [];
  const asked: string[] = [];
  const buttonExceptions: DriftPlace[] = [];
  const focused: ComponentRow[] = [];
  const props: (Record<string, unknown> | undefined)[] = [];
  mounted = mount(DesignPanel, { target: document.body, props: { items, palette, theme: 'light', onedit: (edit: DesignEdit) => edits.push(edit), onopen: (at: Source) => opened.push(at), onrestore: (scope: DriftScope, token: string, at: DriftPlace) => restored.push([scope, token, at]), onpreview: () => undefined, onsettle: () => undefined, onfigma: () => undefined, onpenpot: () => undefined, onlink: (scope: DriftScope, token: string, at?: DriftPlace) => linked.push([scope, token, at]), onexcept: (scope: DriftScope, token: string, at: DriftPlace) => excepted.push([scope, token, at]), onbutton: (at: DriftPlace) => buttonExceptions.push(at), onagent: (prompt: string) => asked.push(prompt), onfocus: (row: ComponentRow, withProps?: Record<string, unknown>) => (focused.push(row), props.push(withProps)), ...extra } });
  flushSync();

  return { edits, opened, linked, excepted, restored, asked, buttonExceptions, focused, props };
}

const one = (testid: string) => document.querySelector(`[data-testid="${testid}"]`) as HTMLElement;
const card = (id: string) => document.querySelector(`[data-testid="design-card"][data-id="${id}"]`) as HTMLElement;

const click = (el: Element) => {
  (el as HTMLElement).click();
  flushSync();
};

describe('design system page', () => {
  it('has no bar of its own and no editor until a style is chosen', () => {
    show([brand]);

    expect(one('design-panel')).not.toBeNull();
    expect(document.querySelector('header')).toBeNull();
    expect(one('design-editor')).toBeNull();
  });

  it('opens the sidebar with the name, the light and dark values and the places', () => {
    show([brand]);

    click(card('--brand'));

    expect(one('design-editor-name').textContent).toBe('--brand');
    expect(document.querySelectorAll('[data-testid=design-mode-value]')).toHaveLength(2);
    expect(one('design-editor').textContent).toContain('src/lib/Card.svelte');
  });

  it('shows the chosen style as selected', () => {
    show([brand, note]);

    click(card('--brand'));

    expect(card('--brand').getAttribute('aria-pressed')).toBe('true');
    expect(card('--note').getAttribute('aria-pressed')).toBe('false');
  });

  it('sends the token save message when a value is committed', () => {
    const { edits } = show([note]);
    click(card('--note'));

    const input = document.querySelector('[data-testid=design-editor] input[data-field=value]') as HTMLInputElement;
    input.value = 'solid';
    input.dispatchEvent(new Event('change', { bubbles: true }));

    expect(edits).toEqual([{ id: '--note', mode: 'Light', value: 'solid' }]);
  });

  it('replaces a text style everywhere after confirming', () => {
    const { edits } = show([heading]);
    click(card('h1'));

    const size = document.querySelector('[data-testid=design-editor] input[data-field=size]') as HTMLInputElement;
    size.value = '40px';
    size.dispatchEvent(new Event('input', { bubbles: true }));
    click(one('design-apply'));
    click(one('design-confirm'));

    expect(edits).toEqual([{ id: 'h1', parts: { size: '40px' } }]);
  });

  it('closes on Escape and on the close button', () => {
    show([brand]);
    click(card('--brand'));

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    flushSync();
    expect(one('design-editor')).toBeNull();

    click(card('--brand'));
    click(one('design-close'));
    expect(one('design-editor')).toBeNull();
  });

  it('opens a place in the editor', () => {
    const { opened } = show([brand]);
    click(card('--brand'));

    click(document.querySelector('[data-testid=design-use] button')!);

    expect(opened).toEqual([{ file: 'src/lib/Card.svelte', line: 18, col: 3 }]);
  });

  it('paints every swatch of the first pages of a project-sized colour list', () => {
    const values = ['#ffffff', '#ff5100', '#00000000', 'rgb(255 81 0 / 0.08)', '#ffffff1a', '#fff'];
    const many = Array.from({ length: 78 }, (_, at): DesignItem => ({ id: `c${at}`, kind: Kind.Colour, token: at % 2 ? `--c${at}` : undefined, value: values[at % values.length], count: at, uses: [] }));
    show(many);

    const swatches = [...document.querySelectorAll('[data-testid=design-card] [data-testid=design-sample]')] as HTMLElement[];

    expect(swatches).toHaveLength(pageSizeOf(Section.Colours, FALLBACK_COLUMNS) + pageSizeOf(Section.RawColours, FALLBACK_COLUMNS));
    expect(swatches.every((swatch) => swatch.style.height === '72px')).toBe(true);
    expect(document.querySelectorAll('[data-testid=design-group]')).toHaveLength(2);
  });
});

describe('design card layout', () => {
  it('stretches the swatch across the card instead of the button default', () => {
    show([brand]);

    expect(getComputedStyle(card('--brand')).alignItems).toBe('stretch');
  });

  it('clips long names and values with an ellipsis inside the card', () => {
    const long: DesignItem = { id: '--color-muted-foreground', kind: Kind.Colour, token: '--color-muted-foreground', value: 'oklch(0.552 0.016 285.938)', count: 1, uses: [use] };
    show([long]);

    const name = card(long.id).querySelector('.name') as HTMLElement;
    const value = card(long.id).querySelector('.value') as HTMLElement;
    const text = card(long.id).querySelector('.text') as HTMLElement;

    for (const el of [name, value]) {
      const style = getComputedStyle(el);

      expect(style.textOverflow).toBe('ellipsis');
      expect(style.whiteSpace).toBe('nowrap');
      expect(style.overflow).toBe('hidden');
      expect(style.minWidth).toBe('0');
    }
    expect(name.title).toBe('--color-muted-foreground');
    expect(value.title).toBe('oklch(0.552 0.016 285.938)');
    expect(getComputedStyle(text).minWidth).toBe('0');
    expect(getComputedStyle(text).overflow).toBe('hidden');
    expect(getComputedStyle(card(long.id)).minWidth).toBe('0');
    expect(getComputedStyle(card(long.id)).overflow).toBe('hidden');
  });

  it('paints a reference with the colour it resolves to and keeps the reference as text', () => {
    const base: DesignItem = { id: '--muted-foreground', kind: Kind.Colour, token: '--muted-foreground', value: 'oklch(0.552 0.016 285.938)', count: 1, uses: [use] };
    const alias: DesignItem = { id: '--color-muted', kind: Kind.Colour, token: '--color-muted', value: 'var(--muted-foreground)', count: 1, uses: [use] };
    show([base, alias]);

    const swatch = card(alias.id).querySelector('[data-testid=design-sample]') as HTMLElement;

    expect(swatch.style.background).toContain('oklch(0.552 0.016 285.938)');
    expect(card(alias.id).querySelector('.value')!.textContent).toBe('var(--muted-foreground)');
  });

  it('paints a reference to nothing as a dashed checker swatch', () => {
    const lost: DesignItem = { id: '--lost', kind: Kind.Colour, token: '--lost', value: 'var(--nowhere)', count: 1, uses: [use] };
    show([lost]);

    const swatch = card(lost.id).querySelector('[data-testid=design-sample]') as HTMLElement;

    expect(swatch.style.border).toContain('dashed');
  });
});

const place = (line: number) => ({ file: 'src/Hero.svelte', line, col: 18, literal: '#ff6a1a', replacement: 'var(--brand)' });
const drift: DriftView = { excepted: 0, styles: [{ token: '--brand', value: '#ff6a1a', occurrences: [place(3), place(9)], excepted: [] }] };
const all = (testid: string) => [...document.querySelectorAll(`[data-testid="${testid}"]`)] as HTMLElement[];

describe('unlinked colours on the design system page', () => {
  it('shows a badge on the swatch and the total of unlinked colours', () => {
    show([brand], { drift });

    expect(one('drift-badge').textContent).toBe('2 unlinked');
    expect(one('drift-total').textContent).toBe('2 unlinked colours');
  });

  it('shows no badge and no total for a project without drift', () => {
    show([brand], { drift: { styles: [], excepted: 0 } });

    expect([one('drift-badge'), one('drift-total')]).toEqual([null, null]);
  });

  it('lists the occurrences with file and line once the badge is open', () => {
    show([brand], { drift });

    click(one('drift-badge'));

    expect(all('drift-occurrence').map((li) => li.querySelector('.place')!.textContent)).toEqual(['src/Hero.svelte:3', 'src/Hero.svelte:9']);
    expect(all('drift-occurrence')[0].textContent).toContain('var(--brand)');
  });

  it('links one occurrence, or all of them', () => {
    const { linked } = show([brand], { drift });

    click(one('drift-badge'));
    click(all('drift-link')[1]);
    click(one('drift-link-all'));

    expect(linked).toEqual([[DriftScope.Colour, '--brand', { file: 'src/Hero.svelte', line: 9, col: 18 }], [DriftScope.Colour, '--brand', undefined]]);
  });

  it('marks an occurrence as an exception', () => {
    const { excepted } = show([brand], { drift });

    click(one('drift-badge'));
    click(all('drift-except')[0]);

    expect(excepted).toEqual([[DriftScope.Colour, '--brand', { file: 'src/Hero.svelte', line: 3, col: 18 }]]);
  });

  it('opens an occurrence in the source', () => {
    const { opened } = show([brand], { drift });

    click(one('drift-badge'));
    click(all('drift-occurrence')[0].querySelector('.place')!);

    expect(opened).toEqual([{ file: 'src/Hero.svelte', line: 3, col: 18 }]);
  });
});

describe('exceptions of a swatch', () => {
  const kept: DriftView = { excepted: 1, styles: [{ token: '--brand', value: '#ff6a1a', occurrences: [place(3)], excepted: [place(12)] }] };

  it('hides the exceptions until the toggle is pressed', () => {
    show([brand], { drift: kept });

    click(one('drift-badge'));

    expect(one('drift-exceptions')).toBeNull();
    expect(one('drift-exceptions-toggle').textContent).toBe('Show exceptions (1)');

    click(one('drift-exceptions-toggle'));

    expect(all('drift-exception').map((li) => li.querySelector('.place')!.textContent)).toEqual(['src/Hero.svelte:12']);
    expect(one('drift-exceptions-toggle').textContent).toBe('Hide exceptions (1)');
  });

  it('restores an exception from its row', () => {
    const { restored } = show([brand], { drift: kept });

    click(one('drift-badge'));
    click(one('drift-exceptions-toggle'));
    click(one('drift-restore'));

    expect(restored).toEqual([[DriftScope.Colour, '--brand', { file: 'src/Hero.svelte', line: 12, col: 18 }]]);
  });

  it('opens an exception in the source', () => {
    const { opened } = show([brand], { drift: kept });

    click(one('drift-badge'));
    click(one('drift-exceptions-toggle'));
    click(all('drift-exception')[0].querySelector('.place')!);

    expect(opened).toEqual([{ file: 'src/Hero.svelte', line: 12, col: 18 }]);
  });

  it('keeps a swatch whose every place is an exception reachable, without Link all', () => {
    show([brand], { drift: { excepted: 1, styles: [{ token: '--brand', value: '#ff6a1a', occurrences: [], excepted: [place(12)] }] } });

    expect(one('drift-badge').textContent).toBe('1 excepted');

    click(one('drift-badge'));

    expect(one('drift-link-all')).toBeNull();
    expect(one('drift-exceptions-toggle')).not.toBeNull();
  });

  it('restores a text style exception in the text scope', () => {
    const { restored } = show([brand], { typography: [lg], textDrift: { ...textDrift, styles: [{ token: 'text-lg', value: '18px', occurrences: [], excepted: [textPlace(5)] }] } });

    click(one('text-badge'));
    click(one('drift-exceptions-toggle'));
    click(one('drift-restore'));

    expect(restored).toEqual([[DriftScope.Text, 'text-lg', { file: 'src/Title.svelte', line: 5, col: 20 }]]);
  });
});

describe('every reference opens the source', () => {
  it('opens the place of a repeated one-off', () => {
    const { opened } = show([brand], { typography: [lg], textDrift });

    click(one('type-repeat-place'));

    expect(opened).toEqual([{ file: 'src/a.css', line: 1, col: 1 }]);
  });

  it('opens a type style from its name', () => {
    const { opened } = show([brand], { typography: [lg] });

    click(document.querySelector('[data-testid="type-row"] .name')!);

    expect(opened).toEqual([{ file: 'src/app.css', line: 2, col: 3 }]);
  });

  it('opens a detached button from its place', () => {
    const { opened } = show([brand], { buttons });

    click(document.querySelector('[data-testid="detached-button"] .place')!);

    expect(opened).toEqual([{ file: 'src/Page.svelte', line: 3, col: 1 }]);
  });
});

const h1Row: TypeRow = { id: 'rule:a:h1', name: 'h1', origin: Origin.Rule, family: "'Inter', sans-serif", weight: '600', size: '48px', leading: '1.05', tracking: '-0.05em', file: 'src/app.css', line: 4, col: 1 };

describe('typography preview', () => {
  it('renders each style as a sample in that style, with its specs beside it', () => {
    show([brand], { typography: [h1Row] });

    const sample = one('type-sample');

    expect(sample.style.fontSize).toBe('48px');
    expect(sample.style.fontWeight).toBe('600');
    expect(all('type-spec').map((s) => s.textContent)).toEqual(['FamilyInter', 'Weight600', 'Size48px', 'Line height1.05', 'Tracking-0.05em']);
  });

  it('shows the weight ramp of a loaded font from its faces', () => {
    show([brand], { typography: [h1Row], palette: { ...palette, fonts: ['Inter'], faces: [{ family: 'Inter', weight: '400', style: 'normal' }, { family: 'Inter', weight: '700', style: 'normal' }] } });

    expect(one('type-ramp').textContent).toBe('Aa400Aa700');
  });

  it('shows nothing when the project defines no text style', () => {
    show([brand], { typography: [] });

    expect(one('typography')).toBeNull();
  });
});

const textPlace = (line: number) => ({ file: 'src/Title.svelte', line, col: 20, literal: '18px', replacement: 'var(--text-lg)' });
const lg: TypeRow = { id: 'token:--text-lg', name: 'text-lg', origin: Origin.Token, family: null, weight: null, size: '1.125rem', leading: '1.75rem', tracking: null, file: 'src/app.css', line: 2, col: 3 };
const textDrift: TextDriftView = { excepted: 0, styles: [{ token: 'text-lg', value: '18px', occurrences: [textPlace(1), textPlace(2)], excepted: [] }], repeated: [{ label: '23px / 700', count: 3, places: [{ file: 'src/a.css', line: 1, col: 1 }] }] };

describe('unlinked text styles in the typography preview', () => {
  it('badges the style and links one occurrence in the text scope', () => {
    const { linked } = show([brand], { typography: [lg], textDrift });

    expect(one('text-badge').textContent).toBe('2 unlinked');
    click(one('text-badge'));
    click(all('drift-link')[0]);
    click(one('drift-link-all'));

    expect(linked).toEqual([[DriftScope.Text, 'text-lg', { file: 'src/Title.svelte', line: 1, col: 20 }], [DriftScope.Text, 'text-lg', undefined]]);
  });

  it('suggests creating a text style for a repeated one-off through the agent', () => {
    const { asked } = show([brand], { typography: [lg], textDrift });

    click(one('type-create'));

    expect(asked[0]).toContain('23px / 700');
  });
});

const buttons: ButtonReport = {
  excepted: 0,
  reference: { name: 'Button', kind: 'component', uses: 3, variants: ['primary', 'ghost'], importFrom: '$lib/Button.svelte' },
  detached: [{ file: 'src/Page.svelte', line: 3, col: 1, tag: 'button', label: 'Buy', variant: 'primary', context: '', differences: [{ prop: 'padding', found: '6px 10px', expected: '8px 16px' }] }]
};

describe('components section', () => {
  it('counts the detached buttons and shows how each differs', () => {
    show([brand], { buttons });

    expect(one('components-count').textContent).toBe('1');
    expect(one('components-reference').textContent).toContain('used 3 times');
    expect(one('detached-diff').textContent).toContain('padding 6px 10px vs 8px 16px');
  });

  it('sends a precise prompt to the agent', () => {
    const { asked } = show([brand], { buttons });

    click(one('detached-use'));

    expect(one('detached-use').textContent).toBe('Use <Button variant="primary">');
    expect(asked[0]).toContain('src/Page.svelte:3');
  });

  it('marks a detached button as an exception', () => {
    const { buttonExceptions } = show([brand], { buttons });

    click(one('detached-except'));

    expect(buttonExceptions).toEqual([{ file: 'src/Page.svelte', line: 3, col: 1 }]);
  });

  it('shows no section without a shared button', () => {
    show([brand], { buttons: { detached: [], excepted: 0, reference: null } });

    expect(one('components')).toBeNull();
  });
});

describe('design system paging', () => {
  const rawColours = (count: number) => Array.from({ length: count }, (_, at): DesignItem => ({ id: `raw${at}`, kind: Kind.Colour, value: `#${String(at).padStart(6, '0')}`, count: 1, uses: [] }));
  const named = (count: number) => Array.from({ length: count }, (_, at): DesignItem => ({ id: `--c${at}`, kind: Kind.Colour, token: `--c${at}`, value: '#ffffff', count: 1, uses: [] }));
  const group = (title: string) => [...document.querySelectorAll('[data-testid=design-group]')].find((el) => el.querySelector('h4')!.textContent!.startsWith(title)) as HTMLElement;
  const cards = (title: string) => group(title).querySelectorAll('[data-testid=design-card]').length;
  const more = (title: string) => group(title).querySelector('[data-testid=see-more]') as HTMLButtonElement | null;

  it('shows one page of raw colours and keeps the total in the header', () => {
    show([...named(3), ...rawColours(49)]);

    expect(cards('Raw colours')).toBe(pageSizeOf(Section.RawColours, FALLBACK_COLUMNS));
    expect(group('Raw colours').querySelector('.count')!.textContent).toBe('49');
    expect(more('Raw colours')!.textContent).toContain(`See more (${49 - FALLBACK_COLUMNS * 2})`);
    expect(more('Colours')).toBeNull();
  });

  it('adds a page of raw colours per click without touching the other sections', () => {
    show([...named(20), ...rawColours(49)]);

    click(more('Raw colours')!);

    expect(cards('Raw colours')).toBe(FALLBACK_COLUMNS * 4);
    expect(cards('Colours')).toBe(pageSizeOf(Section.Colours, FALLBACK_COLUMNS));
    expect(more('Raw colours')!.textContent).toContain(`See more (${49 - FALLBACK_COLUMNS * 4})`);
  });

  it('keeps a section expanded after choosing a card', () => {
    show([...named(3), ...rawColours(30)]);
    click(more('Raw colours')!);

    click(card('raw0'));

    expect(cards('Raw colours')).toBe(FALLBACK_COLUMNS * 4);
  });

  it('pages the text styles and the fonts loaded', () => {
    const rows: TypeRow[] = Array.from({ length: 11 }, (_, at) => ({ id: `t${at}`, name: `.t${at}`, origin: Origin.Class, family: `Face${at}, serif`, weight: null, size: '16px', leading: null, tracking: null, file: 'a.css', line: at + 1, col: 1 }));
    show([brand], { typography: rows });

    expect(document.querySelectorAll('[data-testid=type-row]')).toHaveLength(pageSizeOf(Section.Typography, FALLBACK_COLUMNS));
    expect(document.querySelectorAll('[data-testid=type-family]')).toHaveLength(pageSizeOf(Section.LoadedFonts, FALLBACK_COLUMNS));
    expect(document.querySelectorAll('[data-testid=see-more]')).toHaveLength(2);
  });
});

describe('design system components', () => {
  const button: ComponentRow = { name: 'Button', file: 'src/lib/ui/Button.tsx', folder: 'lib/ui', uses: 4, examples: [] };
  const hero: ComponentRow = { name: 'Hero', file: 'src/Hero.tsx', folder: '', uses: 0, examples: [] };

  it('lists every project component with its usage count, grouped by folder', () => {
    show([brand], { components: [button, hero] });

    expect(one('component-library-count').textContent).toBe('2');
    expect(document.querySelectorAll('[data-testid=component-card]')).toHaveLength(2);
    expect(document.querySelectorAll('[data-testid=component-folder]')).toHaveLength(2);
    expect(one('component-library').textContent).toContain('4 places');
    expect(one('component-library').textContent).toContain('unused');
  });

  it('opens the component in Focus when its card is clicked', () => {
    const { focused } = show([brand], { components: [button, hero] });

    click(document.querySelector('[data-testid=component-card][data-name=Button]')!);

    expect(focused).toEqual([button]);
  });

  it('is absent when the project has no components', () => {
    show([brand], { components: [] });

    expect(one('component-library')).toBeNull();
  });
});

describe('design system component previews', () => {
  const button: ComponentRow = { name: 'Button', file: 'src/Button.tsx', folder: '', uses: 4, examples: [] };
  const modal: ComponentRow = { name: 'Modal', file: 'src/Modal.tsx', folder: '', uses: 1, examples: [] };
  const png = 'data:image/png;base64,AAAA';

  const previews = (shots: Record<string, string | null>, failing: string[] = []) => {
    const wanted: string[] = [];
    const set: ComponentPreviews = { ...NO_PREVIEWS, pngOf: (row) => shots[row.name] ?? null, failed: (row) => failing.includes(row.name), want: (row) => wanted.push(row.name) };

    return { set, wanted };
  };

  it('shows the preview picture of a component that has one', () => {
    show([brand], { components: [button], previews: previews({ Button: png }).set });

    expect(document.querySelector('[data-testid=component-preview] img')!.getAttribute('src')).toBe(png);
  });

  it('shows a skeleton while the preview is on its way and asks for it', () => {
    const { set, wanted } = previews({});
    class Seen {
      constructor(private readonly heard: (entries: { isIntersecting: boolean }[]) => void) {}
      observe = () => this.heard([{ isIntersecting: true }]);
      disconnect = () => undefined;
    }
    vi.stubGlobal('IntersectionObserver', Seen);

    show([brand], { components: [button], previews: set });

    expect(document.querySelector('[data-testid=component-skeleton]')).not.toBeNull();
    expect(wanted).toEqual(['Button']);
  });

  it('shows the initial of a component that cannot mount alone', () => {
    show([brand], { components: [modal], previews: previews({}, ['Modal']).set });

    expect(document.querySelector('[data-testid=component-skeleton]')).toBeNull();
    expect(one('component-preview').textContent).toContain('M');
  });
});

describe('design system component carousel', () => {
  const button: ComponentRow = { name: 'Button', file: 'src/Button.tsx', folder: '', uses: 4, examples: [] };
  const png = (label: string) => `data:image/png;base64,${label}`;
  const labelsOf = (count: number) => Array.from({ length: count }, (_, index) => `kind=${index}`);

  function carousel(count: number) {
    const asked: string[] = [];
    const variants = labelsOf(count).map((label) => ({ label, props: { kind: label } }));
    const set: ComponentPreviews = {
      ...NO_PREVIEWS,
      pngOf: () => png('default'),
      variantsOf: () => variants,
      variantPng: (_, variant) => png(variant.label),
      want: () => undefined,
      wantVariant: (_, variant) => asked.push(variant.label)
    };

    return { set, asked };
  }

  const shown = () => document.querySelector('[data-testid=component-preview] img')!.getAttribute('src');
  const next = () => click(one('component-next'));
  const previous = () => click(one('component-previous'));

  it('has no chevrons and no dots for a component without variants', () => {
    show([brand], { components: [button], previews: carousel(0).set });

    expect(one('component-next')).toBeNull();
    expect(one('component-dots')).toBeNull();
  });

  it('starts on the default picture with one dot per slide, the first current', () => {
    show([brand], { components: [button], previews: carousel(3).set });

    expect(shown()).toBe(png('default'));
    expect(document.querySelectorAll('[data-testid=component-dot]')).toHaveLength(4);
    expect(document.querySelector('[data-testid=component-dot][aria-current=true]')).toBe(document.querySelectorAll('[data-testid=component-dot]')[0]);
  });

  it('shows the next variant and asks for its picture', () => {
    const { set, asked } = carousel(3);
    show([brand], { components: [button], previews: set });

    next();

    expect(shown()).toBe(png('kind=0'));
    expect(asked).toEqual(['kind=0']);
  });

  it('wraps from the last slide to the first and back', () => {
    show([brand], { components: [button], previews: carousel(2).set });

    previous();
    expect(shown()).toBe(png('kind=1'));

    next();
    expect(shown()).toBe(png('default'));
  });

  it('does not open Focus when a chevron is clicked', () => {
    const { focused } = show([brand], { components: [button], previews: carousel(2).set });

    next();
    previous();

    expect(focused).toEqual([]);
  });

  it('opens Focus with the props of the variant on show', () => {
    const { focused, props } = show([brand], { components: [button], previews: carousel(3).set });

    next();
    click(document.querySelector('[data-testid=component-card]')!);

    expect(focused).toEqual([button]);
    expect(props).toEqual([{ kind: 'kind=0' }]);
  });

  it('opens Focus on the default props while the default slide is shown', () => {
    const { props } = show([brand], { components: [button], previews: carousel(3).set });

    click(document.querySelector('[data-testid=component-card]')!);

    expect(props).toEqual([undefined]);
  });

  it('steps with the arrow keys while the card has focus', () => {
    show([brand], { components: [button], previews: carousel(3).set });

    document.querySelector('[data-testid=component-card]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    flushSync();

    expect(shown()).toBe(png('kind=0'));
  });

  it('collapses the dots to a position count when there are many variants', () => {
    show([brand], { components: [button], previews: carousel(11).set });

    expect(document.querySelectorAll('[data-testid=component-dot]')).toHaveLength(0);
    expect(one('component-position').textContent).toBe('1/12');
  });
});
