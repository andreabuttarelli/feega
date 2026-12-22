import { Home, type ProjectRow } from '../projects';
import { ProposalState, type Proposal, type Thread } from '../transport/types';

export type Machine = { label: string; online: boolean };

export type ProjectCard = { id: string; name: string; framework: string | null; time: string; working: number; waiting: number; thumb: string | null; where: string };

const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

export function statusLine({ working, waiting }: { working: number; waiting: number }): string {
  const parts = [working > 0 ? `${plural(working, 'agent', 'agents')} working` : '', waiting > 0 ? `${plural(waiting, 'swipe', 'swipes')} waiting` : ''].filter(Boolean);

  return parts.length > 0 ? parts.join(' · ') : 'Quiet';
}

const whereOf = (home: Home, machine: Machine | null): string => {
  if (home === Home.Cloud) {
    return 'Feega Cloud';
  }

  return machine ? `${machine.label} · ${machine.online ? 'on' : 'off'}` : 'Your computer';
};

export function cardOfProject(row: ProjectRow, threads: Thread[], proposals: Proposal[], machine: Machine | null): ProjectCard {
  const mine = proposals.filter((proposal) => proposal.project === row.name);

  return {
    id: row.id,
    name: row.name,
    framework: row.framework,
    time: row.activity,
    working: threads.filter((thread) => thread.project === row.name && thread.running).length,
    waiting: mine.filter((proposal) => proposal.state === ProposalState.Ready).length,
    thumb: mine.find((proposal) => proposal.afterUrl !== '')?.afterUrl ?? null,
    where: whereOf(row.where, machine)
  };
}
