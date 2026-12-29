import { docOfBoxes } from '@feega/figma-components/page-read';
import type { ScreenSource } from '@feega/figma-components/page-plan';
import { byWidthClass, widthClassOf } from '@feega/figma-components/screens';
import { slug } from '@feega/figma-components/safe';
import { NodeKind, type BoxNode, type DesignNode } from '@feega/figma-components/tree';

export type DrawnSize = { width: number; height: number; root: BoxNode; warnings: string[] };

const SCREEN_FALLBACK = 'screen';

const px = (value: number) => ({ literal: `${Math.round(value)}px` });

export function boxed(name: string, nodes: DesignNode[], width: number, height: number): BoxNode {
  const [first] = nodes;
  if (nodes.length === 1 && first!.kind === NodeKind.Box) {
    return first as BoxNode;
  }

  return { kind: NodeKind.Box, name, decls: [['width', px(width)], ['height', px(height)]], children: nodes };
}

export function drawnScreen(id: string, name: string, drawn: DrawnSize[]): ScreenSource {
  const at = slug(name, SCREEN_FALLBACK);
  const sized = drawn.map((each) => ({ ...each, widthClass: widthClassOf(each.width) })).sort((a, b) => byWidthClass(a.widthClass, b.widthClass));
  const frames = sized.filter((each, index) => sized.findIndex((other) => other.widthClass === each.widthClass) === index);
  const warnings = sized.filter((each) => !frames.includes(each)).map((each) => `${name}: two ${each.widthClass} sizes, one left out`);

  return {
    id,
    name,
    slug: at,
    warnings,
    frames: frames.map(({ widthClass, width, height, root, warnings: own }) => ({ widthClass, width, height, doc: () => docOfBoxes(name, at, [{ widthClass, root }], own) })),
    doc: () => docOfBoxes(name, at, frames, [...warnings, ...frames.flatMap((each) => each.warnings)])
  };
}
