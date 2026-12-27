import { FrameFlavor } from './frame-flavor';
import { ItemKind } from './model';
import { STILLS } from '../../source-map/src/post-stills.js';
import { inkFor, rgbOf } from './post-palette';
import { Mood, POSTS_GAP, POSTS_WIDTH, heightOf, isWide, linesFor, padOf, placedPosts, roomOf, unitOf, type Placed, type Post } from './starter-posts';

export type StarterColour = { name: string; value: string };

export type StarterComponent = { file: string; export: string; name: string; props: Record<string, unknown> };

export type StarterPick = { name: string; logo?: string; mood: Mood; accent: string; posts: Post[]; colours: StarterColour[]; font: string; components: StarterComponent[] };

export type StarterItem = { kind: ItemKind; name: string; content: string; x: number; y: number; w: number; h: number };

type Style = Record<string, string | number>;

type Node = { tag: string; style: Style; attrs?: Record<string, string>; xmlns?: true; text?: string; children?: Node[]; component?: StarterComponent };

export const MOST_COLOURS = 6;
export const MOST_COMPONENTS = 1;

const DETAIL_HEIGHT = 420;
const PAD = 32;
const COMPONENT_ZOOM = 1.5;

const cellWidth = (cells: number): number => Math.floor((POSTS_WIDTH - POSTS_GAP * (cells - 1)) / cells);

const inside = (side: number): number => Math.floor((side - PAD * 2) / COMPONENT_ZOOM);

export const COMPONENT_SPACE = { w: inside(cellWidth(2 + MOST_COMPONENTS)), h: inside(DETAIL_HEIGHT) };
const DARK = '#111111';
const LIGHT = '#ffffff';
const FALLBACK_FONT = 'inherit';
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789';
const SAFE_COLOUR = /^(#[0-9a-f]{3,8}|(rgb|rgba|hsl|hsla|oklch|oklab|lab|lch|color)\([\w\s.,%/+-]+\)|[a-z]+)$/i;
const SAFE_FONT = /^[\w\s,'"-]+$/;
const oneLine: Style = { overflow: 'hidden', 'text-overflow': 'ellipsis', 'white-space': 'nowrap' };

const colourOf = (value: string, fallback: string): string => (SAFE_COLOUR.test(value.trim()) ? value.trim() : fallback);

const fontOf = (value: string): string => (SAFE_FONT.test(value.trim()) ? value.trim().replace(/"/g, "'") : FALLBACK_FONT);

const readable = (background: string): string => (rgbOf(background) ? inkFor(background) : DARK);

const sheet = (w: number, h: number, style: Style, children: Node[]): Node => ({ tag: 'div', style: { width: `${w}px`, height: `${h}px`, 'box-sizing': 'border-box', overflow: 'hidden', padding: `${PAD}px`, ...style }, children });

const stripe = ({ name, value }: StarterColour, at: number): Node => ({
  tag: 'div',
  style: { flex: at === 0 ? '2.2 1 0' : '1 1 0', 'min-width': 0, 'box-sizing': 'border-box', display: 'flex', 'flex-direction': 'column', 'justify-content': 'flex-end', padding: '18px 14px', background: colourOf(value, LIGHT), color: readable(value) },
  children: [
    { tag: 'div', style: { ...oneLine, 'font-size': at === 0 ? '26px' : '15px', 'line-height': 1.25, 'font-weight': 600, 'letter-spacing': '-0.02em' }, text: name },
    { tag: 'div', style: { ...oneLine, 'font-size': '13px', 'line-height': '18px', opacity: 0.75 }, text: value }
  ]
});

const paintFirst = (colours: StarterColour[], accent: string): StarterColour[] => {
  const known = [...new Map(colours.map((one) => [one.value.trim().toLowerCase(), one])).values()];
  const main = known.find(({ value }) => value.trim().toLowerCase() === accent.trim().toLowerCase());

  return (main ? [main, ...known.filter((one) => one !== main)] : known).slice(0, MOST_COLOURS);
};

const coloursSheet = (colours: StarterColour[], width: number): Node => sheet(width, DETAIL_HEIGHT, { display: 'flex', padding: 0, background: LIGHT, 'font-family': 'system-ui, sans-serif' }, colours.map(stripe));

const typeSheet = (font: string, width: number, paper: string): Node =>
  sheet(width, DETAIL_HEIGHT, { display: 'flex', 'flex-direction': 'column', 'justify-content': 'space-between', background: paper, color: readable(paper), 'font-family': fontOf(font) }, [
    { tag: 'div', style: { height: '190px', 'font-size': '230px', 'line-height': '190px', 'font-weight': 600, 'letter-spacing': '-0.05em' }, text: 'Aa' },
    { tag: 'div', style: { ...oneLine, 'font-size': '38px', 'line-height': 1.2, 'font-weight': 600, 'letter-spacing': '-0.03em' }, text: font.split(',')[0].replace(/['"]/g, '').trim() },
    { tag: 'div', style: { 'font-size': '17px', 'line-height': 1.45, opacity: 0.7 }, text: LETTERS }
  ]);

const TILE_PAPER: Record<Mood, string> = { [Mood.Dark]: '#141415', [Mood.Light]: LIGHT };

const FILLS: Style = { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' };

const maskOf = (logo: string): string => `url('data:image/svg+xml,${encodeURIComponent(logo).replace(/'/g, '%27').replace(/[()]/g, (one) => (one === '(' ? '%28' : '%29'))}') left center / contain no-repeat`;

const NAME_TALL = 0.046;
const NAME_WIDE = 0.062;

function signature(name: string, logo: string | undefined, { box, ink }: Placed): Node {
  const size = Math.round(unitOf(box) * (isWide(box) ? NAME_WIDE : NAME_TALL));
  const pad = padOf(box);
  const mark = logo ? [{ tag: 'span', style: { width: `${size}px`, height: `${size}px`, 'flex-shrink': 0, background: ink, mask: maskOf(logo) } }] : [];

  return { tag: 'div', style: { position: 'absolute', left: `${pad}px`, top: `${pad}px`, 'max-width': `${box.w - pad * 2}px`, display: 'flex', 'align-items': 'center', gap: `${Math.round(size * 0.3)}px` }, children: [...mark, { tag: 'span', style: { ...oneLine, 'font-size': `${size}px`, 'line-height': 1.2, 'font-weight': 600, 'letter-spacing': '-0.03em' }, text: name }] };
}

function postSheet(post: Placed, { name, logo, font }: StarterPick): Node {
  const { box, colours, ink, look, title, size } = post;
  const pad = padOf(box);

  return {
    tag: 'div',
    style: { width: `${box.w}px`, height: `${box.h}px`, position: 'relative', overflow: 'hidden', background: colours[0], color: ink, 'font-family': fontOf(font) },
    children: [
      { tag: 'canvas', attrs: { 'data-feega-shader': look, 'data-colour-1': colours[0], 'data-colour-2': colours[1], 'data-colour-3': colours[2], 'data-colour-4': colours[3], 'data-speed': '1', 'data-scale': '1' }, style: FILLS },
      signature(name, logo, post),
      { tag: 'h1', style: { position: 'absolute', left: `${pad}px`, bottom: `${pad}px`, margin: 0, 'max-width': `${roomOf(box)}px`, display: '-webkit-box', '-webkit-line-clamp': linesFor(box, size), '-webkit-box-orient': 'vertical', overflow: 'hidden', 'padding-bottom': '0.12em', 'font-size': `${size}px`, 'line-height': 0.98, 'font-weight': 600, 'letter-spacing': '-0.045em', 'overflow-wrap': 'anywhere', 'text-wrap': 'balance' }, text: title }
    ]
  };
}

const tileSheet = (component: StarterComponent, background: string, font: string, width: number): Node =>
  sheet(width, DETAIL_HEIGHT, { display: 'flex', 'align-items': 'center', 'justify-content': 'center', background, color: readable(background), 'font-family': fontOf(font) }, [
    { tag: 'div', style: { zoom: COMPONENT_ZOOM }, children: [{ tag: 'span', style: { ...oneLine, 'font-size': '16px' }, text: component.name, component }] }
  ]);

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '{': '&#123;', '}': '&#125;' };

const asText = (text: string): string => text.replace(/\s+/g, ' ').replace(/[&<>{}]/g, (one) => ENTITIES[one]);

const cssOf = (style: Style): string => Object.entries(style).map(([name, value]) => `${name}: ${value};`).join(' ').replace(/"/g, "'");

const camel = (name: string): string => name.replace(/^-(\w)/, (_, one: string) => one.toUpperCase()).replace(/-(\w)/g, (_, one: string) => one.toUpperCase());

const PIXELS = /^(\d+)px$/;

const UNITLESS = new Set(['line-height']);

const attrsOf = (attrs: Record<string, string> = {}): string => Object.entries(attrs).map(([name, value]) => `${name}="${value}" `).join('');

const valueOf = (name: string, value: string | number): string | number => (typeof value === 'string' && !UNITLESS.has(name) && PIXELS.test(value) ? Number(value.slice(0, -2)) : value);

const objectOf = (style: Style): string => `{ ${Object.entries(style).map(([name, value]) => `${camel(name)}: ${JSON.stringify(valueOf(name, value))}`).join(', ')} }`;

const styleOf: Record<FrameFlavor, (style: Style) => string> = { [FrameFlavor.React]: (style) => `style={${objectOf(style)}}`, [FrameFlavor.Svelte]: (style) => `style="${cssOf(style)}"`, [FrameFlavor.Vue]: (style) => `style="${cssOf(style)}"`, [FrameFlavor.Html]: (style) => `style="${cssOf(style)}"` };

const LOCAL = 'AppComponent';

const COMPONENT_TAG: Record<FrameFlavor, (one: StarterComponent, plain: string, indent: string) => string> = {
  [FrameFlavor.React]: ({ props }, plain, indent) => `${indent}<Safe fallback={\n${plain}\n${indent}}>\n${indent}  <${LOCAL} {...${JSON.stringify(props)}} />\n${indent}</Safe>`,
  [FrameFlavor.Svelte]: ({ props }, _plain, indent) => `${indent}<${LOCAL} {...${JSON.stringify(props).replace(/</g, '\\u003c')}} />`,
  [FrameFlavor.Vue]: (_one, _plain, indent) => `${indent}<${LOCAL} v-bind="props" />`,
  [FrameFlavor.Html]: (_one, plain) => plain
};

function markup(node: Node, flavor: FrameFlavor, depth: number): string {
  const indent = '  '.repeat(depth);
  const open = `${indent}<${node.tag}${node.xmlns ? ' xmlns="http://www.w3.org/1999/xhtml"' : ''} ${attrsOf(node.attrs)}${styleOf[flavor](node.style)}>`;
  const inside = node.children ? `\n${node.children.map((child) => markup(child, flavor, depth + 1)).join('\n')}\n${indent}` : node.text === undefined ? '' : asText(node.text);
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
  [FrameFlavor.Vue]: (tree, used) => `${used ? `<script setup>\n${importOf(used)}\n\nconst props = ${JSON.stringify(used.props)};\n</script>\n\n` : ''}<template>\n${markup(tree, FrameFlavor.Vue, 1)}\n</template>\n`,
  [FrameFlavor.Html]: (tree) => `${markup(tree, FrameFlavor.Html, 0)}\n`
};

const sourceOf = (tree: Node, flavor: FrameFlavor): string => FILE[flavor](tree, componentIn(tree));

type Drawn = { name: string; tree: Node; post?: Placed; box: { x: number; y: number; w: number; h: number } };

function detailsOf({ accent, colours, font, components, mood }: StarterPick, y: number): Drawn[] {
  const tiles = components.slice(0, MOST_COMPONENTS);
  const w = cellWidth(2 + tiles.length);
  const paper = TILE_PAPER[mood];
  const sheets: { name: string; tree: Node }[] = [{ name: 'Colours', tree: coloursSheet(paintFirst(colours, accent), w) }, { name: 'Font', tree: typeSheet(font, w, paper) }, ...tiles.map((one) => ({ name: one.name, tree: tileSheet(one, paper, font, w) }))];

  return sheets.map((one, at) => ({ ...one, box: { x: at * (w + POSTS_GAP), y, w, h: DETAIL_HEIGHT } }));
}

function drawnOf(pick: StarterPick): Drawn[] {
  const posts = placedPosts(pick.posts, pick.mood, pick.accent, pick.colours.map(({ value }) => value));

  return [...posts.map((post) => ({ name: post.title, tree: postSheet(post, pick), box: post.box, post })), ...detailsOf(pick, heightOf(posts) + POSTS_GAP)];
}

export const starterItems = (pick: StarterPick, flavor: FrameFlavor): StarterItem[] => drawnOf(pick).map(({ name, tree, box }) => ({ kind: ItemKind.Frame, name, content: sourceOf(tree, flavor), ...box }));

const PICTURE = 'picture';
const CALM = 'calm';

const channelOf = (hex: string, at: number): number => rgbOf(hex)![at];

function recolour([ground, ...others]: string[]): string {
  const rows = [0, 1, 2].map((at) => [...others.map((one) => (channelOf(one, at) - channelOf(ground, at)).toFixed(4)), '0', channelOf(ground, at).toFixed(4)].join(' '));

  return [...rows, '0 0 0 0 1'].join(' ');
}

function backOf({ look, box, colours }: Placed): string {
  const still = STILLS[isWide(box) ? `${look}-wide` : look];
  const defs = `<defs><filter id="${PICTURE}" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feColorMatrix values="${recolour(colours)}"/></filter><linearGradient id="${CALM}" x1="0" y1="1" x2="0" y2="0"><stop offset="0.12" stop-color="${colours[0]}" stop-opacity="0.72"/><stop offset="0.46" stop-color="${colours[0]}" stop-opacity="0"/></linearGradient></defs>`;

  return `${defs}<image href="${still}" width="${box.w}" height="${box.h}" preserveAspectRatio="xMidYMid slice" filter="url(#${PICTURE})"/><rect width="${box.w}" height="${box.h}" fill="url(#${CALM})"/>`;
}

const svgOf = (html: string, back: string, { w, h }: Drawn['box']): string => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${back}<foreignObject width="${w}" height="${h}">${html}</foreignObject></svg>`;

const encoded = (svg: string): string => `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;

const wordsOnly = (tree: Node): Node => ({ ...tree, xmlns: true, style: { ...tree.style, background: 'transparent' }, children: tree.children?.filter(({ tag }) => tag !== 'canvas') });

export function starterPictures(pick: StarterPick): StarterItem[] {
  const plain = { ...pick, components: [], posts: pick.posts.map(({ title }) => ({ title })) };

  return drawnOf(plain).map(({ name, tree, box, post }) => ({ kind: ItemKind.Image, name, content: encoded(svgOf(markup(post ? wordsOnly(tree) : { ...tree, xmlns: true }, FrameFlavor.Vue, 0), post ? backOf(post) : '', box)), ...box }));
}
