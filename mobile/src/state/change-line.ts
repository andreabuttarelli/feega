import type { Proposal } from '../transport/types';

export type ChangeLine = { files: string | null; added: string | null; removed: string | null };

export function changeLine({ files, added, removed }: Pick<Proposal, 'files' | 'added' | 'removed'>): ChangeLine {
  return {
    files: files === 0 ? null : `${files} ${files === 1 ? 'file' : 'files'}`,
    added: added ? `+${added}` : null,
    removed: removed ? `−${removed}` : null
  };
}
