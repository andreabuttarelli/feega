import { ProposalState, type Proposal } from '../host/proposals/proposal';
import { phoneFileName } from './phone-chat';

const MAX_VERSIONS = 2;
const EDITED = /^Edited\s+/;
const COUNTED = /^(\d+ files)$/;

export type Version = { id: string; variant: string; name: string };

export type Choice = { count: number; seen: number | null };

const ORDINALS = ['first', 'second'];

const nameOf = (line: string): string => {
  const subject = line.replace(EDITED, '');

  return COUNTED.test(subject) ? subject : phoneFileName(subject);
};

export const versionsOf = (proposals: Proposal[], route: string): Version[] =>
  proposals
    .filter((one) => one.state === ProposalState.Ready && one.route === route && !one.data)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, MAX_VERSIONS)
    .map((one) => ({ id: one.id, variant: one.variant, name: nameOf(one.line) }));

export const choiceLine = (count: number): string => (count > 1 ? 'Done, two ways. Pick one, or keep yours.' : 'Done. Use it, or keep yours.');

export const chosenLabel = ({ count, seen }: Choice): string => (count > 1 ? `use the ${ORDINALS[seen ?? 0]}` : 'use this');

export const peekLine = (count: number): string => (count > 1 ? 'Two new versions are ready' : 'A new version is ready');
