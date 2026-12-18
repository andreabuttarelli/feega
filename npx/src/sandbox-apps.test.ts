import { describe, expect, it } from 'vitest';
import { Framework } from '../../packages/dev-run/src/run-plan';
import { sandboxChooser, startAppOf } from './sandbox-apps';

describe('the app a Cloud sandbox opens', () => {
  it('is the folder the sandbox names, with or without ./', () => {
    expect(startAppOf({ FEEGA_APP: 'apps/web' })).toBe('apps/web');
    expect(startAppOf({ FEEGA_APP: './apps/web' })).toBe('apps/web');
  });

  it('is none when nothing is named, or the name leaves the repository or is not a folder', () => {
    expect(startAppOf({})).toBeNull();
    expect(startAppOf({ FEEGA_APP: '' })).toBeNull();
    expect(startAppOf({ FEEGA_APP: '../outside' })).toBeNull();
    expect(startAppOf({ FEEGA_APP: 'a; ls' })).toBeNull();
  });
});

describe('choosing an app in a Cloud sandbox', () => {
  it('prints the apps with their frameworks for the web app to list, and chooses none', async () => {
    const said: string[] = [];
    const choose = sandboxChooser((line) => said.push(line), async () => [{ dir: 'apps/docs', framework: Framework.Astro }, { dir: 'apps/web', framework: Framework.Next }, { dir: 'tools/x', framework: Framework.Vite }]);

    expect(await choose(['apps/docs', 'apps/web'], '/vercel/app')).toBeNull();
    expect(said).toEqual(['feega: apps: apps/docs:astro,apps/web:next']);
  });
});
