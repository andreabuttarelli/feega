import { flushSync, mount, unmount } from 'svelte';
import { afterEach, expect, it } from 'vitest';
import { ItemKind } from '../../../../packages/boards/src/model';
import { boards } from '../boards-state.svelte';
import { pagesAre } from './before-after.svelte';
import BeforeAfterStage from './BeforeAfterStage.svelte';
import { SourceKind } from './source';

afterEach(() => {
  boards.list = [];
  pagesAre('', '/', []);
});

it('fits fixed-size frames to their own size and hides page widths', () => {
  pagesAre('http://127.0.0.1:4100', '/', []);
  boards.list = [
    {
      id: 'posters',
      title: 'Posters',
      items: [
        { id: 'a', kind: ItemKind.Frame, x: 0, y: 0, w: 800, h: 600, author: 'Agent', source: 'a.svelte', content: '' },
        { id: 'b', kind: ItemKind.Frame, x: 900, y: 0, w: 800, h: 600, author: 'Agent', source: 'b.svelte', content: '' }
      ]
    }
  ];

  const host = document.createElement('div');
  document.body.append(host);
  const shown = mount(BeforeAfterStage, {
    target: host,
    props: { from: { kind: SourceKind.Frame, ref: 'posters/a' }, to: { kind: SourceKind.Frame, ref: 'posters/b' }, route: '/pricing', title: 'A and B' }
  });
  flushSync();

  const panes = [...host.querySelectorAll<HTMLElement>('[data-testid=before-after-pane]')];
  const frames = [...host.querySelectorAll<HTMLIFrameElement>('[data-testid=before-after-pane] iframe')];

  expect(panes).toHaveLength(2);
  expect(panes.map((pane) => [pane.style.width, pane.style.height])).toEqual([
    ['800px', '600px'],
    ['800px', '600px']
  ]);
  expect(host.querySelector('[data-testid=before-after-width]')).toBeNull();
  expect(frames.map((frame) => frame.src)).toEqual([
    'http://127.0.0.1:4100/__feega/mount?file=.feega%2Fboards%2Fposters%2Fa.svelte&name=&bare=1&live=1',
    'http://127.0.0.1:4100/__feega/mount?file=.feega%2Fboards%2Fposters%2Fb.svelte&name=&bare=1&live=1'
  ]);

  unmount(shown);
  host.remove();
});
