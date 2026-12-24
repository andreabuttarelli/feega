import { describe, expect, it } from 'vitest';
import { Styling } from './emit-style';
import type { FigmaFile, FigmaNode } from './figma-file';
import { frame, solid, text } from './fixtures';
import { Framework, planImport } from './import-plan';
import { Routing } from './page-files';
import { ScreenMode } from './page-plan';

const CARD = '1:1';

const card = (id: string, title: string, body: string, image: string, badge: boolean): FigmaNode[] => [
  { id: `${id}:img`, name: 'Cover', type: 'FRAME', fills: [{ type: 'IMAGE', imageRef: image }], layoutSizingHorizontal: 'FILL', layoutSizingVertical: 'FIXED', absoluteBoundingBox: { x: 0, y: 0, width: 300, height: 120 } },
  text(`${id}:t`, title, { name: 'Title', fills: [solid('#111111')] }),
  text(`${id}:b`, body, { name: 'Text', fills: [solid('#555555')] }),
  { ...frame(`${id}:badge`, 'Badge', { layoutMode: 'HORIZONTAL', visible: badge, fills: [solid('#ffedd5')] }), children: [text(`${id}:bt`, 'New', { name: 'Label' })] }
];

const cardBox = (id: string, name: string, type: string, parts: FigmaNode[], extra: Partial<FigmaNode> = {}): FigmaNode => ({ ...frame(id, name, { type, layoutMode: 'VERTICAL', itemSpacing: 8, ...extra }), children: parts });

const file = (): FigmaFile => {
  const main = cardBox(CARD, 'Card', 'COMPONENT', card(CARD, 'Original title', 'Original text', 'aaaa1111', false));
  const instances = [
    ['2:1', 'Fast', 'Ships in a day', 'bbbb2222', true],
    ['2:2', 'Calm', 'No noise', 'cccc3333', false],
    ['2:3', 'Small', 'Fits a pocket', 'dddd4444', true]
  ] as const;
  const row = { ...frame('3:0', 'Cards', { layoutMode: 'HORIZONTAL', itemSpacing: 16, layoutSizingHorizontal: 'FILL' }), children: instances.map(([id, title, body, image, badge]) => cardBox(id, 'Card', 'INSTANCE', card(id, title, body, image, badge), { componentId: CARD, layoutSizingHorizontal: 'FILL' })) };
  const screen = { ...frame('4:0', 'Features', { layoutMode: 'VERTICAL', layoutSizingHorizontal: 'FIXED', layoutSizingVertical: 'HUG', absoluteBoundingBox: { x: 0, y: 0, width: 1200, height: 700 } }), children: [row] };

  return { document: { id: '0:0', name: 'Document', type: 'DOCUMENT', children: [{ id: '0:1', name: 'Page', type: 'CANVAS', children: [main, screen] }] }, components: { [CARD]: { name: 'Card' } } };
};

const images = { aaaa1111: '/figma/a.png', bbbb2222: '/figma/b.png', cccc3333: '/figma/c.png', dddd4444: '/figma/d.png' };

const plan = (framework: Framework) => planImport({ file: file(), images, tokens: [], existing: [], links: {}, framework, styling: Styling.ScopedCss, directory: 'src/lib/components', pages: { picks: [{ id: 'screen-features', mode: ScreenMode.Page }], routing: framework === Framework.React ? Routing.NextApp : Routing.SvelteKit, routesDir: framework === Framework.React ? 'app' : 'src/routes', taken: [] } });

describe('text, image and visibility overrides on instances', () => {
  it.each([Framework.Svelte, Framework.React])('%s: each card keeps its own title, text, image and badge', (framework) => {
    const { files } = plan(framework);
    const page = files.find((one) => /features\/(\+page\.svelte|page\.tsx)$/.test(one.path))!.content;
    const component = files.find((one) => one.path.startsWith('src/lib/components/Card.'))!.content;

    for (const word of ['Fast', 'Ships in a day', 'Calm', 'No noise', 'Small', 'Fits a pocket', '/figma/b.png', '/figma/c.png', '/figma/d.png']) {
      expect(page).toContain(word);
    }
    expect(component).toContain('Original title');
    expect(component).toContain('Original text');
    expect(component).toContain('/figma/a.png');
    expect(page.match(/<Card /g)).toHaveLength(3);
  });
});

const TICK = 'M1 8L6 13L15 3';

const tick = (id: string, visible: boolean): FigmaNode => ({ id, name: 'Tick', type: 'VECTOR', visible, fillGeometry: [{ path: TICK, windingRule: 'NONZERO' }], fills: [solid('#ffffff')], absoluteBoundingBox: { x: 0, y: 0, width: 16, height: 16 } });

const checkboxFile = (): FigmaFile => {
  const member = (id: string, checked: string): FigmaNode => ({ ...frame(id, `Checked=${checked}`, { type: 'COMPONENT', layoutMode: 'HORIZONTAL', fills: [solid(checked === 'On' ? '#2563eb' : '#ffffff')] }), children: [tick(`${id}:t`, checked === 'On')] });
  const set: FigmaNode = { ...frame('7:0', 'Checkbox', { type: 'COMPONENT_SET', componentPropertyDefinitions: { Checked: { type: 'VARIANT', defaultValue: 'Off', variantOptions: ['Off', 'On'] } } }), children: [member('7:1', 'Off'), member('7:2', 'On')] };

  return { document: { id: '0:0', name: 'Document', type: 'DOCUMENT', children: [{ id: '0:1', name: 'Page', type: 'CANVAS', children: [set] }] }, components: { '7:1': { name: 'Checked=Off', componentSetId: '7:0' }, '7:2': { name: 'Checked=On', componentSetId: '7:0' } }, componentSets: { '7:0': { name: 'Checkbox' } } };
};

describe('a vector hidden in one variant', () => {
  it.each([Framework.Svelte, Framework.React])('%s: stays in the component and shows in the variant that shows it', (framework) => {
    const { files } = planImport({ file: checkboxFile(), images: {}, tokens: [], existing: [], links: {}, framework, styling: Styling.ScopedCss, directory: 'src/lib/components' });
    const component = files.find((one) => one.path.includes('Checkbox.'))!.content;
    const sheet = files.find((one) => one.path.endsWith('.css'))?.content ?? component;

    expect(component).toContain(TICK);
    expect(sheet).toMatch(/display: none/);
    expect(sheet).toMatch(/on[^{]*tick[^{]*\{\s*display: unset/i);
  });
});
