import { spawnSync } from 'node:child_process';
import WebSocket from 'ws';
import { afterAll, describe, expect, it } from 'vitest';
import { AdminOp, ADMIN_PATH } from '../../packages/share-protocol/src/admin';
import { Audience } from '../../packages/share-protocol/src/token';
import { newSid } from '../../packages/share-protocol/src/sid';
import { BOOT_MS, HTTP_OK, LOOPBACK, bootRelay, token } from './rig';

const HTTP_GONE = 410;
const IMAGE = process.env.RELAY_E2E_IMAGE;

const hostStatus = (port: number, bearer: string) =>
  new Promise<number>((resolve) => {
    const socket = new WebSocket(`ws://${LOOPBACK}:${port}/host`, { headers: { authorization: `Bearer ${bearer}` } });
    socket.on('open', () => (socket.close(), resolve(101)));
    socket.on('unexpected-response', (_req, res) => resolve(res.statusCode ?? 0));
    socket.on('error', () => undefined);
  });

describe.skipIf(!IMAGE)('the relay container', () => {
  const volume = `feega-e2e-state-${Date.now()}`;

  afterAll(() => void spawnSync('docker', ['volume', 'rm', '-f', volume]));

  it('keeps a revoked host revoked after the container is replaced', async () => {
    const sid = newSid();
    const first = await bootRelay([], volume);
    const bearer = await token(sid, 'host', 'host-1', 'Host');
    expect(await hostStatus(first.port, bearer)).toBe(101);

    const admin = await token(sid, 'host', 'host-1', 'Host', Audience.Admin);
    const revoked = await fetch(`http://${LOOPBACK}:${first.port}${ADMIN_PATH}`, { method: 'POST', headers: { authorization: `Bearer ${admin}`, 'content-type': 'application/json' }, body: JSON.stringify({ op: AdminOp.Revoke }) });
    expect(revoked.status).toBe(HTTP_OK);
    first.stop();

    const second = await bootRelay([], volume);
    expect(await hostStatus(second.port, bearer)).toBe(HTTP_GONE);
    second.stop();
  }, BOOT_MS * 3);
});
