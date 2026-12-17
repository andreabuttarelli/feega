import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import DownloadPage from '../../../routes/download/+page.svelte';
import { DOWNLOAD_CARDS } from '../home/download-cards';

describe('the download page', () => {
  const { body } = render(DownloadPage);

  it('shows the same dither download cards as the home, one canvas each', () => {
    expect(body.match(/<canvas/g)).toHaveLength(DOWNLOAD_CARDS.length);
    for (const card of DOWNLOAD_CARDS) {
      expect(body).toMatch(new RegExp(`<h3[^>]*>${card.name}</h3>`));
    }
  });

  it('does not keep a second list of the desktop systems', () => {
    expect(body).not.toContain('class="systems');
  });
});
