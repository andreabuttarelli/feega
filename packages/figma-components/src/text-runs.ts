import type { FigmaNode, FigmaPaint, FigmaTextStyle } from './figma-file';

export type TextRun = { text: string; style: FigmaNode };

const BASE_STYLE = 0;

function splitByStyle(characters: string, overrides: number[]): { text: string; id: number }[] {
  const runs: { text: string; id: number }[] = [];
  [...characters].forEach((character, at) => {
    const id = overrides[at] ?? BASE_STYLE;
    const last = runs[runs.length - 1];
    if (last && last.id === id) {
      last.text += character;
      return;
    }
    runs.push({ text: character, id });
  });

  return runs;
}

export function runsOf(node: FigmaNode): TextRun[] | null {
  const table = node.styleOverrideTable ?? {};
  const runs = splitByStyle(node.characters ?? '', node.characterStyleOverrides ?? []);
  if (new Set(runs.map((run) => run.id)).size < 2) {
    return null;
  }

  return runs.map(({ text, id }) => {
    const own = table[String(id)] ?? {};
    const style: FigmaTextStyle = { ...node.style, ...own };
    const fills: FigmaPaint[] | undefined = own.fills ?? node.fills;

    return { text, style: { ...node, style, fills } };
  });
}
