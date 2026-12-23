import type { FigmaFile, FigmaNode, FigmaPaint } from './figma-file';

export const solid = (hex: string, opacity?: number): FigmaPaint => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);

  return { type: 'SOLID', color: { r, g, b, a: 1 }, opacity };
};

export const frame = (id: string, name: string, extra: Partial<FigmaNode> = {}): FigmaNode => ({ id, name, type: 'FRAME', ...extra });

export const row = (id: string, name: string, extra: Partial<FigmaNode> = {}): FigmaNode =>
  frame(id, name, { layoutMode: 'HORIZONTAL', primaryAxisAlignItems: 'CENTER', counterAxisAlignItems: 'CENTER', itemSpacing: 8, paddingLeft: 16, paddingRight: 16, paddingTop: 10, paddingBottom: 10, cornerRadius: 8, ...extra });

export const text = (id: string, characters: string, extra: Partial<FigmaNode> = {}): FigmaNode => ({
  id,
  name: characters,
  type: 'TEXT',
  characters,
  style: { fontFamily: 'Inter', fontWeight: 600, fontSize: 14, lineHeightPx: 20 },
  fills: [solid('#ffffff')],
  ...extra
});

const BUTTON_FILLS: Record<string, string> = { primary: '#1d4ed8', secondary: '#e5e7eb', ghost: '#ffffff' };
const HOVER_FILLS: Record<string, string> = { primary: '#1e40af', secondary: '#d1d5db', ghost: '#f3f4f6' };
const STATE_NAMES = ['Default', 'Hover', 'Pressed', 'Disabled'];

function buttonVariant(id: string, name: string, variant: string, state: string): FigmaNode {
  const base = BUTTON_FILLS[variant] ?? '#1d4ed8';
  const fill = state === 'Hover' || state === 'Pressed' ? (HOVER_FILLS[variant] ?? base) : base;
  const ink = variant === 'primary' ? '#ffffff' : '#111827';

  return {
    ...row(id, name, { type: 'COMPONENT', fills: [solid(fill)], opacity: state === 'Disabled' ? 0.5 : 1, styles: variant === 'primary' && state === 'Default' ? { fill: 'S:1' } : undefined }),
    children: [
      { id: `${id}:i`, name: 'Icon', type: 'INSTANCE', componentId: '3:1', layoutSizingHorizontal: 'FIXED', layoutSizingVertical: 'FIXED', absoluteBoundingBox: { x: 0, y: 0, width: 16, height: 16 }, componentPropertyReferences: { visible: 'Show icon#2:1', mainComponent: 'Icon#2:0' } },
      text(`${id}:t`, 'Button', { fills: [solid(ink)], componentPropertyReferences: { characters: 'Label#2:2' } })
    ]
  };
}

export function designSystem(): FigmaFile {
  const variants = ['primary', 'secondary'].flatMap((variant, vi) => STATE_NAMES.map((state, si) => buttonVariant(`1:${10 + vi * 4 + si}`, `Variant=${variant[0]!.toUpperCase()}${variant.slice(1)}, State=${state}`, variant, state)));
  const buttons: FigmaNode = {
    id: '1:1',
    name: 'Button',
    type: 'COMPONENT_SET',
    componentPropertyDefinitions: {
      Variant: { type: 'VARIANT', defaultValue: 'Primary', variantOptions: ['Primary', 'Secondary'] },
      State: { type: 'VARIANT', defaultValue: 'Default', variantOptions: STATE_NAMES },
      'Label#2:2': { type: 'TEXT', defaultValue: 'Button' },
      'Show icon#2:1': { type: 'BOOLEAN', defaultValue: true },
      'Icon#2:0': { type: 'INSTANCE_SWAP', defaultValue: '3:1' }
    },
    children: variants
  };
  const icon: FigmaNode = {
    ...frame('3:1', 'Icon', { type: 'COMPONENT', layoutMode: 'HORIZONTAL', layoutSizingHorizontal: 'FIXED', layoutSizingVertical: 'FIXED', absoluteBoundingBox: { x: 0, y: 0, width: 16, height: 16 } }),
    children: [{ id: '3:2', name: 'Vector', type: 'VECTOR', fillGeometry: [{ path: 'M2 2L14 2L14 14L2 14Z', windingRule: 'NONZERO' }], fills: [solid('#111827')], absoluteBoundingBox: { x: 2, y: 2, width: 12, height: 12 } }]
  };
  const card: FigmaNode = {
    ...frame('4:1', 'Card', { type: 'COMPONENT', layoutMode: 'VERTICAL', itemSpacing: 12, paddingLeft: 20, paddingRight: 20, paddingTop: 20, paddingBottom: 20, cornerRadius: 12, fills: [solid('#ffffff')], strokes: [solid('#e5e7eb')], strokeWeight: 1, effects: [{ type: 'DROP_SHADOW', color: { r: 0, g: 0, b: 0, a: 0.1 }, offset: { x: 0, y: 4 }, radius: 12, spread: 0 }], componentPropertyDefinitions: { 'Title#4:5': { type: 'TEXT', defaultValue: 'Pro plan' } } }),
    children: [
      text('4:2', 'Pro plan', { fills: [solid('#111827')], style: { fontFamily: 'Inter', fontWeight: 700, fontSize: 18, lineHeightPx: 24 }, componentPropertyReferences: { characters: 'Title#4:5' } }),
      { id: '4:3', name: 'Button', type: 'INSTANCE', componentId: '1:10', layoutSizingHorizontal: 'FILL', componentProperties: { Variant: { type: 'VARIANT', value: 'Primary' }, State: { type: 'VARIANT', value: 'Default' }, 'Label#2:2': { type: 'TEXT', value: 'Buy now' }, 'Show icon#2:1': { type: 'BOOLEAN', value: true }, 'Icon#2:0': { type: 'INSTANCE_SWAP', value: '3:1' } } }
    ]
  };

  return {
    document: { id: '0:0', name: 'Document', type: 'DOCUMENT', children: [{ id: '0:1', name: 'Components', type: 'CANVAS', children: [buttons, icon, card] }] },
    components: {
      ...Object.fromEntries(variants.map((variant) => [variant.id, { name: variant.name, componentSetId: '1:1' }])),
      '3:1': { name: 'Icon' },
      '4:1': { name: 'Card' }
    },
    componentSets: { '1:1': { name: 'Button', description: 'Primary action' } },
    styles: { 'S:1': { name: 'Primary/500', styleType: 'FILL' } }
  };
}

const TOGGLE_SIZES = ['size=small', 'Size = Medium', 'SIZE=Large'];
const TOGGLE_KINDS = ['Kind=Soft', 'kind = solid'];

function toggleVariants(): FigmaNode[] {
  const nodes: FigmaNode[] = [];
  let n = 0;
  for (const size of TOGGLE_SIZES) {
    for (const kind of TOGGLE_KINDS) {
      for (const state of STATE_NAMES) {
        n++;
        nodes.push({ ...row(`5:${n}`, `${size}, ${kind}, State=${state}`, { type: 'COMPONENT', fills: [solid(kind.endsWith('solid') ? '#0f766e' : '#ccfbf1')], itemSpacing: n }), children: [text(`5:${n}:t`, 'On')] });
      }
    }
  }

  return nodes;
}

export function messyFile(): FigmaFile {
  const toggleSet: FigmaNode = {
    id: '5:0',
    name: 'Toggle',
    type: 'COMPONENT_SET',
    componentPropertyDefinitions: {
      Size: { type: 'VARIANT', defaultValue: 'Medium', variantOptions: ['small', 'Medium', 'Large'] },
      Kind: { type: 'VARIANT', defaultValue: 'soft', variantOptions: ['Soft', 'solid'] },
      State: { type: 'VARIANT', defaultValue: 'Default', variantOptions: STATE_NAMES }
    },
    children: [
      ...toggleVariants(),
      { ...row('5:90', 'Size=Large, Colour=Red, State=Default', { type: 'COMPONENT' }), children: [] },
      { ...row('5:91', 'Size=small, Kind=Soft', { type: 'COMPONENT' }), children: [] },
      { ...row('5:92', 'size=small, kind=Soft, state=Default', { type: 'COMPONENT' }), children: [] }
    ]
  };
  const badge: FigmaNode = {
    ...frame('6:1', 'Badge', { type: 'COMPONENT', absoluteBoundingBox: { x: 100, y: 100, width: 60, height: 24 }, fills: [solid('#fee2e2')], cornerRadius: 12 }),
    children: [text('6:2', 'New', { absoluteBoundingBox: { x: 110, y: 104, width: 30, height: 16 }, fills: [solid('#b91c1c')] })]
  };
  const panel: FigmaNode = {
    ...frame('7:1', 'Panel', { type: 'COMPONENT', layoutMode: 'VERTICAL' }),
    children: [
      frame('7:2', 'Button', { layoutMode: 'HORIZONTAL', fills: [solid('#1d4ed8')], children: [text('7:3', 'Detached')] }),
      { id: '7:4', name: 'Badge', type: 'INSTANCE', componentId: '6:1' },
      { id: '7:5', name: 'Gone', type: 'TEXT', characters: 'hidden', visible: false }
    ]
  };

  return {
    document: { id: '0:0', name: 'Document', type: 'DOCUMENT', children: [{ id: '0:1', name: 'Page', type: 'CANVAS', children: [toggleSet, badge, panel, { ...row('8:1', 'Button', { type: 'COMPONENT' }), children: [text('8:2', 'Save')] }] }] },
    components: { ...Object.fromEntries((toggleSet.children ?? []).map((child) => [child.id, { name: child.name, componentSetId: '5:0' }])), '6:1': { name: 'Badge' }, '7:1': { name: 'Panel' }, '8:1': { name: 'Button' } },
    componentSets: { '5:0': { name: 'Toggle' } }
  };
}

export function extrasFile(): FigmaFile {
  const action: FigmaNode = {
    id: '9:1',
    name: 'Action',
    type: 'COMPONENT_SET',
    componentPropertyDefinitions: {
      Type: { type: 'VARIANT', defaultValue: 'Primary', variantOptions: ['Primary', 'Secondary'] },
      'Label#9:9': { type: 'TEXT', defaultValue: 'Go' },
      Density: { type: 'VARIANT', defaultValue: 'Tight', variantOptions: ['Tight', 'Loose'] }
    },
    children: ['Primary', 'Secondary'].flatMap((type, at) => ['Tight', 'Loose'].map((density, step) => ({ ...row(`9:${10 + at * 2 + step}`, `Type=${type}, Density=${density}`, { type: 'COMPONENT', fills: [solid(type === 'Primary' ? '#1d4ed8' : '#e5e7eb')] }), children: [text(`9:${10 + at * 2 + step}:t`, 'Go', { componentPropertyReferences: { characters: 'Label#9:9' } })] })))
  };
  const banner: FigmaNode = {
    ...frame('9:30', 'Banner', {
      type: 'COMPONENT',
      layoutMode: 'HORIZONTAL',
      paddingLeft: 24,
      paddingRight: 24,
      paddingTop: 24,
      paddingBottom: 24,
      fills: [{ type: 'IMAGE', imageRef: 'a1b2c3d4' }, { type: 'GRADIENT_LINEAR', gradientHandlePositions: [{ x: 0, y: 0.5 }, { x: 1, y: 0.5 }, { x: 0, y: 1 }], gradientStops: [{ position: 0, color: { r: 0.11, g: 0.31, b: 0.85, a: 1 } }, { position: 1, color: { r: 0.98, g: 0.45, b: 0.09, a: 1 } }] }]
    }),
    children: [
      { id: '9:31', name: 'Check', type: 'VECTOR', fillGeometry: [{ path: 'M1 8L6 13L15 3', windingRule: 'EVENODD' }, { path: 'M0 0 <script>', windingRule: 'NONZERO' }], fills: [solid('#ffffff')], absoluteBoundingBox: { x: 0, y: 0, width: 16, height: 16 } },
      { id: '9:32', name: 'Cta', type: 'INSTANCE', componentId: '9:10', componentProperties: { Type: { type: 'VARIANT', value: 'Secondary' }, 'Label#9:9': { type: 'TEXT', value: 'Start' }, Density: { type: 'VARIANT', value: 'Loose' } } }
    ]
  };

  return {
    document: { id: '0:0', name: 'Document', type: 'DOCUMENT', children: [{ id: '0:1', name: 'Page', type: 'CANVAS', children: [action, banner] }] },
    components: { ...Object.fromEntries((action.children ?? []).map((child) => [child.id, { name: child.name, componentSetId: '9:1' }])), '9:30': { name: 'Banner' } },
    componentSets: { '9:1': { name: 'Action' } }
  };
}
