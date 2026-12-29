import { DEFAULT_FEEGO, FEEGO_SEED, assignLooks, colorFrom, faceFrom, grainSeedOf, homeLookOf } from '../../../packages/faces/src';
import type { Roster, TeamAgent, Thread } from '../transport/types';

export type SpeakerLook = { face: string; color: string; shape: string; seed: number };

export type Speaker = { name: string; look: SpeakerLook };

export type Voice = Pick<Thread, 'agent' | 'slug' | 'persona' | 'face'>;

const LEAD_SLUG = 'designer';
const LEAD_NAME = 'Feego';
const OLD_LEAD_NAME = 'Designer';

export const FEEGO: Speaker = { name: LEAD_NAME, look: { ...DEFAULT_FEEGO, seed: FEEGO_SEED } };

const declaredBy = (member: TeamAgent) => {
  const face = faceFrom(member.face);
  const color = colorFrom(member.color);

  return { ...(face && { face }), ...(color && { color }) };
};

export function speakerOf({ agent, slug, persona, face }: Voice, roster: Roster): Speaker {
  if (persona && face) {
    return { name: persona, look: { ...face, seed: FEEGO_SEED } };
  }

  const seed = slug || agent;
  const at = roster.team.findIndex((member) => member.slug === slug);
  const member = roster.team[at];
  const name = member?.name ?? LEAD_NAME;
  if (seed === LEAD_SLUG && [LEAD_NAME, OLD_LEAD_NAME].includes(member?.name ?? LEAD_NAME) && !member?.face && !member?.color) {
    return FEEGO;
  }

  const look = member ? { ...assignLooks(roster.team.map((one) => one.slug))[at], ...declaredBy(member) } : homeLookOf(seed);

  return { name, look: { ...look, seed: grainSeedOf(seed) } };
}

export const voiceOfCard = (card: { agent: string }, chat: Voice | undefined, roster: Roster): Voice => chat ?? { agent: card.agent, slug: roster.team.find((member) => member.slug === card.agent || member.name === card.agent)?.slug ?? null };
