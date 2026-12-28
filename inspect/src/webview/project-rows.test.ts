import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { abbreviations } from './project-menu';

const source = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');

describe('project rows', () => {
  it('are named by initials, never by a face', () => {
    expect(abbreviations(['shop'])).toEqual(['sh']);
    for (const name of ['./SideRail.svelte', './ProjectMenu.svelte']) {
      expect(source(name)).not.toMatch(/ProjectFace|packages\/faces/);
    }
  });

  it('show the icon of the project when it has one, and a plain folder in the selector', () => {
    expect(source('./SideRail.svelte')).toContain('src={project.icon}');
    expect(source('./ProjectMenu.svelte')).toContain('<Folder ');
  });
});
