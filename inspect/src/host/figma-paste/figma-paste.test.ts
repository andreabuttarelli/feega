import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AddStyle } from '@feega/live-edit/add-node';
import { figmaMessage, type FigmaNode } from './clipboard';
import { figmaMarkup } from './markup';

const LOGO = readFileSync(join(__dirname, 'logo.fixture.html'), 'utf8');
const DASHBOARD = readFileSync(join(__dirname, 'dashboard.fixture.html'), 'utf8');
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

const BLUE = { r: 0.4105381965637207, g: 0.4615679383277893, b: 0.9208333492279053, a: 1 };
const CLEAR_GREY = { r: 0.8509804010391235, g: 0.8509804010391235, b: 0.8509804010391235, a: 0 };
const TOP_TO_BOTTOM = { m00: 0.008464545011520386, m01: 0.9999775886535645, m02: -0.004232272505760193, m10: -0.9999775886535645, m11: 0.002673737471923232, m12: 0.9999887943267822 };
const IDENTITY = { m00: 1, m01: 0, m02: 0, m10: 0, m11: 1, m12: 0 };
const gradient = (type: string, transform: typeof IDENTITY) => ({ type, visible: true, opacity: 1, transform, stops: [{ color: BLUE, position: 0 }, { color: CLEAR_GREY, position: 1 }] });

function filled(fillPaints: FigmaNode['fillPaints']) {
  next = 10;
  return { meta: {}, nodes: [PAGE, node('RECTANGLE', 1, { name: 'Area', size: { x: 200, y: 100 }, fillPaints })], blobs: [] };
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
    expect(out?.sheet?.css).toContain('.frame-87 {\n  position: relative;\n  width: 520px;\n  max-width: 100%;\n  height: 520px;\n  background-color: #ffffff;');
    expect(out?.sheet?.css).toContain('.group-415 {\n  position: absolute;\n  left: 70.2px;\n  top: 70.2px;');
  });

  it('keeps an auto layout as flex, with its gap and padding, and drops hidden layers', () => {
    const out = figmaMarkup(card(), { file: SVELTE, style: AddStyle.Plain });
    expect(out?.markup).toBe('<div class="card">\n  <p class="title">Hello &lt;Figma&gt; &amp; co</p>\n</div>');
    expect(out?.sheet?.css).toContain('.card {\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  padding: 16px 24px 16px 24px;\n  width: 320px;\n  max-width: 100%;\n  background-color: #ffffff;\n  border-radius: 12px;\n}');
    expect(out?.sheet?.css).toContain('.title {\n  margin: 0;\n  width: 272px;\n  color: #111111;\n  font-family: "Inter", sans-serif;\n  font-size: 24px;\n  font-weight: 600;\n}');
  });

  it('writes Tailwind classes and no stylesheet in a Tailwind project', () => {
    const out = figmaMarkup(card(), { file: SVELTE, style: AddStyle.Tailwind });
    expect(out?.sheet).toBeUndefined();
    expect(out?.markup).toContain('<div class="flex flex-col gap-2 p-[16px_24px_16px_24px] w-80 max-w-full bg-[#ffffff] rounded-[12px]">');
    expect(out?.markup).toContain(`<p class="m-0 w-[272px] text-[#111111] font-['Inter',sans-serif] text-[24px] font-semibold">`);
  });

  it('uses className in JSX files', () => {
    const out = figmaMarkup(card(), { file: JSX, style: AddStyle.Plain });
    expect(out?.markup).toMatch(/^<div className="card">/);
  });

  it('escapes braces in text, which every component syntax reads as an expression', () => {
    const message = card();
    message.nodes[2].textData = { characters: 'Price {total} €' };
    for (const file of [SVELTE, JSX, 'src/App.vue', 'src/pages/index.astro']) {
      expect(figmaMarkup(message, { file, style: AddStyle.Plain })?.markup).toContain('>Price &#123;total&#125; €</p>');
    }
  });

  it('writes SVG attributes in camelCase in JSX files only', () => {
    const jsx = figmaMarkup(figmaMessage(LOGO)!, { file: JSX, style: AddStyle.Plain })?.markup ?? '';
    const svelte = figmaMarkup(figmaMessage(LOGO)!, { file: SVELTE, style: AddStyle.Plain })?.markup ?? '';
    expect(jsx).toContain('fillRule="evenodd" stroke="#ffffff" strokeWidth="1"');
    expect(jsx).not.toMatch(/fill-rule|stroke-width/);
    expect(svelte).toContain('fill-rule="evenodd" stroke="#ffffff" stroke-width="1"');
  });

  it('turns a layer rotated in Figma around its top left corner', () => {
    const message = card();
    message.nodes[1].stackMode = undefined;
    message.nodes[2].transform = { m00: 0, m01: -1, m02: 40, m10: 1, m11: 0, m12: 10 };
    expect(figmaMarkup(message, { file: SVELTE, style: AddStyle.Plain })?.sheet?.css).toContain('.title {\n  position: absolute;\n  left: 40px;\n  top: 10px;\n  transform-origin: 0 0;\n  transform: rotate(90deg);');
  });

  it('draws a partial ellipse as a pie slice', () => {
    next = 10;
    const pie = node('ELLIPSE', 1, { name: 'Progress', size: { x: 100, y: 100 }, transform: AT(0, 0), fillPaints: solid(INK), arcData: { startingAngle: 0, endingAngle: Math.PI, innerRadius: 0 } });
    const out = figmaMarkup({ meta: {}, nodes: [PAGE, pie], blobs: [] }, { file: SVELTE, style: AddStyle.Plain });
    expect(out?.markup).toContain('<path d="M100 50 A50 50 0 0 1 0 50 L50 50 Z" fill="#111111"');
  });

  it('draws a component instance with the layers of its component and the instance overrides', () => {
    next = 10;
    const hidden: FigmaNode = { guid: { sessionID: 9, localID: 2 }, type: 'CANVAS', name: 'Internal Only Canvas', internalOnly: true };
    const symbol = node('SYMBOL', 1, { name: 'Tip', size: { x: 120, y: 40 }, effects: [{ type: 'DROP_SHADOW', color: { r: 0, g: 0, b: 0, a: 0.5 }, offset: { x: 0, y: 4 }, radius: 10, visible: true }] });
    symbol.parentIndex = { guid: hidden.guid, position: '!' };
    const label = node('TEXT', 11, { name: 'Label', size: { x: 80, y: 20 }, transform: AT(8, 8), fillPaints: solid(INK), fontSize: 14, textAutoResize: 'WIDTH_AND_HEIGHT', textData: { characters: 'Default' } });
    const instance = node('INSTANCE', 1, { name: 'Tip', size: { x: 120, y: 40 }, transform: AT(0, 0), symbolData: { symbolID: symbol.guid, symbolOverrides: [{ guidPath: { guids: [label.guid] }, textData: { characters: 'Overridden' } }] } });
    const out = figmaMarkup({ meta: {}, nodes: [PAGE, hidden, symbol, label, instance], blobs: [] }, { file: SVELTE, style: AddStyle.Plain });
    expect(out?.markup).toBe('<div class="tip">\n  <p class="label">Overridden</p>\n</div>');
    expect(out?.sheet?.css).toContain('box-shadow: 0px 4px 10px 0px rgba(0, 0, 0, 0.5);');
  });

  it('fills the component instances of a real dashboard with their overridden texts', () => {
    const markup = figmaMarkup(figmaMessage(DASHBOARD)!, { file: SVELTE, style: AddStyle.Plain })?.markup ?? '';
    expect(markup).toContain('>394</p>');
    expect(markup).toContain('>95%</p>');
    expect(markup).toContain('>Last year</p>');
    expect(markup).not.toMatch(/<div class="tool-tip(-\d+)?"><\/div>/);
  });

  it('is nothing when the clipboard holds no visible layer', () => {
    expect(figmaMarkup({ meta: {}, nodes: [PAGE], blobs: [] }, { file: SVELTE, style: AddStyle.Plain })).toBeNull();
  });

  it('paints a linear gradient as a CSS linear-gradient along the same line', () => {
    const out = figmaMarkup(filled([gradient('GRADIENT_LINEAR', TOP_TO_BOTTOM)]), { file: SVELTE, style: AddStyle.Plain });
    expect(out?.sheet?.css).toContain('background-image: linear-gradient(180deg, #6976eb 0%, rgba(217, 217, 217, 0) 100%);');
    expect(out?.sheet?.css).not.toContain('background-color');
  });

  it('paints a radial gradient around its centre', () => {
    const out = figmaMarkup(filled([gradient('GRADIENT_RADIAL', IDENTITY)]), { file: SVELTE, style: AddStyle.Plain });
    expect(out?.sheet?.css).toContain('background-image: radial-gradient(100px 50px at 100px 50px, #6976eb 0%, rgba(217, 217, 217, 0) 100%);');
  });

  it('keeps a solid colour under a gradient and drops a gradient an opaque colour covers', () => {
    const under = figmaMarkup(filled([...solid(WHITE), gradient('GRADIENT_LINEAR', IDENTITY)]), { file: SVELTE, style: AddStyle.Plain });
    expect(under?.sheet?.css).toContain('background-color: #ffffff;\n  background-image: linear-gradient(90deg, #6976eb 0%, rgba(217, 217, 217, 0) 100%);');
    const covered = figmaMarkup(filled([gradient('GRADIENT_LINEAR', IDENTITY), ...solid(WHITE)]), { file: SVELTE, style: AddStyle.Plain });
    expect(covered?.sheet?.css).not.toContain('background-image');
  });

  it('writes a gradient as an arbitrary Tailwind background', () => {
    const out = figmaMarkup(filled([gradient('GRADIENT_LINEAR', TOP_TO_BOTTOM)]), { file: SVELTE, style: AddStyle.Tailwind });
    expect(out?.markup).toContain('bg-[linear-gradient(180deg,_#6976eb_0%,_rgba(217,_217,_217,_0)_100%)]');
  });

  it('fills a vector with an SVG gradient from the same start to the same end', () => {
    const out = figmaMarkup(figmaMessage(DASHBOARD)!, { file: SVELTE, style: AddStyle.Plain });
    expect(out?.markup).toMatch(/<linearGradient id="area-chart-fill" gradientUnits="userSpaceOnUse" x1="107(\.\d+)?" y1="0(\.\d+)?" x2="10\d(\.\d+)?" y2="11\d(\.\d+)?">/);
    expect(out?.markup).toContain('<stop offset="0" stop-color="#6976eb" />');
    expect(out?.markup).toContain('<stop offset="1" stop-color="#d9d9d9" stop-opacity="0" />');
    expect(out?.markup).toMatch(/<path d="M[^"]+" fill="url\(#area-chart-fill\)"/);
  });

  it('names gradient stop attributes in camelCase in JSX', () => {
    const out = figmaMarkup(figmaMessage(DASHBOARD)!, { file: JSX, style: AddStyle.Plain });
    expect(out?.markup).toContain('stopColor="#d9d9d9" stopOpacity="0"');
    expect(out?.markup).not.toContain('stop-color');
  });
});
