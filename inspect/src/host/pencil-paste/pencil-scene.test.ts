import { describe, expect, it } from 'vitest';
import { AddStyle } from '@feega/live-edit/add-node';
import { DesignTool } from '../design-tool';
import { designMarkup } from '../design-paste/emit';
import LANDING from './landing.fixture.json';
import { LeftOutKind, pencilScene } from './pencil-scene';

const HTML_FILE = 'index.html';
const HOSTILE_PATHS = [
  'M0,0L10,10"/><script>alert(1)</script>',
  'M0,0 L10,10 </svg><script>x</script>',
  'M0,0L10,10Z" onload="x',
  'M0,0L10,10`${x}`',
  'M0,0L{1},2',
  'javascript:alert(1)',
  'M0,0L1e999,NaN',
  'M0,0 Q'
];
const HOSTILE_FAMILY = 'x"; } </style><script>alert(1)</script> {a} `${b}` \\ [c] */ <!--';
const HOSTILE_VALUE = '1;} </style><script>alert(1)</script>';

function docWith(children: Record<string, unknown>[], extra: Record<string, unknown> = {}) {
  return {
    version: '2.28',
    ...extra,
    children: [{ id: 'page-1', type: 'page', name: 'Page', children }]
  };
}

function rendered(file: unknown, frameId: string, theme?: Record<string, string>, style = AddStyle.Plain) {
  const scene = pencilScene(file, frameId, theme);
  if (!scene) {
    return null;
  }
  const out = designMarkup(scene.nodes, { file: HTML_FILE, style }, DesignTool.Penpot, scene.sheetId);

  return { scene, markup: out?.markup ?? '', css: out?.sheet?.css ?? '' };
}

describe('Pencil landing page fixture', () => {
  it('maps header, hero, three cards, and three overridden button instances in light mode', () => {
    const out = rendered(LANDING, 'landing-frame')!;

    expect(out).not.toBeNull();
    expect(out.markup).toContain('Orbit');
    expect(out.markup).toContain('Sign in');
    expect(out.markup).toContain('Start free');
    expect(out.markup).toContain('Read docs');
    expect(out.markup).toContain('Flex layout');
    expect(out.markup).toContain('Themed variables');
    expect(out.markup).toContain('Component refs');
    expect(out.markup).toContain('<svg');
    expect(out.markup).toContain('d="M14,2L26,24H2Z"');
    expect(out.css).toContain('background-color: #f8fafc;');
    expect(out.css).toContain('background-color: #ffffff;');
    expect(out.css).toContain('background-image: linear-gradient(225deg, #1d4ed8 0%, #7c3aed 100%);');
    expect(out.css).toContain('border-radius: 50%;');
    expect(out.css).toContain('opacity: 0.85;');
    expect(out.css).toContain('flex: 1 1 0;');
    expect(out.css).toContain('min-width: 0;');
    expect(out.css).toContain('align-self: stretch;');
    expect(out.css).toContain('overflow: hidden;');
    expect(out.scene.leftOut).toEqual([]);
  });

  it('resolves dark theme variables on a themed ref or theme argument', () => {
    const viaRef = rendered(LANDING, 'landing-dark')!;
    const viaArg = rendered(LANDING, 'landing-frame', { mode: 'dark' })!;

    expect(viaRef.css).toContain('background-color: #0f172a;');
    expect(viaRef.css).toContain('background-color: #1e293b;');
    expect(viaRef.css).toContain('color: #f8fafc;');
    expect(viaArg.css).toContain('background-color: #0f172a;');
  });

  it('returns null when the frame id does not exist', () => {
    expect(pencilScene(LANDING, 'missing-frame')).toBeNull();
  });
});

describe('Pencil nested ref overrides and replacements', () => {
  const file = docWith([
    {
      id: 'btn',
      type: 'frame',
      reusable: true,
      children: [{ id: 'lbl', type: 'text', content: 'Default', fill: '#111111' }]
    },
    {
      id: 'alert',
      type: 'frame',
      reusable: true,
      children: [
        { id: 'slot', type: 'frame', children: [{ id: 'old', type: 'text', content: 'Old', fill: '#111111' }] },
        { id: 'ok', type: 'ref', ref: 'btn', descendants: { lbl: { content: 'OK' } } },
        { id: 'cancel', type: 'ref', ref: 'btn', descendants: { lbl: { content: 'Cancel' } } }
      ]
    },
    {
      id: 'dialog',
      type: 'ref',
      ref: 'alert',
      descendants: {
        'ok/lbl': { content: 'Save', fill: '#00aa00' },
        slot: { children: [{ id: 'new-msg', type: 'text', content: 'Replaced child', fill: '#222222' }] },
        cancel: { id: 'dot', type: 'ellipse', width: 10, height: 10, fill: '#ff0000' }
      }
    }
  ]);

  it('applies nested slash paths, children replacement, and full node replacement', () => {
    const out = rendered(file, 'dialog')!;

    expect(out.markup).toContain('Save');
    expect(out.markup).toContain('Replaced child');
    expect(out.markup).not.toContain('Old');
    expect(out.markup).not.toContain('Cancel');
    expect(out.css).toContain('color: #00aa00;');
    expect(out.css).toContain('border-radius: 50%;');
  });
});

describe('Pencil left-out kinds and safety boundaries', () => {
  it('records script, image, import, icon, shader, glass, mesh_gradient, and browser as left out', () => {
    const file = docWith(
      [
        {
          id: 'root',
          type: 'frame',
          width: 400,
          height: 300,
          fill: [
            { type: 'image', url: 'file:///etc/passwd' },
            { type: 'shader', url: './evil.glsl' },
            { type: 'mesh_gradient', columns: 2, rows: 2, colors: ['#fff', '#000', '#000', '#fff'] }
          ],
          effect: [
            { type: 'glass', tint: '#ffffff40', blur: 12 },
            { type: 'shader', url: 'https://evil.example/s.glsl' }
          ],
          children: [
            { id: 's1', type: 'script', scriptUri: './run.js', inputs: { x: 1 } },
            { id: 'i1', type: 'icon', library: 'phosphor', icon: 'check', width: 16, height: 16, fill: '#000' },
            { id: 'b1', type: 'browser', url: 'https://example.com', width: 300, height: 200 },
            { id: 'r1', type: 'ref', ref: 'ui:button' }
          ]
        }
      ],
      { imports: { ui: './ui.pen' } }
    );

    const scene = pencilScene(file, 'root')!;
    const counts = Object.fromEntries(scene.leftOut.map((item) => [item.kind, item.count]));

    expect(counts).toEqual({
      [LeftOutKind.Import]: 2,
      [LeftOutKind.Image]: 1,
      [LeftOutKind.Shader]: 2,
      [LeftOutKind.MeshGradient]: 1,
      [LeftOutKind.Glass]: 1,
      [LeftOutKind.Script]: 1,
      [LeftOutKind.Icon]: 1,
      [LeftOutKind.Browser]: 1
    });
  });

  it('guards against ref cycles, variable cycles, and excessive nesting depth', () => {
    const cyclicRefs = docWith([
      { id: 'a', type: 'frame', reusable: true, children: [{ id: 'to-b', type: 'ref', ref: 'b' }] },
      { id: 'b', type: 'frame', reusable: true, children: [{ id: 'to-a', type: 'ref', ref: 'a' }] },
      { id: 'self', type: 'ref', ref: 'self' }
    ]);
    const cyclicVars = docWith(
      [{ id: 'box', type: 'rectangle', width: '$v1', height: 20, fill: '$c1' }],
      {
        variables: {
          v1: { type: 'number', value: '$v2' },
          v2: { type: 'number', value: '$v1' },
          c1: { type: 'color', value: '$c1' }
        }
      }
    );

    expect(pencilScene(cyclicRefs, 'a')?.nodes).toHaveLength(1);
    expect(pencilScene(cyclicRefs, 'self')?.nodes).toEqual([]);
    expect(rendered(cyclicVars, 'box')?.css).not.toContain('NaN');

    let deep: Record<string, unknown> = { id: 'leaf', type: 'rectangle', width: 10, height: 10, fill: '#000000' };
    for (let i = 0; i < 40; i += 1) {
      deep = { id: `f-${i}`, type: 'frame', children: [deep] };
    }
    const deepOut = rendered(docWith([deep]), 'f-39')!;
    const depthCount = (deepOut.markup.match(/<div/g) ?? []).length;

    expect(depthCount).toBeLessThanOrEqual(32);
  });

  it('emits clean Tailwind utilities for the landing page fixture without undefined tokens', () => {
    const out = rendered(LANDING, 'landing-frame', undefined, AddStyle.Tailwind)!;

    expect(out.markup).toContain('flex-col');
    expect(out.markup).toContain('[flex:1_1_0]');
    expect(out.markup).toContain('min-w-0');
    expect(out.markup).toContain('self-stretch');
    expect(out.markup).not.toContain('undefined');
  });
});

describe('Pencil hostile values', () => {
  it.each(HOSTILE_PATHS)('drops hostile SVG path %j', (geometry) => {
    const file = docWith([{ id: 'root', type: 'frame', width: 100, height: 100, children: [{ id: 'p', type: 'path', width: 20, height: 20, geometry, fill: '#0000ff' }] }]);
    const out = rendered(file, 'root')!;

    expect(out.markup).not.toMatch(/<script|onload|javascript:|\$\{|`|<path/i);
  });

  it('sanitizes hostile font family, numeric fields, colors, and prototype keys', () => {
    const file = docWith(
      [
        {
          id: 'root',
          type: 'frame',
          name: HOSTILE_FAMILY,
          width: HOSTILE_VALUE,
          height: HOSTILE_VALUE,
          fill: 'red; } </style><script>alert(1)</script>',
          cornerRadius: HOSTILE_VALUE,
          gap: HOSTILE_VALUE,
          padding: HOSTILE_VALUE,
          children: [
            {
              id: 't',
              type: 'text',
              content: '<script>alert(1)</script> {x}',
              fill: '$__proto__',
              fontFamily: HOSTILE_FAMILY,
              fontSize: HOSTILE_VALUE,
              fontWeight: HOSTILE_VALUE,
              lineHeight: HOSTILE_VALUE,
              letterSpacing: HOSTILE_VALUE
            },
            { id: 'r', type: 'ref', ref: 'constructor' }
          ]
        }
      ],
      { variables: {} }
    );

    const out = rendered(file, 'root')!;

    expect(out.css).not.toMatch(/<script|<\/style>|javascript:|\$\{|`|\\|\[|\]/);
    expect(out.markup).not.toContain('<script>');
    expect(out.css).not.toMatch(/font-weight:\s*[^;\n]*[^\d;\s]/);
    expect(out.css).not.toMatch(/line-height:\s*[^;\n]*[^\d.;\s]/);
  });

  it('handles null, primitives, and malformed JSON safely', () => {
    expect(pencilScene(null, 'a')).toBeNull();
    expect(pencilScene('bad', 'a')).toBeNull();
    expect(pencilScene([], 'a')).toBeNull();
    expect(pencilScene({ children: [null, 42] }, 'a')).toBeNull();
  });
});

describe('Pencil layout, text, strokes, lines, icons, and paths', () => {
  it('keeps line breaks and leading spaces safely for auto and fixed-width text', () => {
    const file = docWith([
      {
        id: 'root',
        type: 'frame',
        layout: 'vertical',
        width: 300,
        children: [
          { id: 't1', type: 'text', name: 'codeLine', content: '  "k": "<x>"\n    next', fill: '#111111' },
          { id: 't2', type: 'text', name: 'para', textGrowth: 'fixed-width', width: 200, content: 'first\n  second', fill: '#222222' }
        ]
      }
    ]);

    const out = rendered(file, 'root')!;

    expect(out.css).toContain('white-space: pre;');
    expect(out.css).toContain('white-space: pre-wrap;');
    expect(out.markup).toContain('  "k": "&lt;x&gt;"\n    next');
    expect(out.markup).toContain('first\n  second');
  });

  it('draws old strokes with uniform or per-side thickness and border-box sizing', () => {
    const file = docWith([
      {
        id: 'root',
        type: 'frame',
        layout: 'vertical',
        width: 400,
        children: [
          { id: 'card', type: 'frame', name: 'card', width: 200, stroke: { align: 'inside', thickness: 2, fill: '#334455' } },
          { id: 'row', type: 'frame', name: 'row', width: 'fill_container', stroke: { thickness: { top: 1, bottom: 3 }, fill: '#112233' } }
        ]
      }
    ]);

    const out = rendered(file, 'root')!;

    expect(out.css).toContain('border: 2px solid #334455;');
    expect(out.css).toContain('border-top: 1px solid #112233;');
    expect(out.css).toContain('border-bottom: 3px solid #112233;');
    expect(out.css).toContain('box-sizing: border-box;');
  });

  it('draws line nodes in free layouts and inside flex layouts', () => {
    const file = docWith([
      {
        id: 'root',
        type: 'frame',
        layout: 'vertical',
        width: 400,
        children: [
          {
            id: 'canvas',
            type: 'frame',
            layout: 'none',
            width: 400,
            height: 200,
            children: [
              { id: 'vl', type: 'line', name: 'vline', x: 12, y: 4, width: 0, height: 120, stroke: { thickness: 1, fill: '#223344' } }
            ]
          },
          { id: 'hl', type: 'line', name: 'hline', width: 320, height: 0, stroke: { thickness: 2, fill: '#445566' } }
        ]
      }
    ]);

    const out = rendered(file, 'root')!;

    expect(out.scene.leftOut).toEqual([]);
    expect(out.css).toMatch(/\.vline \{[^}]*position: absolute;[^}]*left: 12px;[^}]*top: 4px;[^}]*width: 1px;[^}]*height: 120px;[^}]*background-color: #223344;/s);
    expect(out.css).toMatch(/\.hline \{[^}]*width: 320px;[^}]*height: 2px;[^}]*flex-shrink: 0;[^}]*background-color: #445566;/s);
  });

  it('inlines lucide icons and keeps sized empty boxes for missing, non-lucide, or hostile icons', () => {
    const file = docWith([
      {
        id: 'root',
        type: 'frame',
        layout: 'horizontal',
        width: 300,
        children: [
          { id: 'i1', type: 'icon_font', name: 'term', iconFontFamily: 'lucide', iconFontName: 'terminal', width: 20, height: 20, fill: '#112233' },
          { id: 'i2', type: 'icon', name: 'cp', library: 'lucide', icon: 'copy', width: 16, height: 16, fill: '#445566' },
          { id: 'i2b', type: 'icon_font', name: 'bolt', iconFontFamily: 'lucide', iconFontName: 'zap', width: 20, height: 20, fill: '#0ea5e9' },
          { id: 'i3', type: 'icon_font', name: 'missing', iconFontFamily: 'lucide', iconFontName: 'no-such-icon-999', width: 18, height: 18, fill: '#778899' },
          { id: 'i4', type: 'icon_font', name: 'other', iconFontFamily: 'material', iconFontName: 'home', width: 24, height: 24, fill: '#778899' },
          { id: 'i5', type: 'icon_font', name: 'evil', iconFontFamily: 'lucide', iconFontName: '../package.json', width: 14, height: 14, fill: '#778899' }
        ]
      }
    ]);

    const out = rendered(file, 'root')!;

    expect(out.markup).toContain('<svg class="term" viewBox="0 0 24 24" fill="none">');
    expect(out.markup).toContain('M4,17l6,-6,-6,-6');
    expect(out.markup).toContain('stroke="#112233"');
    expect(out.markup).toContain('<svg class="cp" viewBox="0 0 24 24" fill="none">');
    expect(out.markup).toContain('<svg class="bolt" viewBox="0 0 24 24" fill="none">');
    expect(out.markup).toContain('<div class="missing"></div>');
    expect(out.markup).toContain('<div class="other"></div>');
    expect(out.markup).toContain('<div class="evil"></div>');
    expect(out.css).toMatch(/\.missing \{[^}]*width: 18px;[^}]*height: 18px;/s);
    expect(out.css).toMatch(/\.other \{[^}]*width: 24px;[^}]*height: 24px;/s);
    expect(out.scene.leftOut).toEqual([{ kind: LeftOutKind.Icon, count: 3 }]);
  });

  it('defaults flex align-items to flex-start, equalizes fill_container siblings, and prevents fixed shrink', () => {
    const file = docWith([
      {
        id: 'root',
        type: 'frame',
        layout: 'vertical',
        width: 600,
        children: [
          { id: 'pill', type: 'frame', name: 'pill', children: [{ id: 'pl', type: 'text', content: 'Run' }] },
          {
            id: 'row',
            type: 'frame',
            name: 'row',
            layout: 'horizontal',
            width: 'fill_container',
            children: [
              { id: 'tile', type: 'frame', name: 'tile', width: 40, height: 40 },
              { id: 'c1', type: 'frame', name: 'leftCard', layout: 'vertical', width: 'fill_container' },
              { id: 'c2', type: 'frame', name: 'rightCard', layout: 'vertical', width: 'fill_container' }
            ]
          }
        ]
      }
    ]);

    const out = rendered(file, 'root')!;

    expect(out.css).toMatch(/\.layer \{[^}]*align-items: flex-start;/s);
    expect(out.css).toMatch(/\.tile \{[^}]*width: 40px;[^}]*flex-shrink: 0;/s);
    expect(out.css).toMatch(/\.leftcard \{[^}]*flex: 1 1 0;[^}]*min-width: 0;/s);
    expect(out.css).toMatch(/\.rightcard \{[^}]*flex: 1 1 0;[^}]*min-width: 0;/s);
  });

  it('uses the fit_content fallback height on free-layout frames so positioned children do not collapse', () => {
    const file = docWith([
      {
        id: 'root',
        type: 'frame',
        layout: 'vertical',
        width: 800,
        children: [
          {
            id: 'sec',
            type: 'frame',
            name: 'section',
            layout: 'none',
            width: 'fill_container',
            height: 'fit_content(420)',
            children: [{ id: 'box', type: 'rectangle', x: 20, y: 30, width: 100, height: 80, fill: '#cccccc' }]
          }
        ]
      }
    ]);

    const out = rendered(file, 'root')!;

    expect(out.css).toMatch(/\.section \{[^}]*position: relative;[^}]*height: 420px;/s);
  });

  it('fits the viewBox to path bounds when viewBox is omitted', () => {
    const file = docWith([
      {
        id: 'root',
        type: 'frame',
        width: 100,
        height: 100,
        children: [
          {
            id: 'p1',
            type: 'path',
            name: 'glyph',
            width: 24,
            height: 24,
            geometry: 'M100,-200 L300,-200 L300,0 L100,0 Z',
            fill: '#aabbcc'
          }
        ]
      }
    ]);

    const out = rendered(file, 'root')!;

    expect(out.markup).toContain('<svg class="glyph" viewBox="0 0 200 200" fill="none">');
    expect(out.markup).toContain('d="M0,0L200,0L200,200L0,200Z"');
  });
});
