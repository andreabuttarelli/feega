import { describe, expect, it } from 'vitest';
import { Styling } from '@feega/figma-components/emit-style';
import { Framework } from '@feega/figma-components/import-plan';
import { applyComponents } from '../figma-components';
import { penpotDesignFile, proposePenpotComponents, type PenpotComponentsDeps } from './penpot-components';

const ROOT = '00000000-0000-0000-0000-000000000000';
const PAGE = 'page-1';
const VARIANT_SET = 'set-1';
const HOSTILE = 'x"; } </style><script>alert(1)</script> {a} `${b}`';

const fill = (fillColor: string) => [{ fillColor, fillOpacity: 1 }];
const leaf = (text: string, fontWeight = '600') => ({ text, fontFamily: 'Inter', fontSize: '14', fontWeight, fontStyle: 'normal', lineHeight: '1.2', letterSpacing: '0', fills: fill('#ffffff') });
const content = (...leaves: object[]) => ({ type: 'root', children: [{ type: 'paragraph-set', children: [{ type: 'paragraph', textAlign: 'left', children: leaves }] }] });

function button(id: string, background: string, weight = '600') {
  return {
    [`${id}-board`]: { id: `${id}-board`, type: 'frame', name: 'Button', parentId: ROOT, x: 0, y: 0, width: 120, height: 40, layout: 'flex', layoutFlexDir: 'row', layoutGap: { rowGap: 8, columnGap: 8 }, layoutPadding: { p1: 10, p2: 16, p3: 10, p4: 16 }, layoutAlignItems: 'center', layoutJustifyContent: 'center', r1: 8, r2: 8, r3: 8, r4: 8, fills: fill(background), shapes: [`${id}-label`] },
    [`${id}-label`]: { id: `${id}-label`, type: 'text', name: 'Label', parentId: `${id}-board`, x: 0, y: 0, width: 60, height: 20, growType: 'auto-width', content: content(leaf('Button', weight)) }
  };
}

const card = {
  'card-board': { id: 'card-board', type: 'frame', name: HOSTILE, parentId: ROOT, x: 0, y: 0, width: 200, height: 100, fills: fill('#f3f4f6'), shapes: ['card-photo', 'card-icon'] },
  'card-photo': { id: 'card-photo', type: 'image', name: 'Photo', parentId: 'card-board', x: 0, y: 0, width: 20, height: 20 },
  'card-icon': { id: 'card-icon', type: 'path', name: 'Icon', parentId: 'card-board', x: 5, y: 5, width: 10, height: 10, fills: fill('#0000ff'), content: 'M5,5L15,15Z' }
};

const objects = { ...button('primary', '#1d4ed8'), ...button('secondary', '#e5e7eb', '450'), ...card };

const component = (id: string, extra: Record<string, unknown>) => ({ id, name: 'Button', path: '', mainInstanceId: `${id}-board`, mainInstancePage: PAGE, ...extra });

const FILE = {
  name: 'Kit',
  data: {
    pages: [PAGE],
    pagesIndex: { [PAGE]: { id: PAGE, name: 'Components', objects: { [ROOT]: { id: ROOT, type: 'frame', shapes: Object.keys(objects).filter((id) => id.endsWith('-board')) }, ...objects } } },
    components: {
      primary: component('primary', { variantId: VARIANT_SET, variantProperties: [{ name: 'Kind', value: 'Primary' }, { name: 'State', value: 'Default' }] }),
      secondary: component('secondary', { variantId: VARIANT_SET, variantProperties: [{ name: 'Kind', value: 'Secondary' }, { name: 'State', value: 'Hover' }] }),
      card: { id: 'card', name: HOSTILE, mainInstanceId: 'card-board', mainInstancePage: PAGE },
      gone: { id: 'gone', name: 'Gone', mainInstanceId: 'nowhere', mainInstancePage: PAGE },
      deleted: { id: 'deleted', name: 'Deleted', mainInstanceId: 'card-board', mainInstancePage: PAGE, deleted: true }
    }
  }
};

const deps = (framework: Framework, written: Record<string, string> = {}, enabled = true): PenpotComponentsDeps => ({
  enabled: () => enabled,
  file: async () => FILE,
  project: async () => ({ tokens: [{ name: '--color-primary', value: '#1d4ed8' }], existing: [], framework, styling: Styling.ScopedCss, directory: 'src/components' }),
  read: async (path) => written[path] ?? null,
  write: async (path, content) => {
    written[path] = content;
  }
});

const planned = async (framework: Framework) => (await proposePenpotComponents(deps(framework)))!;
const contentOf = (plan: Awaited<ReturnType<typeof planned>>, suffix: string) => plan.files.find((file) => file.path.endsWith(suffix))!.content;

describe('Penpot components in the shared tree', () => {
  const design = penpotDesignFile(FILE);

  it('turns the components of one variant set into one component with typed axes', () => {
    const [set] = design.components;

    expect(set.name).toBe('Button');
    expect(set.props.map(({ key, options }) => [key, options])).toEqual([['kind', ['primary', 'secondary']], ['state', ['default', 'hover']]]);
    expect(set.variants.map((variant) => variant.values)).toEqual([{ kind: 'primary', state: 'default' }, { kind: 'secondary', state: 'hover' }]);
  });

  it('reads a component with no variants as a single variant', () => {
    expect(design.components.find((each) => each.id === 'card')!.variants).toHaveLength(1);
  });

  it('skips deleted components and components with no drawn board, and says so', () => {
    expect(design.components.map((each) => each.id)).toEqual(['set-1', 'card']);
    expect(design.warnings.some((warning) => warning.includes('"Gone" has no drawn main board'))).toBe(true);
  });

  it('counts the images it leaves out', () => {
    expect(design.warnings).toContain(`${HOSTILE}: "${HOSTILE}": 1 images or embedded SVG left out`);
  });
});

describe('Penpot components as React and Svelte files', () => {
  it('writes the same component as Figma would: typed props, CSS states, project tokens', async () => {
    const plan = await planned(Framework.React);
    const source = contentOf(plan, 'Button.tsx');
    const css = contentOf(plan, 'button.css');

    expect(source).toContain('kind?: "primary" | "secondary";');
    expect(source).toContain('data-kind={kind}');
    expect(css).toContain(':hover');
    expect(css).toContain('background-color: var(--color-primary);');
    expect(css).toContain('display: flex;');
  });

  it('writes Svelte 5 for the same tree', async () => {
    const plan = await planned(Framework.Svelte);

    expect(plan.files.map((file) => file.path)).toContain('src/components/Button.svelte');
    expect(contentOf(plan, 'Button.svelte')).toContain('$props()');
  });

  it('never writes a weight the CSS cannot hold, nor a Penpot name into code', async () => {
    const plan = await planned(Framework.React);
    const everything = plan.files.map((file) => file.content).join('\n');

    expect(everything).not.toMatch(/undefined|<script|\$\{b\}|`/);
    expect(everything).toMatch(/font-weight: 500;/);
  });

  it('draws a path from a Penpot file as inline SVG in its own box', async () => {
    const plan = await planned(Framework.React);

    expect(plan.files.map((file) => file.content).join('\n')).toContain('M0,0L10,10Z');
  });

  it('does nothing while the flag is off, and writes the files and the links when on', async () => {
    const written: Record<string, string> = {};

    expect(await proposePenpotComponents(deps(Framework.React, written, false))).toBeNull();

    const plan = (await proposePenpotComponents(deps(Framework.React, written)))!;
    await applyComponents(deps(Framework.React, written), plan);

    expect(Object.keys(written)).toContain('src/components/Button.tsx');
  });
});
