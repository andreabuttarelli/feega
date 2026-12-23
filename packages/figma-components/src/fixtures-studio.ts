import type { FigmaFile, FigmaNode } from './figma-file';
import { frame, row, solid, text } from './fixtures';

const BLUE = '#1d4ed8';
const ORANGE = '#ea580c';
const PAPER = '#faf7f2';
const SAND = '#ece6da';
const INK = '#1c1917';
const MUTED = '#78716c';
const WHITE = '#ffffff';

type Pick = Record<string, string>;

const combos = (axes: Record<string, string[]>): Pick[] =>
  Object.entries(axes).reduce<Pick[]>((all, [axis, options]) => all.flatMap((pick) => options.map((option) => ({ ...pick, [axis]: option }))), [{}]);

const nameOf = (pick: Pick) => Object.entries(pick).map(([axis, option]) => `${axis}=${option}`).join(', ');

type Made = { nodes: FigmaNode[]; components: NonNullable<FigmaFile['components']>; sets: NonNullable<FigmaFile['componentSets']> };

function variantSet(id: string, name: string, axes: Record<string, string[]>, make: (pick: Pick, id: string) => FigmaNode, extra: NonNullable<FigmaNode['componentPropertyDefinitions']> = {}): Made {
  const children = combos(axes).map((pick, at) => ({ ...make(pick, `${id}:${at + 1}`), id: `${id}:${at + 1}`, name: nameOf(pick), type: 'COMPONENT' as const }));
  const definitions = Object.fromEntries(Object.entries(axes).map(([axis, options]) => [axis, { type: 'VARIANT' as const, defaultValue: options[0]!, variantOptions: options }]));
  const set: FigmaNode = { id, name, type: 'COMPONENT_SET', componentPropertyDefinitions: { ...definitions, ...extra }, children };

  return { nodes: [set], components: Object.fromEntries(children.map((child) => [child.id, { name: child.name, componentSetId: id }])), sets: { [id]: { name } } };
}

function single(id: string, name: string, make: (id: string) => FigmaNode): Made {
  return { nodes: [{ ...make(id), id, name, type: 'COMPONENT' }], components: { [id]: { name } }, sets: {} };
}

const fixed = (side: number): Partial<FigmaNode> => ({ layoutSizingHorizontal: 'FIXED', layoutSizingVertical: 'FIXED', absoluteBoundingBox: { x: 0, y: 0, width: side, height: side } });

const label = (id: string, characters: string, ink: string, size = 14, weight = 600, extra: Partial<FigmaNode> = {}): FigmaNode =>
  text(id, characters, { fills: [solid(ink)], style: { fontFamily: 'Inter', fontWeight: weight, fontSize: size, lineHeightPx: Math.round(size * 1.4) }, ...extra });

export const BUTTON_LABEL = 'Label#10:9';

const pill = (id: string, fill: string, ink: string, words: string, extra: Partial<FigmaNode> = {}): FigmaNode => ({
  ...row(id, 'x', { fills: [solid(fill)], cornerRadius: 999, paddingTop: 4, paddingBottom: 4, paddingLeft: 12, paddingRight: 12, ...extra }),
  children: [label(`${id}:t`, words, ink, 12)]
});

const BUTTONS: Record<string, [string, string]> = { Primary: [BLUE, WHITE], Accent: [ORANGE, WHITE], Quiet: [SAND, INK] };
const TONES: Record<string, [string, string]> = { Blue: ['#dbeafe', BLUE], Orange: ['#ffedd5', '#c2410c'], Neutral: [SAND, MUTED] };

const button = () =>
  variantSet('10:0', 'Button', { Kind: Object.keys(BUTTONS), Size: ['Medium', 'Large'] }, ({ Kind, Size }, id) => {
    const [fill, ink] = BUTTONS[Kind!]!;
    const pad = Size === 'Large' ? 14 : 10;

    return { ...row(id, 'x', { fills: [solid(fill)], cornerRadius: 10, paddingTop: pad, paddingBottom: pad, paddingLeft: pad + 6, paddingRight: pad + 6 }), children: [label(`${id}:t`, 'Get started', ink, Size === 'Large' ? 16 : 14, 600, { componentPropertyReferences: { characters: BUTTON_LABEL } })] };
  }, { [BUTTON_LABEL]: { type: 'TEXT', defaultValue: 'Get started' } });

const iconButton = () =>
  variantSet('20:0', 'Icon button', { Tone: ['Blue', 'Orange'] }, ({ Tone }, id) => ({ ...row(id, 'x', { fills: [solid(Tone === 'Blue' ? BLUE : ORANGE)], cornerRadius: 12, paddingLeft: 0, paddingRight: 0, ...fixed(40) }), children: [label(`${id}:t`, '+', WHITE, 20)] }));

const input = () =>
  variantSet('11:0', 'Input', { State: ['Default', 'Focus', 'Error'] }, ({ State }, id) => ({
    ...row(id, 'x', { fills: [solid(WHITE)], strokes: [solid(State === 'Error' ? '#dc2626' : State === 'Focus' ? BLUE : '#d6d3d1')], strokeWeight: State === 'Default' ? 1 : 2, cornerRadius: 10, paddingTop: 12, paddingBottom: 12, paddingLeft: 14, paddingRight: 14, primaryAxisAlignItems: 'MIN' }),
    children: [label(`${id}:t`, 'you@studio.com', MUTED, 14, 400)]
  }));

const select = () =>
  variantSet('21:0', 'Select', { State: ['Closed', 'Open'] }, ({ State }, id) => ({
    ...row(id, 'x', { fills: [solid(WHITE)], strokes: [solid(State === 'Open' ? BLUE : '#d6d3d1')], strokeWeight: State === 'Open' ? 2 : 1, cornerRadius: 10, paddingTop: 12, paddingBottom: 12, paddingLeft: 14, paddingRight: 14, primaryAxisAlignItems: 'MIN' }),
    children: [label(`${id}:t`, 'Choose a plan', MUTED, 14, 400)]
  }));

const checkbox = () =>
  variantSet('15:0', 'Checkbox', { Checked: ['Off', 'On'] }, ({ Checked }, id) => ({
    ...row(id, 'x', { fills: [solid(Checked === 'On' ? BLUE : WHITE)], strokes: [solid(Checked === 'On' ? BLUE : '#a8a29e')], strokeWeight: 2, cornerRadius: 6, paddingLeft: 0, paddingRight: 0, paddingTop: 0, paddingBottom: 0, ...fixed(22) }),
    children: [{ id: `${id}:t`, name: 'Tick', type: 'VECTOR', visible: Checked === 'On', fillGeometry: [{ path: 'M3 8L7 12L13 4L11.6 2.6L7 9.2L4.4 6.6Z', windingRule: 'NONZERO' }], fills: [solid(WHITE)], absoluteBoundingBox: { x: 0, y: 0, width: 16, height: 16 } }]
  }));

const badge = () => variantSet('12:0', 'Badge', { Tone: Object.keys(TONES) }, ({ Tone }, id) => pill(id, TONES[Tone!]![0], TONES[Tone!]![1], 'New'));

const tag = () => variantSet('13:0', 'Tag', { Tone: Object.keys(TONES) }, ({ Tone }, id) => pill(id, WHITE, TONES[Tone!]![1], 'Design', { strokes: [solid(TONES[Tone!]![0])], strokeWeight: 2 }));

const avatar = () =>
  variantSet('14:0', 'Avatar', { Size: ['Small', 'Large'], Tone: ['Blue', 'Orange'] }, ({ Size, Tone }, id) => {
    const side = Size === 'Large' ? 56 : 32;

    return {
      ...row(id, 'x', { fills: [solid(Tone === 'Blue' ? BLUE : ORANGE)], cornerRadius: side / 2, paddingLeft: 0, paddingRight: 0, paddingTop: 0, paddingBottom: 0, layoutSizingHorizontal: 'FIXED', layoutSizingVertical: 'FIXED', absoluteBoundingBox: { x: 0, y: 0, width: side, height: side } }),
      children: [label(`${id}:t`, 'AB', WHITE, side / 3)]
    };
  });

const alert = () =>
  variantSet('16:0', 'Alert', { Tone: ['Info', 'Warning'] }, ({ Tone }, id) => ({
    ...row(id, 'x', { fills: [solid(Tone === 'Info' ? '#eff6ff' : '#fff7ed')], strokes: [solid(Tone === 'Info' ? '#bfdbfe' : '#fed7aa')], strokeWeight: 1, paddingTop: 14, paddingBottom: 14, paddingLeft: 18, paddingRight: 18 }),
    children: [label(`${id}:t`, Tone === 'Info' ? 'Your changes are saved' : 'Check the details', INK, 14, 500)]
  }));

const card = () =>
  single('17:1', 'Card', (id) => ({
    ...frame(id, 'x', { layoutMode: 'VERTICAL', itemSpacing: 8, paddingLeft: 24, paddingRight: 24, paddingTop: 24, paddingBottom: 24, cornerRadius: 16, fills: [solid(WHITE)], strokes: [solid(SAND)], strokeWeight: 1 }),
    children: [label(`${id}:a`, 'A calmer inbox', INK, 20, 700), label(`${id}:b`, 'Everything that needs you.', MUTED, 14, 400)]
  }));

const priceCard = () =>
  single('18:1', 'Price card', (id) => ({
    ...frame(id, 'x', { layoutMode: 'VERTICAL', itemSpacing: 10, paddingLeft: 28, paddingRight: 28, paddingTop: 28, paddingBottom: 28, cornerRadius: 20, fills: [solid(BLUE)] }),
    children: [label(`${id}:a`, 'Studio', '#dbeafe', 14), label(`${id}:b`, '$24', WHITE, 40, 700), label(`${id}:c`, 'per seat, every month', '#bfdbfe', 14, 400), pill(`${id}:d`, ORANGE, WHITE, 'Start free')]
  }));

const navBar = () =>
  single('19:1', 'Nav bar', (id) => ({
    ...row(id, 'x', { fills: [solid(PAPER)], strokes: [solid(SAND)], strokeWeight: 1, cornerRadius: 14, itemSpacing: 28, paddingLeft: 24, paddingRight: 24, paddingTop: 16, paddingBottom: 16 }),
    children: [label(`${id}:a`, 'northwind', BLUE, 16, 700), label(`${id}:b`, 'Product', INK, 14, 500), label(`${id}:c`, 'Pricing', INK, 14, 500), pill(`${id}:d`, ORANGE, WHITE, 'Sign up')]
  }));

export function studioFile(): FigmaFile {
  const parts = [button(), iconButton(), input(), select(), checkbox(), badge(), tag(), avatar(), alert(), card(), priceCard(), navBar()];

  return {
    document: { id: '0:0', name: 'Document', type: 'DOCUMENT', children: [{ id: '0:1', name: 'Studio', type: 'CANVAS', children: parts.flatMap((part) => part.nodes) }] },
    components: Object.assign({}, ...parts.map((part) => part.components)),
    componentSets: Object.assign({}, ...parts.map((part) => part.sets))
  };
}

export const studioTokens = [
  { name: '--blue-600', kind: 'color', value: BLUE },
  { name: '--blue-100', kind: 'color', value: '#dbeafe' },
  { name: '--orange-600', kind: 'color', value: ORANGE },
  { name: '--orange-100', kind: 'color', value: '#ffedd5' },
  { name: '--paper', kind: 'color', value: PAPER },
  { name: '--sand', kind: 'color', value: SAND },
  { name: '--ink', kind: 'color', value: INK },
  { name: '--muted', kind: 'color', value: MUTED },
  { name: '--danger', kind: 'color', value: '#dc2626' },
  { name: '--font-body', kind: 'font', value: 'Inter' },
  { name: '--text-sm', kind: 'size', value: '14px' },
  { name: '--text-lg', kind: 'size', value: '20px' },
  { name: '--radius-sm', kind: 'radius', value: '6px' },
  { name: '--radius-md', kind: 'radius', value: '10px' },
  { name: '--radius-lg', kind: 'radius', value: '16px' }
];
