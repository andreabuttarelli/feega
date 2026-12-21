import { describe, expect, it } from 'vitest';
import { filesOf } from './run-files';

const UNIX_SOCKET_LIMIT = 103;
const LONG_DIR = `/private/var/folders/hp/qbrp95ss0fx1wbvfy6t_rd580000gn/T/${'a'.repeat(40)}/runs`;
const CHAT = '3f0c2c5e-8f64-4d57-9a9b-0b6f2a1c7d11';

describe('filesOf', () => {
  it('keeps the socket inside a short runs folder', () => {
    expect(filesOf('/home/ana/.feega/runs', 'c1', 'linux').socket).toBe('/home/ana/.feega/runs/c1.sock');
  });

  it('moves the socket to a short path when the runs folder is long', () => {
    const { socket } = filesOf(LONG_DIR, CHAT, 'darwin');

    expect(socket.length).toBeLessThanOrEqual(UNIX_SOCKET_LIMIT);
  });

  it('gives each chat and each folder its own short socket, the same every time', () => {
    const once = filesOf(LONG_DIR, CHAT, 'darwin').socket;

    expect(filesOf(LONG_DIR, CHAT, 'darwin').socket).toBe(once);
    expect(filesOf(LONG_DIR, `${CHAT}x`, 'darwin').socket).not.toBe(once);
    expect(filesOf(`${LONG_DIR}2`, CHAT, 'darwin').socket).not.toBe(once);
  });
});
