import { assignLooks, homeLookOf, type AvatarLook } from '../../../packages/faces/src';
import { LEAD, QUICK_ASK_SLUG, type AgentDef } from '../agents/agent-def';
import { feegoFace } from './feego-face.svelte';
import { chatOfSeed } from './chat-seed';
import { faceOfChat } from './chat-face';
import { chatFaces } from './chat-faces.svelte';

export const FEEGO_FACE_SEED = 'feego';

export type ShownLook = { face: string; color: string; shape: string };

export function lookBookOf() {
  let personas = $state.raw<Record<string, AvatarLook>>({});
  let agents = $state.raw<Record<string, AvatarLook>>({});

  let ownFace = $state.raw(false);

  const book = (seeds: string[], declared: Partial<AvatarLook>[] = []): Record<string, AvatarLook> => {
    const looks = assignLooks(seeds);

    return Object.fromEntries(seeds.map((seed, at) => [seed, { ...looks[at], ...declared[at] }]).reverse());
  };

  return {
    assignPersonas(seeds: string[]) {
      personas = book(seeds);
    },
    assignAgents(defs: AgentDef[]) {
      ownFace = defs.some((def) => def.slug === QUICK_ASK_SLUG && def.name !== LEAD.name);
      agents = book(defs.map((def) => def.slug), defs.map((def) => ({ ...(def.face && { face: def.face }), ...(def.color && { color: def.color }) })));
    },
    isFeego: (seed: string): boolean => seed === FEEGO_FACE_SEED || (seed === QUICK_ASK_SLUG && !ownFace),
    lookOf(seed: string): ShownLook {
      if (this.isFeego(seed)) {
        return feegoFace.look;
      }
      const chat = chatOfSeed(seed);
      if (chat !== null) {
        return chatFaces.worn(chat) ?? faceOfChat(chatFaces.rows, chat, feegoFace.look);
      }

      return agents[seed] ?? personas[seed] ?? homeLookOf(seed);
    }
  };
}

export const lookBook = lookBookOf();
