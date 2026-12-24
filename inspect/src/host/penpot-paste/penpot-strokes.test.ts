import { describe, expect, it } from 'vitest';
import { AddStyle } from '@feega/live-edit/add-node';
import { DesignTool } from '../design-tool';
import { designMarkup } from '../design-paste/emit';
import { penpotScene } from './penpot-scene';

const ROOT = '00000000-0000-0000-0000-000000000000';

const stroke = (extra: Record<string, unknown> = {}) => ({ strokeColor: '#ff0000', strokeOpacity: 1, strokeWidth: 2, strokeAlignment: 'inner', ...extra });

const leaf = { text: 'Hi', fontFamily: 'Inter', fontSize: '14', fontWeight: '400', fontStyle: 'normal', lineHeight: '1.2', letterSpacing: '0', fills: [{ fillColor: '#111111', fillOpacity: 1 }] };
const content = { type: 'root', children: [{ type: 'paragraph-set', children: [{ type: 'paragraph', textAlign: 'left', children: [leaf] }] }] };

const markupOf = (shape: Record<string, unknown>) => {
  const objects = {
    [ROOT]: { id: ROOT, type: 'frame', name: 'Root', shapes: ['s'] },
    s: { id: 's', parentId: ROOT, x: 0, y: 0, width: 40, height: 20, ...shape }
  };
  const file = { data: { pages: ['p'], pagesIndex: { p: { id: 'p', name: 'Page', objects } } } };

  return designMarkup(penpotScene(file, ROOT)!.nodes, { file: 'src/lib/A.svelte', style: AddStyle.Tailwind }, DesignTool.Penpot)?.markup ?? '';
};

const rect = (strokes: unknown[], extra: Record<string, unknown> = {}) => markupOf({ type: 'rect', name: 'Box', fills: [], strokes, ...extra });

describe('a Penpot stroke', () => {
  it('paints a dashed stroke as a dashed outline', () => {
    expect(rect([stroke({ strokeStyle: 'dashed' })])).toContain('[outline:2px_dashed_#ff0000]');
  });

  it('paints a dotted stroke as a dotted outline', () => {
    expect(rect([stroke({ strokeStyle: 'dotted' })])).toContain('[outline:2px_dotted_#ff0000]');
  });

  it('paints a second stroke as well', () => {
    const markup = rect([stroke(), stroke({ strokeColor: '#0000ff', strokeWidth: 4, strokeAlignment: 'outer' })]);

    expect(markup).toContain('[outline:2px_solid_#ff0000]');
    expect(markup).toContain('shadow-[0_0_0_4px_#0000ff]');
  });

  it('keeps the stroke of a component copy', () => {
    expect(rect([stroke()], { type: 'frame', componentId: 'c1', shapes: [] })).toContain('[outline:2px_solid_#ff0000]');
  });

  it('draws the outline of text letters', () => {
    expect(markupOf({ type: 'text', name: 'Label', growType: 'auto-width', content, strokes: [stroke({ strokeWidth: 1 })] })).toContain('[-webkit-text-stroke:1px_#ff0000]');
  });

  it('dashes the stroke of a vector path', () => {
    const markup = markupOf({ type: 'path', name: 'Line', content: 'M0,0L20,10', fills: [], strokes: [stroke({ strokeStyle: 'dashed' })] });

    expect(markup).toContain('stroke-dasharray=');
  });

  it('leaves a solid vector stroke undashed', () => {
    const markup = markupOf({ type: 'path', name: 'Line', content: 'M0,0L20,10', fills: [], strokes: [stroke()] });

    expect(markup).not.toContain('stroke-dasharray');
  });
});
