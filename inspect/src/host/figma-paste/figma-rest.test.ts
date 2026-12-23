import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { FigmaFile, FigmaNode as Rest } from '@feega/figma-components/figma-file';
import { figmaMessage, type FigmaMessage, type FigmaNode } from './clipboard';
import { MAX_NODES, PasteFailure, restOfPaste } from './figma-rest';

const GUID = (localID: number) => ({ sessionID: 1, localID });
const under = (parent: number, position = '!') => ({ parentIndex: { guid: GUID(parent), position } });
const RED = { r: 1, g: 0, b: 0, a: 1 };

const made = (...nodes: Partial<FigmaNode>[]): FigmaMessage => ({
  meta: {},
  nodes: [{ guid: GUID(0), type: 'DOCUMENT' }, { guid: GUID(1), type: 'CANVAS', ...under(0) }, ...nodes] as FigmaNode[],
  blobs: []
});

const fileOf = (message: FigmaMessage): FigmaFile => {
  const out = restOfPaste(message);
  if (!out.ok) {
    throw new Error(out.failure);
  }

  return out.file;
};

const pageOf = (file: FigmaFile): Rest[] => file.document.children![0]!.children ?? [];

const frame = (id: number, extra: Partial<FigmaNode> = {}): Partial<FigmaNode> => ({ guid: GUID(id), type: 'FRAME', name: `Frame ${id}`, size: { x: 200, y: 100 }, transform: { m00: 1, m01: 0, m02: 10, m10: 0, m11: 1, m12: 20 }, ...under(1), ...extra });

const word = (id: number, parent: number, characters: string, extra: Partial<FigmaNode> = {}): Partial<FigmaNode> => ({ guid: GUID(id), type: 'TEXT', name: characters, size: { x: 40, y: 12 }, transform: { m00: 1, m01: 0, m02: 0, m10: 0, m11: 1, m12: 0 }, textData: { characters }, fontName: { family: 'Inter', style: 'Bold' }, fontSize: 14, fillPaints: [{ type: 'SOLID', color: RED }], ...under(parent), ...extra });

describe('a paste read as a Figma file', () => {
  it('keeps frames with their size, place and fill', () => {
    const [home] = pageOf(fileOf(made(frame(2, { fillPaints: [{ type: 'SOLID', color: RED, opacity: 0.5 }], cornerRadius: 12 }))));

    expect(home).toMatchObject({ id: '1:2', type: 'FRAME', name: 'Frame 2', cornerRadius: 12 });
    expect(home!.absoluteBoundingBox).toEqual({ x: 10, y: 20, width: 200, height: 100 });
    expect(home!.fills).toEqual([{ type: 'SOLID', color: RED, opacity: 0.5, visible: true }]);
  });

  it('turns stack settings into auto layout, with fill and hug sizing', () => {
    const row = frame(2, { stackMode: 'HORIZONTAL', stackSpacing: 8, stackHorizontalPadding: 16, stackVerticalPadding: 4, stackPaddingRight: 20, stackPaddingBottom: 6, stackPrimaryAlignItems: 'SPACE_BETWEEN', stackCounterAlignItems: 'CENTER', stackPrimarySizing: 'FIXED', stackCounterSizing: 'RESIZE_TO_FIT' });
    const [one] = pageOf(fileOf(made(row, word(3, 2, 'Hi', { stackChildPrimaryGrow: 1 }))));
    const label = one!.children![0]!;

    expect(one).toMatchObject({ layoutMode: 'HORIZONTAL', itemSpacing: 8, paddingLeft: 16, paddingTop: 4, paddingRight: 20, paddingBottom: 6, primaryAxisAlignItems: 'SPACE_BETWEEN', counterAxisAlignItems: 'CENTER', layoutSizingHorizontal: 'FIXED', layoutSizingVertical: 'HUG' });
    expect(label).toMatchObject({ characters: 'Hi', layoutSizingHorizontal: 'FILL' });
    expect(label.style).toMatchObject({ fontFamily: 'Inter', fontSize: 14, fontWeight: 700 });
  });

  it('expands an instance from its component, with the text it overrides', () => {
    const symbol = { guid: GUID(10), type: 'SYMBOL', name: 'Button', size: { x: 80, y: 30 }, transform: { m00: 1, m01: 0, m02: 0, m10: 0, m11: 1, m12: 0 }, ...under(1) };
    const label = word(11, 10, 'Label', { overrideKey: GUID(111) });
    const use = frame(12, { type: 'INSTANCE', name: 'Button', symbolData: { symbolID: GUID(10), symbolOverrides: [{ guidPath: { guids: [GUID(111)] }, textData: { characters: 'Buy' } }] } });
    const file = fileOf(made(symbol, label, use));
    const instance = pageOf(file).find((node) => node.type === 'INSTANCE')!;

    expect(file.components).toMatchObject({ '1:10': { name: 'Button' } });
    expect(instance.componentId).toBe('1:10');
    expect(instance.children![0]!.characters).toBe('Buy');
    expect(pageOf(file).find((node) => node.id === '1:10')!.children![0]!.characters).toBe('Label');
  });

  it('reads variant names as component properties', () => {
    const group = frame(20, { isStateGroup: true, name: 'Tag', stateGroupPropertyValueOrders: [{ property: 'Tone', values: ['Soft', 'Loud'] }] } as Partial<FigmaNode>);
    const soft = { guid: GUID(21), type: 'SYMBOL', name: 'Tone=Soft', size: { x: 10, y: 10 }, ...under(20, '!') };
    const loud = { guid: GUID(22), type: 'SYMBOL', name: 'Tone=Loud', size: { x: 10, y: 10 }, ...under(20, '"') };
    const use = frame(23, { type: 'INSTANCE', name: 'Tag', symbolData: { symbolID: GUID(22) } });
    const file = fileOf(made(group, soft, loud, use));
    const set = pageOf(file).find((node) => node.type === 'COMPONENT_SET')!;
    const instance = pageOf(file).find((node) => node.type === 'INSTANCE')!;

    expect(set.componentPropertyDefinitions).toMatchObject({ Tone: { type: 'VARIANT', variantOptions: ['Soft', 'Loud'] } });
    expect(file.components!['1:22']).toMatchObject({ name: 'Tone=Loud', componentSetId: '1:20' });
    expect(instance.componentProperties).toEqual({ Tone: { type: 'VARIANT', value: 'Loud' } });
  });

  it('numbers that are not numbers become zero, so nothing odd reaches the file', () => {
    const [home] = pageOf(fileOf(made(frame(2, { size: { x: '"/><script>' as unknown as number, y: 10 }, cornerRadius: 'x' as unknown as number }))));

    expect(home!.absoluteBoundingBox!.width).toBe(0);
    expect(home!.cornerRadius).toBeUndefined();
  });
});

describe('a hostile paste', () => {
  it('too many nodes is refused', () => {
    const nodes = Array.from({ length: MAX_NODES + 1 }, (_, at) => frame(at + 2));

    expect(restOfPaste(made(...nodes))).toEqual({ ok: false, failure: PasteFailure.TooBig });
  });

  it('a parent that points back at its child is not followed forever', () => {
    const loop = [frame(2, { ...under(3) }), frame(3, { ...under(2) }), frame(4)];

    expect(pageOf(fileOf(made(...loop))).map((node) => node.id)).toEqual(['1:4']);
  });

  it('a very deep tree is cut, and says so', () => {
    const chain = Array.from({ length: 300 }, (_, at) => frame(at + 2, at === 0 ? {} : under(at + 1)));
    const out = restOfPaste(made(...chain));

    expect(out.ok && out.notes.some((note) => /deep/i.test(note))).toBe(true);
  });

  it('an instance of itself does not expand forever', () => {
    const loop = frame(2, { type: 'INSTANCE', symbolData: { symbolID: GUID(2) } });

    expect(restOfPaste(made(loop)).ok).toBe(true);
  });

  it('a page with nothing drawn is empty, not a crash', () => {
    expect(restOfPaste(made())).toEqual({ ok: false, failure: PasteFailure.Empty });
  });
});

describe('the design the paste fixtures hold', () => {
  const dashboard = figmaMessage(readFileSync(new URL('./dashboard.fixture.html', import.meta.url), 'utf8'))!;
  const logo = figmaMessage(readFileSync(new URL('./logo.fixture.html', import.meta.url), 'utf8'))!;

  it('keeps its components, its text and its vector drawings', () => {
    const file = fileOf(dashboard);
    const all: Rest[] = [];
    const walk = (node: Rest) => (all.push(node), node.children?.forEach(walk));
    walk(file.document);

    expect(Object.keys(file.components ?? {})).toHaveLength(4);
    expect(all.filter((node) => node.type === 'TEXT').length).toBeGreaterThan(100);
    expect(all.filter((node) => node.type === 'INSTANCE').every((node) => node.children?.length)).toBe(true);
    expect(all.some((node) => node.type === 'LINE' && node.strokeGeometry?.length && node.strokeCenterline)).toBe(true);
  });

  it('keeps the logo as a drawing', () => {
    const file = fileOf(logo);
    const all: Rest[] = [];
    const walk = (node: Rest) => (all.push(node), node.children?.forEach(walk));
    walk(file.document);

    expect(all.some((node) => node.fillGeometry?.length)).toBe(true);
  });

  describe('pictures', () => {
    const HASH = Array.from({ length: 20 }, (_, at) => at + 1);
    const HEX = '0102030405060708090a0b0c0d0e0f1011121314';
    const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    const picture = (image: object) => frame(2, { size: { x: 320, y: 180 }, fillPaints: [{ type: 'IMAGE', image } as never] });

    it('keeps the hash as the reference and lists the picture with its name', () => {
      const out = restOfPaste(made(picture({ hash: HASH, name: 'hero.png' })));

      expect(out.ok && out.pictures).toEqual([{ ref: HEX, name: 'hero.png' }]);
      expect(out.ok && pageOf(out.file)[0]!.fills![0]).toMatchObject({ type: 'IMAGE', imageRef: HEX });
    });

    it('takes the bytes when the copy holds them', () => {
      const message = { ...made(picture({ hash: HASH, name: 'hero.png', dataBlob: 0 })), blobs: [PNG] };
      const out = restOfPaste(message);

      expect(out.ok && out.pictures[0]!.bytes).toEqual(PNG);
    });

    it('ignores bytes that are not a picture', () => {
      const message = { ...made(picture({ hash: HASH, name: 'x', dataBlob: 0 })), blobs: [new Uint8Array([1, 2, 3])] };
      const out = restOfPaste(message);

      expect(out.ok && out.pictures[0]!.bytes).toBeUndefined();
    });

    it('lists a picture once however many layers use it', () => {
      const out = restOfPaste(made(picture({ hash: HASH, name: 'a.png' }), { ...picture({ hash: HASH, name: 'a.png' }), guid: GUID(3) }));

      expect(out.ok && out.pictures).toHaveLength(1);
    });

    it('drops a hash that is not a hash', () => {
      const out = restOfPaste(made(picture({ hash: 'x"y', name: 'a.png' })));

      expect(out.ok && out.pictures).toEqual([]);
    });
  });
});
