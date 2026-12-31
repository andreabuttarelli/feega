import { afterEach, expect, it } from 'vitest';
import { markdown } from './ai-markdown';
import { remoteMedia } from './remote-media';

const PICTURE = 'https://pics.test/a.png?x=1&y="2"';

afterEach(() => document.body.replaceChildren());

it('shows an image of another site only after a click, and keeps showing it', () => {
  document.body.innerHTML = markdown(`![A chart](${PICTURE})`);
  const { destroy } = remoteMedia(document);

  expect(document.querySelector('img')).toBeNull();
  document.querySelector<HTMLButtonElement>('[data-remote]')!.click();

  expect(document.querySelector('img')).toMatchObject({ alt: 'A chart' });
  expect(document.querySelector('img')!.getAttribute('src')).toBe(PICTURE);
  expect(markdown(`![A chart](${PICTURE})`)).toContain('<img');
  expect(markdown('![x](https://pics.test/other.png)')).not.toContain('<img');
  destroy();
});
