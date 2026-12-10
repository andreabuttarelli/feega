export type Peer = { userId: string; name: string; avatar?: string; selection?: string | null };
export type Room = { self: string; peers: Peer[] };

const SOURCE_TEXT = /^(?:.*\/)?([^/]+):(\d+):\d+$/;

export const selectionOf = (at: { file: string; line: number; col: number } | null | undefined) => (at ? `${at.file}:${at.line}:${at.col}` : null);

export const othersOf = (room: Room) => room.peers.filter((peer) => peer.userId !== room.self);

function lineOf(peer: Peer) {
  const match = peer.selection?.match(SOURCE_TEXT);
  return match ? `${peer.name} is editing ${match[1]}:${match[2]}` : `${peer.name} is here`;
}

export const editingOf = (room: Room) => othersOf(room).map(lineOf);
