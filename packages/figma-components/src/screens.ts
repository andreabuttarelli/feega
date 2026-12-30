import type { FigmaFile, FigmaNode } from './figma-file';
import { slug } from './safe';

export enum WidthClass {
  Desktop = 'desktop',
  Tablet = 'tablet',
  Phone = 'phone'
}

export type ScreenFrame = { node: FigmaNode; width: number; widthClass: WidthClass };

export type Screen = { id: string; name: string; slug: string; frames: ScreenFrame[]; warnings: string[] };

const MIN_WIDTH = 320;
const MIN_HEIGHT = 480;
const WIDTH_CLASSES: [min: number, widthClass: WidthClass][] = [[1024, WidthClass.Desktop], [600, WidthClass.Tablet], [0, WidthClass.Phone]];
const CLASS_ORDER = [WidthClass.Desktop, WidthClass.Tablet, WidthClass.Phone];
const DEVICE_WORDS = /\b(desktop|laptop|web|tablet|ipad|phone|mobile|iphone|android|\d{3,4}(\s*[x×]\s*\d{3,4})?(px)?)\b/gi;
const EMPTY_BRACKETS = /[([]\s*[)\]]/g;
const EDGE_SEPARATORS = /^[\s/|\-–—·_:]+|[\s/|\-–—·_:]+$/g;
const INNER_SPACES = /\s{2,}/g;
const NAMING_WORD = /[A-Za-z]{4,}/;
const CONTAINERS = new Set(['CANVAS', 'SECTION']);

export const widthClassOf = (width: number): WidthClass => WIDTH_CLASSES.find(([min]) => width >= min)![1];

export function screenName(name: string): string {
  const stripped = name.replace(DEVICE_WORDS, ' ').replace(EMPTY_BRACKETS, ' ').replace(INNER_SPACES, ' ').replace(EDGE_SEPARATORS, '');

  return NAMING_WORD.test(stripped) ? stripped : name.trim();
}

function topFrames(node: FigmaNode): FigmaNode[] {
  return (node.children ?? []).flatMap((child) => (CONTAINERS.has(child.type) ? topFrames(child) : [child]));
}

export const isScreenSize = (width: number, height: number) => width >= MIN_WIDTH && height >= MIN_HEIGHT;

export const byWidthClass = (a: WidthClass, b: WidthClass) => CLASS_ORDER.indexOf(a) - CLASS_ORDER.indexOf(b);

const looksLikeScreen = (node: FigmaNode) => node.type === 'FRAME' && node.visible !== false && isScreenSize(node.absoluteBoundingBox?.width ?? 0, node.absoluteBoundingBox?.height ?? 0);

function freeId(base: string, groups: Map<string, Screen>): string {
  const used = new Set([...groups.values()].map((screen) => screen.id));
  let id = `screen-${base}`;
  for (let n = 2; used.has(id); n++) {
    id = `screen-${base}-${n}`;
  }

  return id;
}

export function screenOfNodes(id: string, name: string, nodes: FigmaNode[]): Screen {
  const sized = nodes.map((node) => {
    const width = node.absoluteBoundingBox?.width ?? 0;

    return { node, width, widthClass: widthClassOf(width) };
  });
  const frames = sized.filter((each, index) => sized.findIndex((other) => other.widthClass === each.widthClass) === index);
  const warnings = sized.filter((each) => !frames.includes(each)).map((each) => `${name}: two ${each.widthClass} frames, "${each.node.name}" left out`);

  return { id, name, slug: slug(name, 'screen'), frames: frames.sort((a, b) => byWidthClass(a.widthClass, b.widthClass)), warnings };
}

export function screensOf(file: FigmaFile): Screen[] {
  const groups = new Map<string, Screen>();

  for (const node of topFrames(file.document).filter(looksLikeScreen)) {
    const width = node.absoluteBoundingBox!.width;
    const widthClass = widthClassOf(width);
    const name = screenName(node.name);
    const key = name.toLowerCase();
    const screen = groups.get(key) ?? { id: freeId(slug(name, 'screen'), groups), name, slug: slug(name, 'screen'), frames: [], warnings: [] };
    groups.set(key, screen);

    if (screen.frames.some((frame) => frame.widthClass === widthClass)) {
      screen.warnings.push(`${name}: two ${widthClass} frames, "${node.name}" left out`);
      continue;
    }
    screen.frames.push({ node, width, widthClass });
  }

  return [...groups.values()].map((screen) => ({ ...screen, frames: [...screen.frames].sort((a, b) => byWidthClass(a.widthClass, b.widthClass)) }));
}
