import { DEFAULT_FEEGO, FEEGO_SEED, assignLooks, colorFrom, faceFrom, grainSeedOf } from '../../../packages/faces/src';
import type { Roster, TeamAgent, Thread } from '../transport/types';

export type SpeakerLook = { face: string; color: string; shape: string; seed: number };

export type Speaker = { name: string; look: SpeakerLook };

export type Voice = Pick<Thread, 'agent' | 'slug'>;

const LEAD_SLUG = 'designer';
const LEAD_NAME = 'Feego';
const LEAD_NAMES = [LEAD_NAME, 'Designer'];

export const FEEGO: Speaker = { name: LEAD_NAME, look: { ...DEFAULT_FEEGO, seed: FEEGO_SEED } };

const declaredBy = (member: TeamAgent) => {
  const face = faceFrom(member.face);
  const color = colorFrom(member.color);

  return { ...(face && { face }), ...(color && { color }) };
};

const isLead = (member: TeamAgent): boolean => member.slug === LEAD_SLUG && LEAD_NAMES.includes(member.name) && !member.face && !member.color;

export function speakerOf({ agent, slug }: Voice, roster: Roster): Speaker {
  const at = roster.team.findIndex((one) => one.slug === slug);
  const member = roster.team[at];
  if (!member || isLead(member)) {
    return FEEGO;
  }

  const look = { ...assignLooks(roster.team.map((one) => one.slug))[at], ...declaredBy(member) };

  return { name: member.name, look: { ...look, seed: grainSeedOf(slug || agent) } };
}

export const voiceOfCard = (card: { agent: string }, chat: Voice | undefined, roster: Roster): Voice => chat ?? { agent: card.agent, slug: roster.team.find((member) => member.slug === card.agent || member.name === card.agent)?.slug ?? null };
