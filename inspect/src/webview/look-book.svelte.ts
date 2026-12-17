import { assignLooks, homeLookOf, type AvatarLook } from '../agents/avatar-look';
import type { AgentDef } from '../agents/agent-def';

export function lookBookOf() {
  let personas = $state.raw<Record<string, AvatarLook>>({});
  let agents = $state.raw<Record<string, AvatarLook>>({});

  const book = (seeds: string[], declared: Partial<AvatarLook>[] = []): Record<string, AvatarLook> => {
    const looks = assignLooks(seeds);

    return Object.fromEntries(seeds.map((seed, at) => [seed, { ...looks[at], ...declared[at] }]).reverse());
  };

  return {
    assignPersonas(seeds: string[]) {
      personas = book(seeds);
    },
    assignAgents(defs: AgentDef[]) {
      agents = book(defs.map((def) => def.slug), defs.map((def) => ({ ...(def.face && { face: def.face }), ...(def.color && { color: def.color }) })));
    },
    lookOf: (seed: string): AvatarLook => agents[seed] ?? personas[seed] ?? homeLookOf(seed)
  };
}

export const lookBook = lookBookOf();
