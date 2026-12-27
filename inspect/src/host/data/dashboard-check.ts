import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Script } from 'node:vm';
import { projectVars } from './env-file';
import { BlockKind, BlockSourceKind, type Block, type BlockSource } from './dashboard-spec';
import { dashboardStore } from './dashboard-store';

export type Finding = { card: number | null; problem: string };
export type Checked = { ok: boolean; cards: number; findings: Finding[] };

const note = (card: number | null, problem: string): Finding => ({ card, problem });

const sourcesOf = (block: Block): BlockSource[] => ('source' in block ? [block.source] : block.kind === BlockKind.Interactive ? Object.values(block.sources ?? {}) : []);

const secretsOf = (source: BlockSource): string[] => ('secrets' in source && source.secrets ? Object.values(source.secrets).map((entry) => entry.secret) : []);

const pathsOf = (block: Block): string[] => [
  ...sourcesOf(block).flatMap((source) => (source.kind === BlockSourceKind.File ? [source.path] : [])),
  ...(block.kind === BlockKind.Markdown && block.path ? [block.path] : [])
];

const exists = (root: string, path: string) => stat(join(root, path)).then(() => true, () => false);

export async function checkDashboard(root: string, id: string): Promise<Checked> {
  const read = await dashboardStore(root).read(id);
  if (!read.ok) {
    return { ok: false, cards: 0, findings: [note(null, read.problem)] };
  }
  const vars = await projectVars(root);
  const findings: Finding[] = [];
  for (const [at, block] of read.dashboard.blocks.entries()) {
    for (const path of pathsOf(block)) {
      (await exists(root, path)) || findings.push(note(at, `${path} does not exist in the project`));
    }
    for (const name of new Set(sourcesOf(block).flatMap(secretsOf))) {
      vars[name] || findings.push(note(at, `Needs the env variable ${name}. Add its name to .env on this computer, the value stays there`));
    }
    if (block.kind === BlockKind.Interactive && block.js) {
      try {
        new Script(block.js);
      } catch (error) {
        findings.push(note(at, `The script of the card does not run: ${(error as Error).message}`));
      }
    }
  }

  return { ok: findings.length === 0, cards: read.dashboard.blocks.length, findings };
}
