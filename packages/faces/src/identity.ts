import { hashOf, lookForChat, type FeegoLook } from './feego';
import { AGENT_NAMES } from './names';

export type Identity = { face: FeegoLook; name: string };
export type ChatSeat = { id: string; title: string; createdAt: number; face?: FeegoLook; name?: string };

function freeName(chat: string, taken: Set<string>): string {
  const start = hashOf(`name:${chat}`) % AGENT_NAMES.length;
  const names = [...AGENT_NAMES.slice(start), ...AGENT_NAMES.slice(0, start)];

  return names.find((name) => !taken.has(name)) ?? names[0]!;
}

export function identitiesOf(seats: ChatSeat[]): Map<string, Identity> {
  const ordered = [...seats].sort((a, b) => a.createdAt - b.createdAt);
  const names = new Set(ordered.flatMap((one) => (one.name ? [one.name] : [])));
  const found = new Map<string, Identity>();

  ordered.forEach((seat) => {
    const face = seat.face ?? lookForChat(seat.id);
    const name = seat.name ?? freeName(seat.id, names);
    names.add(name);
    found.set(seat.id, { face, name });
  });

  return found;
}
