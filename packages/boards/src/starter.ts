import { FrameFlavor } from './frame-flavor';
import { ItemKind } from './model';

export type StarterColour = { name: string; value: string };

export type StarterComponent = { file: string; export: string; name: string; props: Record<string, unknown> };

export type StarterCard = { headline: string; line: string; action: string; background: string; text: string; accent: string; button?: StarterComponent };

export type StarterPick = { colours: StarterColour[]; font: string; components: StarterComponent[]; card: StarterCard };

export type StarterItem = { kind: ItemKind; name: string; content: string; x: number; y: number; w: number; h: number };

type Style = Record<string, string | number>;

type Node = { tag: string; style: Style; xmlns?: true; text?: string; children?: Node[]; component?: StarterComponent };

export const MOST_COLOURS = 8;
export const MOST_COMPONENTS = 3;

const WIDTH = 1280;
const GAP = 64;
const HALF = (WIDTH - GAP) / 2;
const THIRD = Math.floor((WIDTH - GAP * 2) / MOST_COMPONENTS);
const PAD = 40;
const COLUMNS = 4;
const SWATCH_GAP = 16;
const SWATCH_WIDTH = Math.floor((HALF - PAD * 2 - SWATCH_GAP * (COLUMNS - 1)) / COLUMNS);
const SWATCH_HEIGHT = 96;
const SWATCH_TEXT = 48;
const TOP_HEIGHT = PAD * 2 + 2 * (SWATCH_HEIGHT + SWATCH_TEXT) + SWATCH_GAP;
const CARD_HEIGHT = 480;
export const COMPONENT_SPACE = { w: THIRD, h: 280 };
const READABLE = 4.5;
const READABLE_LARGE = 3;
const DARK = '#111111';
const LIGHT = '#ffffff';
const MUTED = '#6b6b6b';
const LINE = '#e5e5e5';
const FALLBACK_FONT = 'inherit';
const TYPE_SIZES = [{ size: 64, label: 'Title' }, { size: 32, label: 'Heading' }, { size: 18, label: 'Text' }];
const SAFE_COLOUR = /^(#[0-9a-f]{3,8}|(rgb|rgba|hsl|hsla|oklch|oklab|lab|lch|color)\([\w\s.,%/+-]+\)|[a-z]+)$/i;
const SAFE_FONT = /^[\w\s,'"-]+$/;
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

const oneLine: Style = { overflow: 'hidden', 'text-overflow': 'ellipsis', 'white-space': 'nowrap' };

const colourOf = (value: string, fallback: string): string => (SAFE_COLOUR.test(value.trim()) ? value.trim() : fallback);

const fontOf = (value: string): string => (SAFE_FONT.test(value.trim()) ? value.trim().replace(/"/g, "'") : FALLBACK_FONT);

function luminance(hex: string): number {
  const digits = hex.slice(1);
  const full = digits.length === 3 ? [...digits].map((one) => one + one).join('') : digits;
  const [r, g, b] = [0, 2, 4].map((at) => {
    const part = parseInt(full.slice(at, at + 2), 16) / 255;

    return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(one: string, other: string): number {
  const [low, high] = [luminance(one), luminance(other)].sort((a, b) => a - b);

  return (high + 0.05) / (low + 0.05);
}

function inkOn(background: string, wanted: string, least = READABLE): string {
  if (!HEX.test(background)) {
    return wanted;
  }
  if (HEX.test(wanted) && contrast(background, wanted) >= least) {
    return wanted;
  }

  return contrast(background, DARK) >= contrast(background, LIGHT) ? DARK : LIGHT;
}

const sheet = (w: number, h: number, style: Style, children: Node[]): Node => ({ tag: 'div', style: { width: `${w}px`, height: `${h}px`, 'box-sizing': 'border-box', overflow: 'hidden', padding: `${PAD}px`, ...style }, children });

const swatch = ({ name, value }: StarterColour): Node => ({
  tag: 'div',
  style: { 'min-width': 0 },
  children: [
    { tag: 'div', style: { height: `${SWATCH_HEIGHT}px`, 'box-sizing': 'border-box', background: colourOf(value, 'transparent'), border: `1px solid ${LINE}`, 'border-radius': '10px' } },
    { tag: 'div', style: { ...oneLine, height: '20px', 'margin-top': '8px', 'font-size': '14px', 'line-height': '20px', 'font-weight': 600 }, text: name },
    { tag: 'div', style: { ...oneLine, height: '20px', 'font-size': '13px', 'line-height': '20px', color: MUTED }, text: value }
  ]
});

const coloursSheet = (colours: StarterColour[]): Node => sheet(HALF, TOP_HEIGHT, { display: 'grid', 'grid-template-columns': `repeat(${COLUMNS}, ${SWATCH_WIDTH}px)`, gap: `${SWATCH_GAP}px`, 'align-content': 'center', background: LIGHT, color: DARK, 'font-family': 'system-ui, sans-serif' }, colours.map(swatch));

const typeSheet = (font: string): Node =>
  sheet(HALF, TOP_HEIGHT, { display: 'flex', 'flex-direction': 'column', 'justify-content': 'space-between', background: LIGHT, color: DARK, 'font-family': fontOf(font) }, [
    ...TYPE_SIZES.map(({ size, label }): Node => ({
      tag: 'div',
      style: { 'min-width': 0 },
      children: [
        { tag: 'div', style: { ...oneLine, 'font-size': `${size}px`, 'line-height': 1.2 }, text: font.split(',')[0].replace(/['"]/g, '').trim() },
        { tag: 'div', style: { 'font-family': 'system-ui, sans-serif', 'font-size': '13px', 'line-height': '20px', color: MUTED }, text: `${label} ${size}` }
      ]
    }))
  ]);

function cardSheet({ headline, line, action, background, text, accent, button }: StarterCard, font: string): Node {
  const paper = colourOf(background, LIGHT);
  const ink = inkOn(paper, colourOf(text, DARK));
  const brand = colourOf(accent, ink);
  const lines = (count: number): Style => ({ display: '-webkit-box', '-webkit-line-clamp': count, '-webkit-box-orient': 'vertical', overflow: 'hidden', 'flex-shrink': 0 });

  return sheet(WIDTH, CARD_HEIGHT, { display: 'flex', 'flex-direction': 'column', 'justify-content': 'center', 'align-items': 'flex-start', gap: '24px', padding: '64px 80px', background: paper, color: ink, 'font-family': fontOf(font) }, [
    { tag: 'h1', style: { ...lines(2), margin: 0, 'max-width': '960px', 'font-size': '72px', 'line-height': 1.1, 'letter-spacing': '-0.02em', color: ink }, text: headline },
    { tag: 'p', style: { ...lines(2), margin: 0, 'max-width': '800px', 'font-size': '28px', 'line-height': 1.4, color: ink }, text: line },
    { tag: 'span', style: { ...oneLine, 'flex-shrink': 0, 'max-width': '480px', padding: '16px 28px', 'border-radius': '8px', background: brand, color: inkOn(brand, LIGHT, READABLE_LARGE), 'font-size': '20px', 'font-weight': 600 }, text: action, ...(button && { component: button }) }
  ]);
}

const tileSheet = (component: StarterComponent, background: string, font: string, width: number): Node =>
  sheet(width, COMPONENT_SPACE.h, { display: 'flex', 'align-items': 'center', 'justify-content': 'center', padding: '24px', background: colourOf(background, LIGHT), color: inkOn(colourOf(background, LIGHT), DARK), 'font-family': fontOf(font) }, [{ tag: 'span', style: { ...oneLine, 'font-size': '16px' }, text: component.name, component }]);

const asText: Record<FrameFlavor, (text: string) => string> = {
  [FrameFlavor.React]: (text) => `{${JSON.stringify(text)}}`,
  [FrameFlavor.Svelte]: (text) => `{${JSON.stringify(text).replace(/</g, '\\u003c')}}`,
  [FrameFlavor.Vue]: (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\{\{/g, '{ {')
};

const cssOf = (style: Style): string => Object.entries(style).map(([name, value]) => `${name}: ${value};`).join(' ').replace(/"/g, "'");

const camel = (name: string): string => name.replace(/^-(\w)/, (_, one: string) => one.toUpperCase()).replace(/-(\w)/g, (_, one: string) => one.toUpperCase());

const PIXELS = /^(\d+)px$/;

const UNITLESS = new Set(['line-height']);

const valueOf = (name: string, value: string | number): string | number => (typeof value === 'string' && !UNITLESS.has(name) && PIXELS.test(value) ? Number(value.slice(0, -2)) : value);

const objectOf = (style: Style): string => `{ ${Object.entries(style).map(([name, value]) => `${camel(name)}: ${JSON.stringify(valueOf(name, value))}`).join(', ')} }`;

const styleOf: Record<FrameFlavor, (style: Style) => string> = { [FrameFlavor.React]: (style) => `style={${objectOf(style)}}`, [FrameFlavor.Svelte]: (style) => `style="${cssOf(style)}"`, [FrameFlavor.Vue]: (style) => `style="${cssOf(style)}"` };

const LOCAL = 'AppComponent';

const COMPONENT_TAG: Record<FrameFlavor, (one: StarterComponent, plain: string, indent: string) => string> = {
  [FrameFlavor.React]: ({ props }, plain, indent) => `${indent}<Safe fallback={\n${plain}\n${indent}}>\n${indent}  <${LOCAL} {...${JSON.stringify(props)}} />\n${indent}</Safe>`,
  [FrameFlavor.Svelte]: ({ props }, _plain, indent) => `${indent}<${LOCAL} {...${JSON.stringify(props).replace(/</g, '\\u003c')}} />`,
  [FrameFlavor.Vue]: (_one, _plain, indent) => `${indent}<${LOCAL} v-bind="props" />`
};

function markup(node: Node, flavor: FrameFlavor, depth: number): string {
  const indent = '  '.repeat(depth);
  const open = `${indent}<${node.tag}${node.xmlns ? ' xmlns="http://www.w3.org/1999/xhtml"' : ''} ${styleOf[flavor](node.style)}>`;
  const inside = node.children ? `\n${node.children.map((child) => markup(child, flavor, depth + 1)).join('\n')}\n${indent}` : node.text === undefined ? '' : asText[flavor](node.text);
  const plain = `${open}${inside}</${node.tag}>`;

  return node.component ? COMPONENT_TAG[flavor](node.component, plain, indent) : plain;
}

const componentIn = (node: Node): StarterComponent | undefined => node.component ?? node.children?.map(componentIn).find(Boolean);

const TO_ROOT = '../../../';

const importOf = ({ file, export: exported }: StarterComponent): string => `import ${exported && exported !== 'default' ? `{ ${exported} as ${LOCAL} }` : LOCAL} from ${JSON.stringify(`${TO_ROOT}${file.replace(/\.[jt]sx?$/, '')}`)};`;

const SAFE = `class Safe extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

`;

const FILE: Record<FrameFlavor, (tree: Node, used: StarterComponent | undefined) => string> = {
  [FrameFlavor.React]: (tree, used) => `${used ? `import { Component } from 'react';\n${importOf(used)}\n\n${SAFE}` : ''}export default function Sheet() {\n  return (\n${markup(tree, FrameFlavor.React, 2)}\n  );\n}\n`,
  [FrameFlavor.Svelte]: (tree, used) => `${used ? `<script>\n  ${importOf(used)}\n</script>\n\n` : ''}${markup(tree, FrameFlavor.Svelte, 0)}\n`,
  [FrameFlavor.Vue]: (tree, used) => `${used ? `<script setup>\n${importOf(used)}\n\nconst props = ${JSON.stringify(used.props)};\n</script>\n\n` : ''}<template>\n${markup(tree, FrameFlavor.Vue, 1)}\n</template>\n`
};

const sourceOf = (tree: Node, flavor: FrameFlavor): string => FILE[flavor](tree, componentIn(tree));

export function starterItems({ colours, font, components, card }: StarterPick, flavor: FrameFlavor): StarterItem[] {
  const shown = colours.slice(0, MOST_COLOURS);
  const cardAt = TOP_HEIGHT + GAP;
  const componentsAt = cardAt + CARD_HEIGHT + GAP;
  const tiles = components.slice(0, MOST_COMPONENTS);
  const width = Math.floor((WIDTH - GAP * (tiles.length - 1)) / Math.max(tiles.length, 1));

  return [
    { kind: ItemKind.Frame, name: 'Colours', content: sourceOf(coloursSheet(shown), flavor), x: 0, y: 0, w: HALF, h: TOP_HEIGHT },
    { kind: ItemKind.Frame, name: 'Font', content: sourceOf(typeSheet(font), flavor), x: HALF + GAP, y: 0, w: HALF, h: TOP_HEIGHT },
    { kind: ItemKind.Frame, name: 'Announcement', content: sourceOf(cardSheet(card, font), flavor), x: 0, y: cardAt, w: WIDTH, h: CARD_HEIGHT },
    ...tiles.map((one, at) => ({
      kind: ItemKind.Frame,
      name: one.name,
      content: sourceOf(tileSheet(one, card.background, font, width), flavor),
      x: at * (width + GAP),
      y: componentsAt,
      w: width,
      h: COMPONENT_SPACE.h
    }))
  ];
}

const svgOf = (html: string, w: number, h: number): string => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><foreignObject width="${w}" height="${h}">${html}</foreignObject></svg>`;

const plainCard = (card: StarterCard): StarterCard => ({ ...card, button: undefined });

export function starterPictures(pick: StarterPick): StarterItem[] {
  const trees: [string, Node, number, number, number, number][] = [
    ['Colours', coloursSheet(pick.colours.slice(0, MOST_COLOURS)), 0, 0, HALF, TOP_HEIGHT],
    ['Font', typeSheet(pick.font), HALF + GAP, 0, HALF, TOP_HEIGHT],
    ['Announcement', cardSheet(plainCard(pick.card), pick.font), 0, TOP_HEIGHT + GAP, WIDTH, CARD_HEIGHT]
  ];

  return trees.map(([name, tree, x, y, w, h]) => {
    const html = markup({ ...tree, xmlns: true }, FrameFlavor.Vue, 0);

    return { kind: ItemKind.Image, name, content: `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svgOf(html, w, h))))}`, x, y, w, h };
  });
}
