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

  it('has one heading that names the download, not two', () => {
    expect(body.match(/<h1/g)).toHaveLength(1);
    expect(body).not.toContain('id="downloads-title"');
  });

  it('drops the editors section but keeps the Cursor and Windsurf installs on the VS Code card', () => {
    expect(body).not.toContain('install in your editor');
    expect(body).toContain('href="cursor:extension/');
    expect(body).toContain('href="windsurf:extension/');
  });

  it('does not keep a second list of the desktop systems', () => {
    expect(body).not.toContain('class="systems');
  });
});
