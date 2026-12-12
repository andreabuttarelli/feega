import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AddStyle } from '@feega/live-edit/add-node';
import { figmaMessage, type FigmaNode } from './clipboard';
import { figmaMarkup } from './markup';

const LOGO = readFileSync(join(__dirname, 'logo.fixture.html'), 'utf8');
const SVELTE = 'src/routes/+page.svelte';
const JSX = 'src/App.tsx';

const WHITE = { r: 1, g: 1, b: 1, a: 1 };
const INK = { r: 0.0667, g: 0.0667, b: 0.0667, a: 1 };
const AT = (x: number, y: number) => ({ m00: 1, m01: 0, m02: x, m10: 0, m11: 1, m12: y });
const solid = (color: typeof WHITE) => [{ type: 'SOLID', color, opacity: 1, visible: true }];

let next = 10;
function node(type: string, parent: number, extra: Partial<FigmaNode> = {}): FigmaNode {
  next += 1;
  return { guid: { sessionID: 1, localID: next }, type, visible: true, opacity: 1, parentIndex: { guid: { sessionID: 1, localID: parent }, position: String(next) }, ...extra };
}

const PAGE: FigmaNode = { guid: { sessionID: 1, localID: 1 }, type: 'CANVAS', name: 'Page 1' };

function card() {
  next = 10;
  const frame = node('FRAME', 1, { name: 'Card', size: { x: 320, y: 120 }, transform: AT(900, 400), fillPaints: solid(WHITE), cornerRadius: 12, stackMode: 'VERTICAL', stackSpacing: 8, stackHorizontalPadding: 24, stackVerticalPadding: 16, stackPrimarySizing: 'RESIZE_TO_FIT' });
  const title = node('TEXT', 11, { name: 'Title', size: { x: 272, y: 29 }, transform: AT(24, 16), fillPaints: solid(INK), fontName: { family: 'Inter', style: 'Semi Bold' }, fontSize: 24, textAutoResize: 'HEIGHT', textData: { characters: 'Hello <Figma> & co' } });
  const hidden = node('RECTANGLE', 11, { name: 'Ghost', visible: false, size: { x: 10, y: 10 } });
  return { meta: {}, nodes: [PAGE, frame, title, hidden], blobs: [] };
}

describe('the Figma clipboard', () => {
  it('reads the layers Figma puts on the clipboard', () => {
    const message = figmaMessage(LOGO);
    expect(message?.meta.fileKey).toBe('A7krctTpsxSeEdamrWFqKQ');
    expect(message?.nodes.map((n) => n.type)).toEqual(['DOCUMENT', 'CANVAS', 'FRAME', 'FRAME', 'VECTOR', 'CANVAS']);
    expect(message?.blobs).toHaveLength(1);
  });

  it('is nothing when the clipboard is not from Figma', () => {
    expect(figmaMessage('<p>hello</p>')).toBeNull();
    expect(figmaMessage('<span data-buffer="<!--(figma)bm9wZQ==(/figma)-->"></span>')).toBeNull();
  });
});

describe('Figma layers become markup', () => {
  it('turns a copied logo frame into a sized box holding the vector as an svg path', () => {
    const out = figmaMarkup(figmaMessage(LOGO)!, { file: SVELTE, style: AddStyle.Plain });
    expect(out?.markup).toMatch(/^<div class="frame-87">/);
    expect(out?.markup).toContain('<svg class="vector" viewBox="0 0 379.6 379.6"');
    expect(out?.markup).toMatch(/<path d="M[^"]+" fill="#ff5100"/);
    expect(out?.sheet?.css).toContain('.frame-87 {\n  position: relative;\n  width: 520px;\n  height: 520px;\n  background-color: #ffffff;');
    expect(out?.sheet?.css).toContain('.group-415 {\n  position: absolute;\n  left: 70.2px;\n  top: 70.2px;');
  });

  it('keeps an auto layout as flex, with its gap and padding, and drops hidden layers', () => {
    const out = figmaMarkup(card(), { file: SVELTE, style: AddStyle.Plain });
    expect(out?.markup).toBe('<div class="card">\n  <p class="title">Hello &lt;Figma&gt; &amp; co</p>\n</div>');
    expect(out?.sheet?.css).toContain('.card {\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  padding: 16px 24px 16px 24px;\n  width: 320px;\n  background-color: #ffffff;\n  border-radius: 12px;\n}');
    expect(out?.sheet?.css).toContain('.title {\n  margin: 0;\n  width: 272px;\n  color: #111111;\n  font-family: "Inter";\n  font-size: 24px;\n  font-weight: 600;\n}');
  });

  it('writes Tailwind classes and no stylesheet in a Tailwind project', () => {
    const out = figmaMarkup(card(), { file: SVELTE, style: AddStyle.Tailwind });
    expect(out?.sheet).toBeUndefined();
    expect(out?.markup).toContain('<div class="flex flex-col gap-2 p-[16px_24px_16px_24px] w-80 bg-[#ffffff] rounded-[12px]">');
    expect(out?.markup).toContain(`<p class="m-0 w-[272px] text-[#111111] font-['Inter'] text-[24px] font-semibold">`);
  });

  it('uses className in JSX files', () => {
    const out = figmaMarkup(card(), { file: JSX, style: AddStyle.Plain });
    expect(out?.markup).toMatch(/^<div className="card">/);
  });

  it('is nothing when the clipboard holds no visible layer', () => {
    expect(figmaMarkup({ meta: {}, nodes: [PAGE], blobs: [] }, { file: SVELTE, style: AddStyle.Plain })).toBeNull();
  });
});
