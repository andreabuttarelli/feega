import { describe, expect, it } from 'vitest';
import { CREDENTIAL_FILE, deliverCredential, refreshCredentials } from './credential-delivery';
import type { SandboxRow } from './ledger-db';
import type { MachineProjectRow, MachineProjects } from './machine-projects';
import { pathsOf, placeOf } from './places';
import { SandboxState } from './states';

const NOW = 1_800_000_000_000;
const PROJ_A = '33333333-3333-4333-8333-333333333333';
const PROJ_B = '44444444-4444-4444-8444-444444444444';
const PROJ_STOPPED = '55555555-5555-4555-8555-555555555555';
const PROJ_DELETED = '66666666-6666-4666-8666-666666666666';
const row = (over: Partial<SandboxRow> = {}) => ({ id: 'sbx-1', orgId: 'org-1', projectId: 'own-1', createdBy: 'user-1', providerName: 'fs-1', ...over }) as SandboxRow;

function world(withIssuer = true) {
  const writes: { name: string; path: string; text: string }[] = [];
  const runs: string[] = [];
  const deps = {
    provider: {
      write: async (name: string, path: string, bytes: Uint8Array) => void writes.push({ name, path, text: new TextDecoder().decode(bytes) }),
      run: async (_name: string, spec: { args?: string[] }) => (runs.push((spec.args ?? []).join(' ')), { stdout: '', stderr: '', exitCode: 0 })
    },
    credential: withIssuer
      ? async (given: SandboxRow, projectId?: string) => ({ token: projectId ? `fmc_${given.id}_${projectId}` : `fmc_${given.id}`, expiresAtMs: NOW + 1_200_000 })
      : undefined,
    nowMs: () => NOW
  };

  return { deps, writes, runs };
}

function fakeProjects(rows: MachineProjectRow[]): MachineProjects {
  return {
    find: async (sandboxId, projectId) => rows.find((one) => one.sandboxId === sandboxId && one.projectId === projectId) ?? null,
    list: async (sandboxId) => rows.filter((one) => one.sandboxId === sandboxId),
    byProject: async (projectId) => rows.filter((one) => one.projectId === projectId),
    sharesOf: async () => [],
    claim: async () => null,
    move: async () => null
  };
}

const hostedRow = (sandboxId: string, projectId: string, port: number, state: SandboxState): MachineProjectRow => ({
  id: `mp-${projectId}`,
  sandboxId,
  projectId,
  orgId: 'org-1',
  state,
  failedStage: null,
  baseSha: 'abc123',
  headSha: null,
  appDir: null,
  shareSessionId: null,
  port,
  createdBy: 'user-1',
  createdAtMs: NOW,
  startedAtMs: NOW,
  stoppedAtMs: null,
  lastActivityAtMs: NOW
});

describe('deliverCredential', () => {
  it('writes the token and its expiry to the machine file, then makes it private', async () => {
    const { deps, writes, runs } = world();
    await deliverCredential(deps as never, row());

    expect(writes).toEqual([{ name: 'fs-1', path: CREDENTIAL_FILE, text: JSON.stringify({ token: 'fmc_sbx-1', expires_at: Math.floor((NOW + 1_200_000) / 1000) }) }]);
    expect(runs.join('\n')).toContain(`chmod 600 ${CREDENTIAL_FILE}`);
  });

  it('writes a hosted project credential to that project place', async () => {
    const { deps, writes, runs } = world();
    const place = placeOf(PROJ_A, 4702);
    const file = pathsOf(place).credential;
    await deliverCredential(deps as never, row(), { projectId: PROJ_A, place });

    expect(writes).toEqual([{ name: 'fs-1', path: file, text: JSON.stringify({ token: `fmc_sbx-1_${PROJ_A}`, expires_at: Math.floor((NOW + 1_200_000) / 1000) }) }]);
    expect(runs.join('\n')).toContain(`chmod 600 ${file}`);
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

  it('renews the machine own file and each active neighbour at its own place and survives one failure', async () => {
    const { deps, writes } = world();
    const placeA = placeOf(PROJ_A, 4702);
    const placeB = placeOf(PROJ_B, 4703);
    const withNeighbours = {
      ...deps,
      machineProjects: fakeProjects([
        hostedRow('sbx-1', PROJ_A, 4702, SandboxState.Running),
        hostedRow('sbx-1', PROJ_B, 4703, SandboxState.Starting),
        hostedRow('sbx-1', PROJ_STOPPED, 4704, SandboxState.Stopped),
        hostedRow('sbx-1', PROJ_DELETED, 4705, SandboxState.Deleted)
      ]),
      repoOf: async () => Promise.reject(new Error('project missing')),
      provider: {
        ...deps.provider,
        write: async (name: string, path: string, bytes: Uint8Array) => {
          if (path === pathsOf(placeA).credential) {
            throw new Error('disk gone');
          }
          await deps.provider.write(name, path, bytes);
        }
      }
    };

    const renewed = await refreshCredentials(withNeighbours as never, [row()]);

    expect(renewed).toBe(2);
    expect(writes.map((write) => write.path)).toEqual([CREDENTIAL_FILE, pathsOf(placeB).credential]);
    expect(JSON.parse(writes[0].text).token).toBe('fmc_sbx-1');
    expect(JSON.parse(writes[1].text).token).toBe(`fmc_sbx-1_${PROJ_B}`);
  });
});
