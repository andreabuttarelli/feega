import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { plainName } from '../plain-name';
import { parseProposal, proposalFile, serializeProposal, type Proposal } from './proposal';

export const PROPOSALS_DIR = join('.feega', 'proposals');

export async function saveProposal(root: string, proposal: Proposal): Promise<void> {
  await mkdir(join(root, PROPOSALS_DIR), { recursive: true });
  await writeFile(join(root, PROPOSALS_DIR, proposalFile(plainName(proposal.id))), serializeProposal(proposal));
}

export async function listProposals(root: string): Promise<Proposal[]> {
  const names = await readdir(join(root, PROPOSALS_DIR)).catch(() => [] as string[]);
  const found: Proposal[] = [];

  for (const name of names.filter((n) => n.endsWith('.json')).sort()) {
    const proposal = parseProposal(await readFile(join(root, PROPOSALS_DIR, name), 'utf8').catch(() => ''));
    if (proposal) {
      found.push(proposal);
    }
  }

  return found.sort((a, b) => a.at.localeCompare(b.at));
}
