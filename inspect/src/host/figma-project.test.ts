import { describe, expect, it } from 'vitest';
import { Styling } from '@feega/figma-components/emit-style';
import { Framework } from '@feega/figma-components/import-plan';
import { figmaProject } from './figma-project';

const BUTTON = "type Props = { intent?: 'main' | 'quiet' };\nexport function Button() { return <button />; }\n";

const deps = (dependencies: Record<string, string>, over: Partial<Parameters<typeof figmaProject>[0]> = {}) => ({
  packageJson: JSON.stringify({ dependencies }),
  styling: Styling.ScopedCss,
  tokens: [{ name: '--brand', value: '#ff5100' }],
  rows: [{ name: 'Button', file: 'src/components/Button.tsx' }],
  read: async () => BUTTON,
  ...over
});

describe('figmaProject', () => {
  it('a React project writes next to its components and serves images from public', async () => {
    const view = await figmaProject(deps({ react: '^19.0.0' }));

    expect(view).toMatchObject({ framework: Framework.React, directory: 'src/components/figma', publicDir: 'public', tokens: [{ name: '--brand', value: '#ff5100' }] });
    expect(view?.existing.map((entry) => [entry.name, entry.path])).toEqual([['Button', '../Button']]);
  });

  it('a SvelteKit project writes under $lib and serves images from static', async () => {
    const view = await figmaProject(deps({ '@sveltejs/kit': '^2.0.0', svelte: '^5.0.0' }, { rows: [{ name: 'Button', file: 'src/lib/ui/Button.svelte' }] }));

    expect(view).toMatchObject({ framework: Framework.Svelte, directory: 'src/lib/components/figma', publicDir: 'static' });
    expect(view?.existing[0]?.path).toBe('$lib/ui/Button.svelte');
  });

  it('a Vue project is not supported', async () => {
    expect(await figmaProject(deps({ vue: '^3.0.0' }))).toBeNull();
  });

  it('a project without a package.json is not supported', async () => {
    expect(await figmaProject(deps({}, { packageJson: null }))).toBeNull();
  });

  it('Tailwind projects get Tailwind classes', async () => {
    const view = await figmaProject(deps({ react: '^19.0.0' }, { styling: Styling.Tailwind }));

    expect(view?.styling).toBe(Styling.Tailwind);
  });
});
