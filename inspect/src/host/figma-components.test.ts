import { describe, expect, it } from 'vitest';
import { Styling } from '@feega/figma-components/emit-style';
import { Framework } from '@feega/figma-components/import-plan';
import { designSystem } from '@feega/figma-components/fixtures';
import { applyComponents, proposeComponents, type FigmaComponentsDeps } from './figma-components';

const deps = (enabled: boolean, written: Record<string, string>): FigmaComponentsDeps => ({
  enabled: () => enabled,
  file: async () => designSystem(),
  project: async () => ({ tokens: [], existing: [{ name: 'Button', path: '@/components/Button', named: true }], framework: Framework.React, styling: Styling.ScopedCss, directory: 'src/components' }),
  read: async (path) => written[path] ?? null,
  write: async (path, content) => {
    written[path] = content;
  }
});

describe('Figma components, behind the flag', () => {
  it('does nothing while the flag is off', async () => {
    const written: Record<string, string> = {};

    expect(await proposeComponents(deps(false, written))).toBeNull();
    expect(await applyComponents(deps(false, written), { matches: [], files: [{ path: 'a.tsx', content: '' }], links: {}, warnings: [] })).toBe(0);
    expect(Object.keys(written)).toHaveLength(0);
  });

  it('links an existing Button, writes the rest and stores the link in .feega', async () => {
    const written: Record<string, string> = {};
    const plan = (await proposeComponents(deps(true, written)))!;
    await applyComponents(deps(true, written), plan);

    expect(Object.keys(written).sort()).toEqual(['.feega/figma-links.json', 'src/components/Card.tsx', 'src/components/Icon.tsx', 'src/components/card.css', 'src/components/icon.css']);
    expect(JSON.parse(written['.feega/figma-links.json']!).links['1:1']).toMatchObject({ name: 'Button', path: '@/components/Button' });
    expect(written['src/components/Card.tsx']).toContain("import { Button } from '@/components/Button';");
  });
});
