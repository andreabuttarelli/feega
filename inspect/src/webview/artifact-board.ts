import { ItemKind } from '../../../packages/boards/src/model';
import { FileKind } from '../file-kind';
import { dataUrl, textOf, type ArtifactCard } from './artifact-view';
import type { Fresh } from './boards-state.svelte';

const KIND_OF: Partial<Record<FileKind, ItemKind>> = { [FileKind.Image]: ItemKind.Image, [FileKind.Markdown]: ItemKind.Doc };

export const BOARDABLE = new Set<FileKind>(Object.keys(KIND_OF) as FileKind[]);

const extOf = (mimeType: string): string => (mimeType === 'image/svg+xml' ? 'svg' : mimeType.split('/')[1]);

export function boardItemOf(card: ArtifactCard): Fresh | null {
  const kind = KIND_OF[card.kind];
  if (!kind || !card.bytes) {
    return null;
  }

  return kind === ItemKind.Image ? { kind, content: dataUrl(card.bytes), ext: extOf(card.bytes.mimeType), author: 'Agent' } : { kind, content: textOf(card.bytes), author: 'Agent' };
}
