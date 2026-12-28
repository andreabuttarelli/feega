import { ItemKind } from '../../../packages/boards/src/model';
import type { Fresh } from './boards-state.svelte';

const FENCE = '```';
const TITLE = '# Diagram';

export const boardDocOf = (source: string): Fresh => ({ kind: ItemKind.Doc, content: `${TITLE}\n\n${FENCE}mermaid\n${source}\n${FENCE}\n` });

const FENCE_START = /^```mermaid\s*$/;
const FENCE_END = /^```\s*$/;

export function diagramBlocks(text: string): string[] {
  const found: string[] = [];
  let open: string[] | null = null;
  for (const line of text.split('\n')) {
    if (open === null && FENCE_START.test(line)) {
      open = [];
      continue;
    }
    if (open !== null && FENCE_END.test(line)) {
      found.push(`${FENCE}mermaid\n${open.join('\n')}\n${FENCE}`);
      open = null;
      continue;
    }
    open?.push(line);
  }

  return found;
}

export const shownText = (text: string, block: number | null): string => (block === null ? text : (diagramBlocks(text)[block] ?? text));
