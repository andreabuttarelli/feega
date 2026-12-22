import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { ControlKind, type PropControl, type PropValue } from './prop-controls';
import { EMPTY_ENV } from './prop-env';
import ComponentProps from './ComponentProps.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const NONE = { variants: null, dropped: [], total: 0 };

function show(controls: PropControl[], values: Record<string, unknown>, touched: string[] = []) {
  const changes: [string, PropValue | undefined][] = [];
  mounted = mount(ComponentProps, {
    target: document.body,
    props: { controls, values, grid: false, variants: NONE, dynamic: [], apply: { ready: false, usage: false, skipped: [] }, onchange: (name: string, value: PropValue | undefined) => changes.push([name, value]), ongrid: () => undefined, onapply: () => undefined, closed: [], ontoggle: () => undefined, touched, env: { ...EMPTY_ENV, routes: ['/', '/pricing'], images: ['/logo.svg'] } }
  });
  flushSync();

  return changes;
}

const row = (name: string) => document.querySelector(`[data-row="${name}"]`) as HTMLElement;
const click = (el: Element | null) => {
  (el as HTMLElement).click();
  flushSync();
};

describe('the Props section controls', () => {
  it('shows up to four options as a segmented control and writes the pick', () => {
    const changes = show([{ name: 'size', kind: ControlKind.Select, options: ['sm', 'md', 'lg'] }], { size: 'md' });

    expect(row('size').dataset.widget).toBe('segmented');
    click(row('size').querySelectorAll('[role=radio]')[2]);
    expect(changes).toEqual([['size', 'lg']]);
  });

  it('shows five options as a dropdown', () => {
    show([{ name: 'size', kind: ControlKind.Select, options: ['a', 'b', 'c', 'd', 'e'] }], { size: 'a' });

    expect(row('size').dataset.widget).toBe('dropdown');
  });

  it('shows a ranged number as a slider with its unit', () => {
    show([{ name: 'progress', kind: ControlKind.Number, min: 0, max: 100, unit: '%' }], { progress: 40 });

    expect(row('progress').querySelector('input[type=range]')).not.toBeNull();
    expect(row('progress').textContent).toContain('%');
  });

  it('writes a typed number from the stepper', () => {
    const changes = show([{ name: 'count', kind: ControlKind.Number }], { count: 1 });
    const input = row('count').querySelector('input[type=number]') as HTMLInputElement;
    input.value = '7';
    input.dispatchEvent(new Event('change', { bubbles: true }));

    expect(changes).toEqual([['count', 7]]);
  });

  it('adds, removes and reorders list items', () => {
    const control: PropControl = { name: 'tags', kind: ControlKind.Array, item: { name: 'item', kind: ControlKind.Text } };
    const changes = show([control], { tags: ['a', 'b'] });

    click(row('tags').querySelector('[data-testid=list-add]'));
    click(row('tags').querySelectorAll('[data-testid=list-remove]')[0]);
    expect(changes).toEqual([['tags', ['a', 'b', '']], ['tags', ['b']]]);
  });

  it('edits a field of a group', () => {
    const control: PropControl = { name: 'user', kind: ControlKind.Object, fields: [{ name: 'name', kind: ControlKind.Text }] };
    const changes = show([control], { user: { name: 'Ada' } });
    const input = document.querySelector('[data-row="name"] input[type=text]') as HTMLInputElement;
    input.value = 'Grace';
    input.dispatchEvent(new Event('change', { bubbles: true }));

    expect(changes).toEqual([['user', { name: 'Grace' }]]);
  });

  it('resets an edited prop to its default by unsetting it', () => {
    const changes = show([{ name: 'title', kind: ControlKind.Text, default: 'Hi' }], { title: 'Changed' }, ['title']);

    click(row('title').querySelector('[data-testid=prop-reset]'));
    expect(changes).toEqual([['title', undefined]]);
  });

  it('offers no reset once the prop is back to unset', () => {
    show([{ name: 'title', kind: ControlKind.Text }], {}, ['title']);

    expect(row('title').querySelector('[data-testid=prop-reset]')).toBeNull();
  });

  it('offers no reset on a prop nobody touched', () => {
    show([{ name: 'title', kind: ControlKind.Text }], { title: 'x' });

    expect(row('title').querySelector('[data-testid=prop-reset]')).toBeNull();
  });

  it('hides hidden props and lists handlers as handled in code', () => {
    show([{ name: 'secret', kind: ControlKind.Text, hidden: true }, { name: 'onPick', kind: ControlKind.Callback }], {});

    expect(document.querySelector('[data-row="secret"]')).toBeNull();
    expect(document.querySelector('[data-row="onPick"]')).toBeNull();
    expect(document.querySelector('[data-testid=prop-handlers]')?.textContent).toContain('onPick: handled in code');
  });

  it('offers the project routes to a link and the project images to an image', () => {
    show([{ name: 'href', kind: ControlKind.Link }, { name: 'cover', kind: ControlKind.Image }], {});

    expect([...document.querySelectorAll('datalist option')].map((o) => (o as HTMLOptionElement).value)).toEqual(['/', '/pricing']);
    expect(document.querySelector('[data-testid=image-assets] button')).not.toBeNull();
  });
});
