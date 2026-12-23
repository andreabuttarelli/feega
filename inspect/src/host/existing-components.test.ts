import { describe, expect, it } from 'vitest';
import { Framework } from '@feega/figma-components/import-plan';
import { declaredProps, existingOf } from './existing-components';

const REACT_BUTTON = `import type { ReactNode } from 'react';

type Props = { intent?: 'main' | 'quiet'; size?: "sm" | "lg"; text: string; busy?: boolean; icon?: ReactNode };

export function Button({ intent = 'main', text }: Props) {
  return <button data-intent={intent}>{text}</button>;
}
`;

const SVELTE_BUTTON = `<script lang="ts">
  type Props = { intent?: 'main' | 'quiet'; text?: string };
  let { intent = 'main', text = '' }: Props = $props();
</script>

<button class={intent}>{text}</button>
`;

describe('declaredProps', () => {
  it('reads names and string options from a React props type', () => {
    expect(declaredProps(REACT_BUTTON)).toEqual([
      { key: 'intent', options: ['main', 'quiet'] },
      { key: 'size', options: ['sm', 'lg'] },
      { key: 'text' },
      { key: 'busy' },
      { key: 'icon' }
    ]);
  });

  it('reads them from a Svelte props type', () => {
    expect(declaredProps(SVELTE_BUTTON)).toEqual([{ key: 'intent', options: ['main', 'quiet'] }, { key: 'text' }]);
  });
});

describe('existingOf', () => {
  const rows = [
    { name: 'Button', file: 'src/components/ui/Button.tsx' },
    { name: 'Card', file: 'src/components/Card.tsx' },
    { name: 'Own', file: 'src/components/figma/Own.tsx' },
    { name: 'Far', file: 'src/deep/er/Far.tsx' }
  ];
  const texts: Record<string, string> = { 'src/components/ui/Button.tsx': REACT_BUTTON, 'src/components/Card.tsx': 'export default function Card() { return <div />; }' };
  const read = async (path: string) => texts[path] ?? '';

  it('names each component by the import the generated folder needs, with its props', async () => {
    const found = await existingOf({ rows, read, directory: 'src/components/figma', framework: Framework.React, libAlias: false });

    expect(found.map(({ file, name, path, named }) => [file, name, path, named])).toEqual([
      ['src/components/ui/Button.tsx', 'Button', '../ui/Button', true],
      ['src/components/Card.tsx', 'Card', '../Card', false]
    ]);
    expect(found[0]!.props).toContainEqual({ key: 'intent', options: ['main', 'quiet'] });
  });

  it('leaves out what an earlier import generated and what no safe import reaches', async () => {
    const found = await existingOf({ rows, read, directory: 'src/components/figma', framework: Framework.React, libAlias: false });

    expect(found.map((entry) => entry.name)).not.toContain('Own');
    expect(found.map((entry) => entry.name)).not.toContain('Far');
  });

  it('uses the $lib alias for a SvelteKit component', async () => {
    const found = await existingOf({ rows: [{ name: 'Button', file: 'src/lib/ui/Button.svelte' }], read: async () => SVELTE_BUTTON, directory: 'src/lib/components/figma', framework: Framework.Svelte, libAlias: true });

    expect(found[0]).toMatchObject({ path: '$lib/ui/Button.svelte', named: false });
  });
});
