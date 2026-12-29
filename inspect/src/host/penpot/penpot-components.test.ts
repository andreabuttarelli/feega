import { describe, expect, it } from 'vitest';
import { Styling } from '@feega/figma-components/emit-style';
import { Framework } from '@feega/figma-components/import-plan';
import { planDesign } from '@feega/figma-components/import-plan';
import { Routing } from '@feega/figma-components/page-files';
import { ScreenMode } from '@feega/figma-components/page-plan';
import { MAX_COMPONENTS, penpotDesignFile, penpotScreens, penpotSource } from './penpot-components';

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

const planned = async (framework: Framework) => planDesign({ design: penpotDesignFile(FILE), tokens: [{ name: '--color-primary', value: '#1d4ed8' }], existing: [], links: {}, framework, styling: Styling.ScopedCss, directory: 'src/components' });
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
});

const fadedFile = (fillOpacity: number) => ({
  name: 'Faded',
  data: {
    pages: [PAGE],
    pagesIndex: { [PAGE]: { id: PAGE, name: 'Components', objects: { [ROOT]: { id: ROOT, type: 'frame', shapes: ['wash-board'] }, 'wash-board': { id: 'wash-board', type: 'frame', name: 'Wash', parentId: ROOT, x: 0, y: 0, width: 50, height: 20, shapes: ['wash-path'] }, 'wash-path': { id: 'wash-path', type: 'path', name: 'Area', parentId: 'wash-board', x: 0, y: 0, width: 50, height: 20, fills: [{ fillColor: '#31efb8', fillOpacity }], content: 'M0,0L50,0L50,20Z' } } } },
    components: { wash: { id: 'wash', name: 'Wash', mainInstanceId: 'wash-board', mainInstancePage: PAGE } }
  }
});

describe('a Penpot path filled with a see-through colour', () => {
  it('keeps the colour and its opacity instead of the current text colour', async () => {
    const plan = await planDesign({ design: penpotDesignFile(fadedFile(0.1)), tokens: [], existing: [], links: {}, framework: Framework.React, styling: Styling.ScopedCss, directory: 'src/components' });
    const drawn = plan.files.map((file) => file.content).join('\n');

    expect(drawn).toContain('fill="#31efb8"');
    expect(drawn).toContain('opacity="0.1"');
  });
});

const LINE_FILE = {
  name: 'Lines',
  data: {
    pages: [PAGE],
    pagesIndex: { [PAGE]: { id: PAGE, name: 'Components', objects: { [ROOT]: { id: ROOT, type: 'frame', shapes: ['line-board'] }, 'line-board': { id: 'line-board', type: 'frame', name: 'Line', parentId: ROOT, x: 0, y: 0, width: 50, height: 20, shapes: ['line-path'] }, 'line-path': { id: 'line-path', type: 'path', name: 'Rule', parentId: 'line-board', x: 0, y: 0, width: 50, height: 20, fills: [], strokes: [{ strokeColor: '#336699', strokeOpacity: 1, strokeWidth: 3, strokeAlignment: 'center' }], content: 'M0,0L50,20' } } } },
    components: { line: { id: 'line', name: 'Line', mainInstanceId: 'line-board', mainInstancePage: PAGE } }
  }
};

describe('a Penpot path that is only a stroke', () => {
  it('keeps its stroke and stays unfilled', async () => {
    const plan = await planDesign({ design: penpotDesignFile(LINE_FILE), tokens: [], existing: [], links: {}, framework: Framework.React, styling: Styling.ScopedCss, directory: 'src/components' });
    const drawn = plan.files.map((file) => file.content).join('\n');

    expect(drawn).toContain('fill="none"');
    expect(drawn).toContain('stroke="#336699"');
  });
});

const screenBoard = (id: string, name: string, width: number, height: number) => ({
  [id]: { id, type: 'frame', name, parentId: ROOT, x: 0, y: 0, width, height, fills: fill('#ffffff'), shapes: [`${id}-title`] },
  [`${id}-title`]: { id: `${id}-title`, type: 'text', name: 'Title', parentId: id, x: 0, y: 0, width: 200, height: 40, growType: 'auto-width', content: content(leaf('Welcome')) }
});

const SCREENS_OBJECTS = { ...screenBoard('home-desktop', 'Home desktop', 1280, 800), ...screenBoard('home-phone', 'Home phone', 390, 700), ...screenBoard('tiny', 'Tiny', 100, 100), ...button('primary', '#1d4ed8') };

const SCREENS_FILE = {
  name: 'Site',
  data: {
    pages: [PAGE],
    pagesIndex: { [PAGE]: { id: PAGE, name: 'Pages', objects: { [ROOT]: { id: ROOT, type: 'frame', shapes: ['home-desktop', 'home-phone', 'tiny', 'primary-board'] }, ...SCREENS_OBJECTS } } },
    components: { primary: component('primary', {}) }
  }
};

describe('Penpot boards as screens', () => {
  const [home, ...others] = penpotScreens(SCREENS_FILE);

  it('groups a desktop board and a phone board of one page, and leaves out small boards and component boards', () => {
    expect(others).toEqual([]);
    expect(home!.name).toBe('Home');
    expect(home!.frames.map((frame) => frame.widthClass)).toEqual(['desktop', 'phone']);
  });

  it('writes the page with the same emitter as a Figma screen', () => {
    const plan = planDesign({ design: penpotDesignFile(SCREENS_FILE), screens: [home!], tokens: [], existing: [], links: {}, framework: Framework.Svelte, styling: Styling.ScopedCss, directory: 'src/components', pages: { picks: [{ id: home!.id, mode: ScreenMode.Page }], routing: Routing.SvelteKit, routesDir: 'src/routes', taken: [] } });

    expect(plan.pages.map((page) => page.route)).toEqual(['home']);
    expect(plan.files.find((file) => file.path === 'src/routes/home/+page.svelte')!.content).toContain('Welcome');
  });

  it('names the fonts the file draws with, once', () => {
    expect(penpotSource(SCREENS_FILE).fonts).toEqual(['Inter']);
  });

  it('names a font once when a file writes it with and without quotes', () => {
    const file = { data: { pagesIndex: { a: { objects: { x: { fontFamily: 'Roboto' }, y: { fontFamily: '"Roboto"' }, z: { fontFamily: '"Bungee"' } } } } } };

    expect(penpotSource(file).fonts).toEqual(['Roboto', 'Bungee']);
  });
});

const twinPage = (id: string, name: string, colour: string) => ({ id, name, objects: { [ROOT]: { id: ROOT, type: 'frame', shapes: ['twin'] }, twin: { id: 'twin', type: 'frame', name, parentId: ROOT, x: 0, y: 0, width: 1280, height: 800, fills: fill(colour), shapes: ['twin-title'] }, 'twin-title': { id: 'twin-title', type: 'text', name: 'Title', parentId: 'twin', x: 0, y: 0, width: 200, height: 40, growType: 'auto-width', content: content(leaf(name)) } } });

describe('an empty board of screen size', () => {
  it('is not a screen', () => {
    const file = { data: { pages: [PAGE], pagesIndex: { [PAGE]: { id: PAGE, name: 'Pages', objects: { [ROOT]: { id: ROOT, type: 'frame', shapes: ['blank'] }, blank: { id: 'blank', type: 'frame', name: 'Blank', parentId: ROOT, x: 0, y: 0, width: 1280, height: 800, shapes: [] } } } }, components: {} } };

    expect(penpotScreens(file)).toEqual([]);
  });
});

describe('two pages that hold a board with the same id', () => {
  it('draws each board from its own page', () => {
    const file = { name: 'Twins', data: { pages: ['p-dark', 'p-light'], pagesIndex: { 'p-dark': twinPage('p-dark', 'Night', '#141416'), 'p-light': twinPage('p-light', 'Day', '#fbfbfb') }, components: {} } };
    const colours = penpotScreens(file).map((screen) => [screen.name, JSON.stringify(screen.doc())]);

    expect(colours.find(([name]) => name === 'Day')![1]).toContain('#fbfbfb');
    expect(colours.find(([name]) => name === 'Night')![1]).toContain('#141416');
  });
});

const borderedPage = (alignment: string) => ({ id: 'p', name: 'Edge', objects: { [ROOT]: { id: ROOT, type: 'frame', shapes: ['card'] }, card: { id: 'card', type: 'frame', name: 'Card', parentId: ROOT, x: 0, y: 0, width: 1280, height: 800, fills: fill('#ffffff'), strokes: [{ strokeColor: '#353945', strokeOpacity: 1, strokeWidth: 2, strokeAlignment: alignment }], shapes: ['card-title'] }, 'card-title': { id: 'card-title', type: 'text', name: 'Title', parentId: 'card', x: 0, y: 0, width: 200, height: 40, growType: 'auto-width', content: content(leaf('Edge')) } } });

describe('a Penpot board with a border', () => {
  it.each([['inner', '-2px'], ['center', '-1px'], ['outer', '0px']])('draws the %s border in the page', (alignment, offset) => {
    const file = { name: 'Edge', data: { pages: ['p'], pagesIndex: { p: borderedPage(alignment) }, components: {} } };
    const [screen] = penpotScreens(file);
    const plan = planDesign({ design: penpotDesignFile(file), screens: [screen!], tokens: [], existing: [], links: {}, framework: Framework.Svelte, styling: Styling.ScopedCss, directory: 'src/components', pages: { picks: [{ id: screen!.id, mode: ScreenMode.Page }], routing: Routing.SvelteKit, routesDir: 'src/routes', taken: [] } });
    const page = plan.files.find((file) => file.path.endsWith('+page.svelte'))!.content;

    expect(page).toContain('outline: 2px solid #353945');
    expect(page).toContain(`outline-offset: ${offset}`);
  });
});

const manyBoards = (count: number) => {
  const ids = Array.from({ length: count }, (_, at) => `m${at}`);
  const objects = Object.assign({}, ...ids.map((id) => button(id, '#1d4ed8')));

  return { name: 'Big', data: { pages: [PAGE], pagesIndex: { [PAGE]: { id: PAGE, name: 'Main', objects: { [ROOT]: { id: ROOT, type: 'frame', shapes: ids.map((id) => `${id}-board`) }, ...objects } } }, components: Object.fromEntries(ids.map((id) => [id, component(id, { name: id })])) } };
};

describe('a Penpot file with a thousand components', () => {
  it('reads the first ones and says how many were left for later', () => {
    const design = penpotDesignFile(manyBoards(1009));

    expect(design.components).toHaveLength(MAX_COMPONENTS);
    expect(design.warnings).toContain(`Large file: the first ${MAX_COMPONENTS} of 1009 components are read. Import again from a smaller file for the rest.`);
  });
});

describe('a Penpot straight line', () => {
  it('keeps a box of at least one pixel so the browser paints it', () => {
    const page = { id: 'p', name: 'Lines', objects: { [ROOT]: { id: ROOT, type: 'frame', shapes: ['sheet'] }, sheet: { id: 'sheet', type: 'frame', name: 'Sheet', parentId: ROOT, x: 0, y: 0, width: 1280, height: 800, shapes: ['rule'] }, rule: { id: 'rule', type: 'path', name: 'Rule', parentId: 'sheet', x: 10, y: 60, width: 650, height: 0, fills: [], strokes: [{ strokeColor: '#353945', strokeOpacity: 1, strokeWidth: 1, strokeAlignment: 'center' }], content: 'M10,60L660,60' } } };
    const file = { name: 'Lines', data: { pages: ['p'], pagesIndex: { p: page }, components: {} } };
    const [screen] = penpotScreens(file);
    const plan = planDesign({ design: penpotDesignFile(file), screens: [screen!], tokens: [], existing: [], links: {}, framework: Framework.Svelte, styling: Styling.ScopedCss, directory: 'src/components', pages: { picks: [{ id: screen!.id, mode: ScreenMode.Page }], routing: Routing.SvelteKit, routesDir: 'src/routes', taken: [] } });
    const drawn = plan.files.find((file) => file.path.endsWith('+page.svelte'))!.content;

    expect(drawn).toContain('height: 1px;');
    expect(drawn).toContain('viewBox="0 0 650 1"');
  });
});

describe('a Penpot stroke with round ends', () => {
  it('keeps the round caps', () => {
    const page = { id: 'p', name: 'Arc', objects: { [ROOT]: { id: ROOT, type: 'frame', shapes: ['sheet'] }, sheet: { id: 'sheet', type: 'frame', name: 'Sheet', parentId: ROOT, x: 0, y: 0, width: 1280, height: 800, shapes: ['arc'] }, arc: { id: 'arc', type: 'path', name: 'Arc', parentId: 'sheet', x: 10, y: 10, width: 50, height: 30, fills: [], strokes: [{ strokeColor: '#31efb8', strokeOpacity: 1, strokeWidth: 6, strokeAlignment: 'center', strokeCapStart: 'round', strokeCapEnd: 'round' }], content: 'M10,40L60,10' } } };
    const file = { name: 'Arc', data: { pages: ['p'], pagesIndex: { p: page }, components: {} } };
    const [screen] = penpotScreens(file);
    const plan = planDesign({ design: penpotDesignFile(file), screens: [screen!], tokens: [], existing: [], links: {}, framework: Framework.Svelte, styling: Styling.ScopedCss, directory: 'src/components', pages: { picks: [{ id: screen!.id, mode: ScreenMode.Page }], routing: Routing.SvelteKit, routesDir: 'src/routes', taken: [] } });

    expect(plan.files.find((file) => file.path.endsWith('+page.svelte'))!.content).toContain('stroke-linecap="round"');
  });
});

describe('a Penpot line turned by 90 degrees', () => {
  it('is drawn where it lands, not turned a second time', () => {
    const page = { id: 'p', name: 'Turn', objects: { [ROOT]: { id: ROOT, type: 'frame', shapes: ['sheet'] }, sheet: { id: 'sheet', type: 'frame', name: 'Sheet', parentId: ROOT, x: 0, y: 0, width: 1280, height: 800, shapes: ['edge'] }, edge: { id: 'edge', type: 'path', name: 'Edge', parentId: 'sheet', x: -500, y: 300, width: 800, height: 0, rotation: 90, points: [{ x: 60, y: -100 }, { x: 60, y: 700 }, { x: 60, y: 700 }, { x: 60, y: -100 }], fills: [], strokes: [{ strokeColor: '#353945', strokeOpacity: 1, strokeWidth: 1, strokeAlignment: 'center' }], content: 'M60,-100L60,700' } } };
    const file = { name: 'Turn', data: { pages: ['p'], pagesIndex: { p: page }, components: {} } };
    const [screen] = penpotScreens(file);
    const plan = planDesign({ design: penpotDesignFile(file), screens: [screen!], tokens: [], existing: [], links: {}, framework: Framework.Svelte, styling: Styling.ScopedCss, directory: 'src/components', pages: { picks: [{ id: screen!.id, mode: ScreenMode.Page }], routing: Routing.SvelteKit, routesDir: 'src/routes', taken: [] } });
    const drawn = plan.files.find((file) => file.path.endsWith('+page.svelte'))!.content;

    expect(drawn).not.toContain('rotate(');
    expect(drawn).toContain('height: 800px;');
    expect(drawn).toContain('left: 60px;');
  });
});
