import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import type { FigmaFile, FigmaNode } from '../../packages/figma-components/src/figma-file';
import { MarkKind, marksOf, missedMarks, type Pixel, type Sampler } from '../../packages/figma-components/src/paint-check';
import { rendererOf } from '../../packages/figma-components/src/preview';
import { previewScreen } from '../../packages/figma-components/src/page-preview';
import { readScreen } from '../../packages/figma-components/src/page-read';
import { readFigmaFile } from '../../packages/figma-components/src/read';
import { screensOf } from '../../packages/figma-components/src/screens';

const PATH = process.argv[2];
const WHITE = '#ffffff';
const BLACK = '#000000';
const BYTE = 255;
const CHANNELS = 4;
const SCALE = 1;

if (!PATH) {
  console.error('usage: import-paint-check.mts <saved Figma file response .json>');
  process.exit(2);
}

type Drawn = { name: string; node: FigmaNode; html: string; css: string; width: number };

const file = JSON.parse(readFileSync(PATH, 'utf8')) as FigmaFile;
const design = readFigmaFile(file);

const screens: Drawn[] = screensOf(file).flatMap((screen) =>
  screen.frames.map((frame) => {
    const { html, css } = previewScreen(readScreen(file, { ...screen, frames: [frame] }, {}, {}), design.components, []);

    return { name: `${screen.name} (${frame.widthClass})`, node: frame.node, html, css, width: frame.width };
  })
);

const byId = new Map<string, FigmaNode>();
const index = (node: FigmaNode) => {
  byId.set(node.id, node);
  (node.children ?? []).forEach(index);
};
index(file.document);

const holdsInstance = (node: FigmaNode): boolean => (node.children ?? []).some((child) => child.type === 'INSTANCE' || holdsInstance(child));

const components: Drawn[] = design.components.flatMap((component) =>
  component.variants.flatMap((variant) => {
    const node = byId.get(variant.sourceId ?? component.id);
    const parts = rendererOf(design.components, []);
    const html = parts.renderComponent(component, variant.values);

    return node?.absoluteBoundingBox && !holdsInstance(node) ? [{ name: `${component.name} / ${node.name}`, node, html, css: parts.css(), width: node.absoluteBoundingBox.width }] : [];
  })
);

const pageOf = ({ html, css, width }: Drawn, backdrop: string) => `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:${backdrop}}${css}</style><div style="width:${Math.ceil(width)}px">${html}</div>`;

async function shot(browser: Awaited<ReturnType<typeof chromium.launch>>, drawn: Drawn, backdrop: string) {
  const page = await browser.newPage({ viewport: { width: Math.ceil(drawn.width), height: 900 }, deviceScaleFactor: SCALE });
  await page.setContent(pageOf(drawn, backdrop));
  const png = await page.screenshot({ fullPage: true });
  await page.close();
  if (process.env.DUMP_DIR && backdrop === WHITE) {
    writeFileSync(`${process.env.DUMP_DIR}/${drawn.name.replace(/[^A-Za-z0-9]+/g, '-')}.png`, png);
  }

  return sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
}

async function samplerOf(browser: Awaited<ReturnType<typeof chromium.launch>>, drawn: Drawn): Promise<Sampler> {
  const [light, dark] = await Promise.all([shot(browser, drawn, WHITE), shot(browser, drawn, BLACK)]);
  const { width, height } = light.info;
  const clear: Pixel = { r: BYTE, g: BYTE, b: BYTE, alpha: 0 };

  return (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height || dark.info.width !== width || dark.info.height !== height) {
      return clear;
    }
    const at = (y * width + x) * CHANNELS;
    const gap = (Math.abs(light.data[at]! - dark.data[at]!) + Math.abs(light.data[at + 1]! - dark.data[at + 1]!) + Math.abs(light.data[at + 2]! - dark.data[at + 2]!)) / 3;
    const alpha = 1 - gap / BYTE;

    return alpha < 0.02 ? clear : { r: Math.min(BYTE, dark.data[at]! / alpha), g: Math.min(BYTE, dark.data[at + 1]! / alpha), b: Math.min(BYTE, dark.data[at + 2]! / alpha), alpha };
  };
}

const browser = await chromium.launch();
let checked = 0;
let missed = 0;
const kinds = new Map<MarkKind, number>();
for (const drawn of [...screens, ...components]) {
  const marks = marksOf(drawn.node);
  const lost = missedMarks(marks, await samplerOf(browser, drawn));
  checked += marks.length;
  missed += lost.length;
  for (const mark of lost) {
    kinds.set(mark.kind, (kinds.get(mark.kind) ?? 0) + 1);
    console.log(`missed ${mark.kind}${mark.side ? ` ${mark.side}` : ''} "${mark.name}" ${mark.id} in ${drawn.name} at ${Math.round(mark.x)},${Math.round(mark.y)} ${Math.round(mark.width)}x${Math.round(mark.height)}`);
  }
}
await browser.close();
console.log(`checked ${checked} marks, missed ${missed}`, Object.fromEntries(kinds));
process.exit(missed === 0 ? 0 : 1);
