import { afterEach, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { listen } from '../../test/fixtures/auth-apps/apps';
import { SHARE_LANE } from './feega-server';
import { devProxy } from './dev-proxy';

const POLICY = "script-src 'nonce-abc'; frame-ancestors 'none'";
const open: Array<{ close: () => void }> = [];

afterEach(() => open.splice(0).forEach((s) => s.close()));

function strictApp(): Server {
  return createServer((_req, res) => res.writeHead(200, { 'content-type': 'text/html', 'content-security-policy': POLICY, 'x-frame-options': 'DENY' }).end('<html><head></head><body>hi</body></html>'));
}

async function pageOf(headers: Record<string, string>) {
  const app = strictApp();
  open.push(app);
  const proxy = await devProxy(await listen(app), tmpdir());
  open.push(proxy);

  return fetch(`${new URL(proxy.url).origin}/`, { headers });
}

describe('devProxy and the policy of the app', () => {
  it('keeps the policy for a remote visitor, without blocking the bridge or the frame', async () => {
    const page = await pageOf({ [SHARE_LANE]: '1' });

    expect(page.headers.get('content-security-policy')).toBe("script-src 'nonce-abc' 'self'");
    expect(page.headers.get('x-frame-options')).toBeNull();
  });

  it('drops the policy for the host', async () => {
    const page = await pageOf({});

    expect(page.headers.get('content-security-policy')).toBeNull();
  });
});
