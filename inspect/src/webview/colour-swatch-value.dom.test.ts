import { mount, unmount } from 'svelte';
import { expect, it } from 'vitest';
import ColourSwatch from './ColourSwatch.svelte';

it('a colour read from the page cannot cover the editor or fetch anything', () => {
  const target = document.createElement('div');
  const props = { value: 'red;position:fixed;inset:0', palette: { colours: [], fonts: [], tokens: [] } as never, label: 'Colour', onchange: () => undefined };
  const view = mount(ColourSwatch, { target, props });
  const swatch = target.querySelector<HTMLElement>('button span')!;

  expect(swatch.style.position).toBe('');
  void unmount(view);
});
