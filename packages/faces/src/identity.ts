import { FACE_COLORS } from './colors';
import { FEEGO_FACES, lookForChat, type FeegoLook } from './feego';
import { AGENT_NAMES } from './names';
import { SHAPE_IDS } from './shapes';

export type Identity = { face: FeegoLook; name: string };
export type ChatSeat = { id: string; title: string; createdAt: number; face?: FeegoLook; name?: string };

const SEARCH_MAX = SHAPE_IDS.length * FACE_COLORS.length * Object.keys(FEEGO_FACES).length;
const NAME_STEP = 7;

const keyOf = (face: FeegoLook): string => `${face.shape}|${face.color}`;

function freeFace(rank: number, taken: Set<string>): FeegoLook {
  for (let n = rank; n < rank + SEARCH_MAX; n++) {
    const face = lookForChat(`next:${n}`);
    if (!taken.has(keyOf(face))) {
      return face;
    }
  }

  return lookForChat(`next:${rank}`);
}

function freeName(rank: number, taken: Set<string>): string {
  for (let step = 0; step < AGENT_NAMES.length; step++) {
    const name = AGENT_NAMES[(rank * NAME_STEP + step) % AGENT_NAMES.length]!;
    if (!taken.has(name)) {
      return name;
    }
  }

  return AGENT_NAMES[rank % AGENT_NAMES.length]!;
}

export function identitiesOf(seats: ChatSeat[], project: FeegoLook): Map<string, Identity> {
  const ordered = [...seats].sort((a, b) => a.createdAt - b.createdAt);
  const first = ordered.find((one) => one.title);
  const projectHolder = first ?? ordered[0];
  const faces = new Set([keyOf(project), ...ordered.flatMap((one) => (one.face ? [keyOf(one.face)] : []))]);
  const names = new Set(ordered.flatMap((one) => (one.name ? [one.name] : [])));
  const found = new Map<string, Identity>();

  ordered.forEach((seat, rank) => {
    const own = seat.id === projectHolder?.id && !ordered.some((one) => one.face && keyOf(one.face) === keyOf(project));
    const face = seat.face ?? (own ? project : seat.title ? lookForChat(seat.id) : freeFace(rank, faces));
    const name = seat.name ?? freeName(rank, names);
    faces.add(keyOf(face));
    names.add(name);
    found.set(seat.id, { face, name });
  });

  return found;
}
