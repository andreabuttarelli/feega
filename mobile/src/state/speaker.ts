import { DEFAULT_FEEGO, FEEGO_SEED, assignLooks, colorFrom, faceFrom, grainSeedOf, homeLookOf } from '../../../packages/faces/src';
import type { Roster, TeamAgent, Thread } from '../transport/types';

export type SpeakerLook = { face: string; color: string; shape: string; seed: number };

export type Speaker = { name: string; look: SpeakerLook };

export type Voice = Pick<Thread, 'agent' | 'slug' | 'persona' | 'face'>;

const LEAD_SLUG = 'designer';
const LEAD_NAME = 'Agent';
const OLD_LEAD_NAMES = ['Feego', 'Designer'];
const NEW_CHAT_NAME = 'New chat';

export const FEEGO: Speaker = { name: LEAD_NAME, look: { ...DEFAULT_FEEGO, seed: FEEGO_SEED } };
export const NEW_CHAT: Speaker = { name: NEW_CHAT_NAME, look: FEEGO.look };

export const givenName = (speaker: Speaker | undefined): string | undefined => (!speaker || speaker.name === LEAD_NAME || speaker === NEW_CHAT ? undefined : speaker.name);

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
  const raw = member?.name ?? LEAD_NAME;
  const oldLead = seed === LEAD_SLUG && OLD_LEAD_NAMES.includes(raw);
  const name = oldLead ? LEAD_NAME : raw;
  if (oldLead && !member?.face && !member?.color) {
    return FEEGO;
  }

  const look = member ? { ...assignLooks(roster.team.map((one) => one.slug))[at], ...declaredBy(member) } : homeLookOf(seed);

  return { name, look: { ...look, seed: grainSeedOf(seed) } };
}

export const voiceOfCard = (card: { agent: string }, chat: Voice | undefined, roster: Roster): Voice => chat ?? { agent: card.agent, slug: roster.team.find((member) => member.slug === card.agent || member.name === card.agent)?.slug ?? null };
