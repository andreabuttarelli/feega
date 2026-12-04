import { HOST_PEER, type Present, type VisitorRole } from '../../../packages/share-protocol/src/frame';
import { colourOf } from './peers';

export const MAX_AVATARS = 2;

const MAX_INITIALS = 2;

const ROLE_LABEL: Record<VisitorRole, string> = { editor: 'Editor', viewer: 'Viewer' };

export type Avatar = { userId: string; initials: string; colour: string; title: string; selection?: string };

export type Avatars = { shown: Avatar[]; more: number };

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, MAX_INITIALS)
    .map((word) => word[0].toUpperCase())
    .join('') || '?';

const avatarOf = (peer: Present): Avatar => ({ userId: peer.userId, initials: initialsOf(peer.name), colour: colourOf(peer.userId), title: `${peer.name} · ${ROLE_LABEL[peer.role]}`, selection: peer.selection });

export function avatarsOf(peers: Present[]): Avatars {
  const others = [...new Map(peers.filter((peer) => peer.userId !== HOST_PEER).map((peer) => [peer.userId, peer])).values()];

  return { shown: others.slice(0, MAX_AVATARS).map(avatarOf), more: Math.max(0, others.length - MAX_AVATARS) };
}
