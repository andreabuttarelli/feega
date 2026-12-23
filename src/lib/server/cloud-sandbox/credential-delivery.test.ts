import { describe, expect, it } from 'vitest';
import { CREDENTIAL_FILE, deliverCredential, refreshCredentials } from './credential-delivery';
import type { SandboxRow } from './ledger-db';

const NOW = 1_800_000_000_000;
const row = (over: Partial<SandboxRow> = {}) => ({ id: 'sbx-1', orgId: 'org-1', createdBy: 'user-1', providerName: 'fs-1', ...over }) as SandboxRow;

function world(withIssuer = true) {
  const writes: { name: string; path: string; text: string }[] = [];
  const runs: string[] = [];
  const deps = {
    provider: {
      write: async (name: string, path: string, bytes: Uint8Array) => void writes.push({ name, path, text: new TextDecoder().decode(bytes) }),
      run: async (_name: string, spec: { args?: string[] }) => (runs.push((spec.args ?? []).join(' ')), { stdout: '', stderr: '', exitCode: 0 })
    },
    credential: withIssuer ? async (given: SandboxRow) => ({ token: `fmc_${given.id}`, expiresAtMs: NOW + 1_200_000 }) : undefined,
    nowMs: () => NOW
  };

  return { deps, writes, runs };
}

describe('deliverCredential', () => {
  it('writes the token and its expiry to the machine file, then makes it private', async () => {
    const { deps, writes, runs } = world();
    await deliverCredential(deps as never, row());

    expect(writes).toEqual([{ name: 'fs-1', path: CREDENTIAL_FILE, text: JSON.stringify({ token: 'fmc_sbx-1', expires_at: Math.floor((NOW + 1_200_000) / 1000) }) }]);
    expect(runs.join('\n')).toContain(`chmod 600 ${CREDENTIAL_FILE}`);
  });

  it('writes nothing while credits are off, when no issuer is set', async () => {
    const { deps, writes } = world(false);
    await deliverCredential(deps as never, row());

    expect(writes).toHaveLength(0);
  });
});

describe('refreshCredentials', () => {
  it('renews the file of every live machine and survives one that fails', async () => {
    const { deps, writes } = world();
    const live = [row({ id: 'a', providerName: 'fs-a' }), row({ id: 'b', providerName: 'fs-b' })];
    let first = true;
    const failing = { ...deps, provider: { ...deps.provider, write: async (name: string, path: string, bytes: Uint8Array) => (first ? ((first = false), Promise.reject(new Error('gone'))) : deps.provider.write(name, path, bytes)) } };

    const renewed = await refreshCredentials(failing as never, live);

    expect(renewed).toBe(1);
    expect(writes.map((write) => write.name)).toEqual(['fs-b']);
  });
});
