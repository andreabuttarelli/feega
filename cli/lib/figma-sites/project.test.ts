import { describe, expect, it } from 'vitest';
import { folderNameOf, projectFiles } from './project';

describe('projectFiles', () => {
  const files = projectFiles('Simon Site', 'https://simon.figma.site');

  it('has the scripts Feega needs to open it like any Astro project', () => {
    const manifest = JSON.parse(files['package.json'] as string);

    expect(manifest.name).toBe('simon-site');
    expect(manifest.scripts).toMatchObject({ dev: 'astro dev', build: 'astro build' });
    expect(manifest.dependencies.astro).toBeTruthy();
  });

  it('says in the README where the project came from', () => {
    expect(files['README.md']).toContain('Imported from Figma Sites (https://simon.figma.site)');
  });

  it('keeps the work folder out of version control', () => {
    expect(files['.gitignore']).toContain('.feega-import');
  });

  it('ships the script that keeps edited text', () => {
    expect(files['public/_feega/keep-text.js']).toContain('data-feega-i');
  });
});

describe('folderNameOf', () => {
  it('names the folder after the site', () => {
    expect(folderNameOf('https://carlymoss.figma.site/about')).toBe('carlymoss');
  });
});
