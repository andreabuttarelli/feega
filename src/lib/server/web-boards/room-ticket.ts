import { createHmac } from 'node:crypto';
import { env } from '$env/dynamic/private';
import { BOARD_PATH, BOARD_SEAT_S, type BoardRole } from '../../../../packages/share-protocol/src/board-room';
import { SID_LENGTH, newSid } from '../../../../packages/share-protocol/src/sid';
import { avatarUrlOf } from '../../../../packages/share-protocol/src/visitor';
import { relayKey } from '$lib/server/cloud/relay-key';
import { Audience, signToken } from '$lib/server/cloud/token';
import type { BoardTicket } from '$lib/web-boards/types';

const DEFAULT_RELAY = 'https://relay.feega.link';
const HTTP_SCHEME = /^http/;
const WS_SCHEME = 'ws';
const MS_PER_SECOND = 1000;

type Seat = { project: string; org: string; board: string; user: string; role: BoardRole; name: string; avatar?: string | null };

const roomOf = (project: string, board: string, secret: string) => newSid(() => createHmac('sha256', secret).update(`board.${project}/${board}`).digest().subarray(0, SID_LENGTH));

export async function roomTicket({ project, org, board, user, role, name, avatar }: Seat, now: Date): Promise<BoardTicket | null> {
  const key = relayKey();
  if (!key) {
    return null;
  }

  const face = avatarUrlOf(avatar);
  const exp = Math.floor(now.getTime() / MS_PER_SECOND) + BOARD_SEAT_S;
  const sid = roomOf(project, board, typeof key === 'string' ? key : key.secret);
  const token = await signToken({ sid, role, sub: user, org, exp, aud: Audience.Board, name, ...(face && { avatar: face }) }, key);

  return { url: `${(env.RELAY_HTTP_URL || DEFAULT_RELAY).replace(HTTP_SCHEME, WS_SCHEME)}${BOARD_PATH}`, token, role };
}
