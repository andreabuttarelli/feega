import { describe, expect, it } from 'vitest';
import { AddStyle } from '@feega/live-edit/add-node';
import { NodeKind, type DesignNode } from './design-node';
import { DesignTool } from '../design-tool';
import { designMarkup } from './emit';

const SVELTE = 'src/lib/Card.svelte';

const grid: DesignNode = {
  kind: NodeKind.Box,
  name: 'Grid',
  decls: [['display', 'grid'], ['grid-template-columns', '120px 1fr'], ['row-gap', '8px'], ['column-gap', '12px']],
  children: [{ kind: NodeKind.Text, name: 'Cell', decls: [['margin', '0']], text: 'A' }]
};

describe('the design emitter', () => {
  it('writes a grid as classes', () => {
    expect(designMarkup([grid], { file: SVELTE, style: AddStyle.Tailwind }, DesignTool.Penpot)?.markup).toBe('<div class="grid grid-cols-[120px_1fr] gap-y-2 gap-x-3">\n  <p class="m-0">A</p>\n</div>');
  });

  it('writes a grid as rules', () => {
    expect(designMarkup([grid], { file: SVELTE, style: AddStyle.Plain }, DesignTool.Penpot)?.sheet?.css).toContain('.grid {\n  display: grid;\n  grid-template-columns: 120px 1fr;\n  row-gap: 8px;\n  column-gap: 12px;\n}');
  });

  it('names the sheet after the design tool', () => {
    expect(designMarkup([grid], { file: SVELTE, style: AddStyle.Plain }, DesignTool.Penpot)?.sheet?.marker).toBe('feega-penpot-grid');
  });

  it('writes nothing for no nodes', () => {
    expect(designMarkup([], { file: SVELTE, style: AddStyle.Plain }, DesignTool.Penpot)).toBeNull();
  });
});
