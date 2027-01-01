import { describe, expect, it } from 'vitest';
import { LEGACY_PLACE, pathsOf, placeOf, type Place } from './places';
import {
  CopyKind,
  FilesWait,
  OpenKind,
  appFileProbe,
  appProbe,
  assignOrFallbackScript,
  bootstrapScript,
  busyProbe,
  changesProbe,
  clearRebuildMark,
  filesGuard,
  filesProbe,
  holdsWorkProbe,
  hostEnv,
  hostRestart,
  hostScript,
  lastRunWipe,
  lockfilesMadeScript,
  machineMadeScript,
  openingProbe,
  rebuildMarkProbe,
  recordScript,
  rejoinScript,
  reopenQuickScript,
  restoreScript,
  seedEnv,
  sleptRunWipe,
  stageProbe,
  unpackPrivate,
  usualScript,
  waitingHostScript,
  waitingProbeScript,
  wakeProbe
} from './bootstrap';
import { settleWatcher } from './settle-watcher';
import { deltaScript, reinstallScript, treeUpdateScript, updateScript } from './update-in-place';
import { treeScript, type Saving } from './autosave';
import { carriedProbe, holdsPrivate, privateOf } from './machine-private';
import { copyOut, memoryCopies } from './copy';
import { deliverCredential } from './credential-delivery';
import { collectChanges, Few } from './collect';
import { filesFetched } from './files-fetched';
import { diskOf, noteClean, takeDisk } from './disk-take';
import type { SandboxRow } from './ledger-db';

const PROJECT_A = '11111111-1111-4111-8111-111111111111';
const PROJECT_B = '22222222-2222-4222-8222-222222222222';
const PLACE_A = placeOf(PROJECT_A, 4702);
const PLACE_B = placeOf(PROJECT_B, 4703);
const LEGACY_PATHS = Object.values(pathsOf(LEGACY_PLACE));

function assertNoLegacyPaths(text: string): void {
  for (const legacyPath of LEGACY_PATHS) {
    expect(text).not.toContain(legacyPath);
  }
}

describe('places', () => {
  it('validates project id and port', () => {
    expect(placeOf(PROJECT_A, 4701)).toEqual({ root: `/vercel/projects/${PROJECT_A}`, port: 4701 });
    expect(placeOf(PROJECT_A, 4799)).toEqual({ root: `/vercel/projects/${PROJECT_A}`, port: 4799 });
    expect(() => placeOf('not-a-uuid', 4702)).toThrow();
    expect(() => placeOf(PROJECT_A, 4700)).toThrow();
    expect(() => placeOf(PROJECT_A, 4800)).toThrow();
    expect(() => placeOf(PROJECT_A, 4702.5)).toThrow();
  });

  it('gives two projects disjoint path values', () => {
    const a = new Set(Object.values(pathsOf(PLACE_A)));
    const b = new Set(Object.values(pathsOf(PLACE_B)));

    for (const value of a) {
      expect(b.has(value)).toBe(false);
    }
  });

  it('threads place through bootstrap builders', () => {
    const boot = { repo: 'org/repo', sha: 'abcdef1', hostPackage: 'feega@1.0.0', restore: { link: 'https://example.com/copy.tgz', old: { sha: '1234567', archive: null } } };
    const builders: [string, () => string, () => string][] = [
      ['appFileProbe', () => appFileProbe(), () => appFileProbe(LEGACY_PLACE)],
      ['hostScript', () => hostScript('web', 'web', FilesWait.Mark), () => hostScript('web', 'web', FilesWait.Mark, LEGACY_PLACE)],
      ['lastRunWipe', () => lastRunWipe(), () => lastRunWipe(LEGACY_PLACE)],
      ['sleptRunWipe', () => sleptRunWipe(), () => sleptRunWipe(LEGACY_PLACE)],
      ['rejoinScript', () => rejoinScript(), () => rejoinScript(LEGACY_PLACE)],
      ['hostRestart', () => hostRestart('web', 'web'), () => hostRestart('web', 'web', LEGACY_PLACE)],
      ['seedEnv', () => seedEnv(), () => seedEnv(LEGACY_PLACE)],
      ['unpackPrivate', () => unpackPrivate(), () => unpackPrivate(LEGACY_PLACE)],
      ['restoreScript-tree', () => restoreScript('https://example.com/a.tgz', 'true', CopyKind.Tree), () => restoreScript('https://example.com/a.tgz', 'true', CopyKind.Tree, LEGACY_PLACE)],
      ['restoreScript-delta', () => restoreScript('https://example.com/a.json.gz', null, CopyKind.Delta), () => restoreScript('https://example.com/a.json.gz', null, CopyKind.Delta, LEGACY_PLACE)],
      ['waitingHostScript', () => waitingHostScript('feega@1.0.0'), () => waitingHostScript('feega@1.0.0', LEGACY_PLACE)],
      ['waitingProbeScript', () => waitingProbeScript(), () => waitingProbeScript(LEGACY_PLACE)],
      ['assignOrFallbackScript', () => assignOrFallbackScript('feega@1.0.0', 'web', 'web'), () => assignOrFallbackScript('feega@1.0.0', 'web', 'web', LEGACY_PLACE)],
      ['bootstrapScript', () => bootstrapScript(boot), () => bootstrapScript(boot, LEGACY_PLACE)],
      ['bootstrapScript-spare', () => bootstrapScript({ ...boot, useSpare: true }), () => bootstrapScript({ ...boot, useSpare: true }, LEGACY_PLACE)],
      ['appProbe', () => appProbe(), () => appProbe(LEGACY_PLACE)],
      ['stageProbe', () => stageProbe(), () => stageProbe(LEGACY_PLACE)],
      ['busyProbe', () => busyProbe(), () => busyProbe(LEGACY_PLACE)],
      ['filesGuard', () => filesGuard(), () => filesGuard(LEGACY_PLACE)],
      ['filesProbe', () => filesProbe(), () => filesProbe(LEGACY_PLACE)],
      ['holdsWorkProbe', () => holdsWorkProbe(), () => holdsWorkProbe(LEGACY_PLACE)],
      ['changesProbe', () => changesProbe(), () => changesProbe(LEGACY_PLACE)],
      ['machineMadeScript', () => machineMadeScript(), () => machineMadeScript(LEGACY_PLACE)],
      ['recordScript', () => recordScript(OpenKind.First), () => recordScript(OpenKind.First, LEGACY_PLACE)],
      ['usualScript', () => usualScript(OpenKind.Reopen), () => usualScript(OpenKind.Reopen, LEGACY_PLACE)],
      ['openingProbe', () => openingProbe(), () => openingProbe(LEGACY_PLACE)],
      ['lockfilesMadeScript', () => lockfilesMadeScript(), () => lockfilesMadeScript(LEGACY_PLACE)],
      ['wakeProbe', () => wakeProbe(), () => wakeProbe(LEGACY_PLACE)],
      ['rebuildMarkProbe', () => rebuildMarkProbe(), () => rebuildMarkProbe(LEGACY_PLACE)],
      ['clearRebuildMark', () => clearRebuildMark(), () => clearRebuildMark(LEGACY_PLACE)],
      ['reopenQuickScript', () => reopenQuickScript({ slept: true, hostPackage: 'feega@1.0.0' }), () => reopenQuickScript({ slept: true, hostPackage: 'feega@1.0.0' }, LEGACY_PLACE)]
    ];

    for (const [, def, leg] of builders) {
      expect(def()).toBe(leg());
    }

    const projectOutputs = [
      appFileProbe(PLACE_A),
      hostScript('web', 'web', FilesWait.Mark, PLACE_A),
      lastRunWipe(PLACE_A),
      sleptRunWipe(PLACE_A),
      rejoinScript(PLACE_A),
      hostRestart('web', 'web', PLACE_A),
      seedEnv(PLACE_A),
      unpackPrivate(PLACE_A),
      restoreScript('https://example.com/a.tgz', 'true', CopyKind.Tree, PLACE_A),
      restoreScript('https://example.com/a.json.gz', null, CopyKind.Delta, PLACE_A),
      waitingHostScript('feega@1.0.0', PLACE_A),
      waitingProbeScript(PLACE_A),
      assignOrFallbackScript('feega@1.0.0', 'web', 'web', PLACE_A),
      bootstrapScript(boot, PLACE_A),
      bootstrapScript({ ...boot, useSpare: true }, PLACE_A),
      appProbe(PLACE_A),
      stageProbe(PLACE_A),
      busyProbe(PLACE_A),
      filesGuard(PLACE_A),
      filesProbe(PLACE_A),
      holdsWorkProbe(PLACE_A),
      changesProbe(PLACE_A),
      machineMadeScript(PLACE_A),
      recordScript(OpenKind.First, PLACE_A),
      usualScript(OpenKind.Reopen, PLACE_A),
      openingProbe(PLACE_A),
      lockfilesMadeScript(PLACE_A),
      wakeProbe(PLACE_A),
      rebuildMarkProbe(PLACE_A),
      clearRebuildMark(PLACE_A),
      reopenQuickScript({ slept: true, hostPackage: 'feega@1.0.0' }, PLACE_A)
    ];

    for (const output of projectOutputs) {
      assertNoLegacyPaths(output);
    }

    const share = { sid: 's', hostToken: 't', url: 'https://example.com', expiresAt: '2027-01-01T00:00:00Z', project: PROJECT_A };
    expect(hostEnv(share)).toEqual(hostEnv(share, LEGACY_PLACE));
    assertNoLegacyPaths(hostEnv(share, PLACE_A).FEEGA_MACHINE_CREDENTIAL);
  });

  it('threads place through settle, update, autosave and carriedProbe', () => {
    const timing = { pollSeconds: 3, quietSeconds: 5 };
    expect(settleWatcher('https://example.com', timing)).toBe(settleWatcher('https://example.com', timing, LEGACY_PLACE));
    assertNoLegacyPaths(settleWatcher('https://example.com', timing, PLACE_A));

    expect(deltaScript({ fetchDelta: 'true' })).toBe(deltaScript({ fetchDelta: 'true' }, LEGACY_PLACE));
    assertNoLegacyPaths(deltaScript({ fetchDelta: 'true' }, PLACE_A));

    expect(treeUpdateScript({ fetchNew: 'true' })).toBe(treeUpdateScript({ fetchNew: 'true' }, LEGACY_PLACE));
    assertNoLegacyPaths(treeUpdateScript({ fetchNew: 'true' }, PLACE_A));

    expect(updateScript({ fetchOld: 'true', fetchNew: 'true' })).toBe(updateScript({ fetchOld: 'true', fetchNew: 'true' }, LEGACY_PLACE));
    assertNoLegacyPaths(updateScript({ fetchOld: 'true', fetchNew: 'true' }, PLACE_A));

    expect(reinstallScript(['.'])).toBe(reinstallScript(['.'], LEGACY_PLACE));
    assertNoLegacyPaths(reinstallScript(['.'], PLACE_A));

    expect(treeScript()).toBe(treeScript(undefined, LEGACY_PLACE));
    assertNoLegacyPaths(treeScript(undefined, PLACE_A));

    expect(carriedProbe()).toBe(carriedProbe(LEGACY_PLACE));
    assertNoLegacyPaths(carriedProbe(PLACE_A));
  });

  it('makes the folder of a project before anything is written in it', () => {
    const boot = bootstrapScript({ repo: 'org/repo', sha: 'abcdef1', hostPackage: 'feega@1.0.0' }, PLACE_A);
    const watcher = settleWatcher('https://oh.feega.app', undefined, PLACE_A);

    for (const script of [boot, watcher]) {
      expect(script.indexOf(`mkdir -p ${PLACE_A.root}`)).toBeGreaterThanOrEqual(0);
      expect(script.indexOf(`mkdir -p ${PLACE_A.root}`)).toBeLessThan(script.indexOf(`> ${PLACE_A.root}`));
    }
  });

  it('threads place through runner helpers', async () => {
    const record = async (fn: (run: (script: string) => Promise<string>) => Promise<unknown>, reply = '0') => {
      const seen: string[] = [];
      await fn(async (script) => {
        seen.push(script);
        return reply;
      });
      return seen.join('\n');
    };

    const privDef = await record((run) => holdsPrivate(run));
    const privLeg = await record((run) => holdsPrivate(run, LEGACY_PLACE));
    expect(privDef).toBe(privLeg);
    assertNoLegacyPaths(await record((run) => holdsPrivate(run, PLACE_A)));

    const privOfDef = await record((run) => privateOf(run));
    const privOfLeg = await record((run) => privateOf(run, LEGACY_PLACE));
    expect(privOfDef).toBe(privOfLeg);
    assertNoLegacyPaths(await record((run) => privateOf(run, PLACE_A)));

    const copyDef = await record((run) => copyOut({ run, store: memoryCopies(), orgId: 'o', projectId: PROJECT_A, nowMs: 1 }));
    const copyLeg = await record((run) => copyOut({ run, store: memoryCopies(), orgId: 'o', projectId: PROJECT_A, nowMs: 1 }, LEGACY_PLACE));
    expect(copyDef).toBe(copyLeg);
    const copyOwn = await record((run) => copyOut({ run, store: memoryCopies(), orgId: 'o', projectId: PROJECT_A, nowMs: 1 }, PLACE_A));
    assertNoLegacyPaths(copyOwn);
    expect(copyOwn).not.toContain('/tmp/');

    const colDef = await record((run) => collectChanges(run, [], Few.Doubted), '');
    const colLeg = await record((run) => collectChanges(run, [], Few.Doubted, LEGACY_PLACE), '');
    expect(colDef).toBe(colLeg);
    assertNoLegacyPaths(await record((run) => collectChanges(run, [], Few.Doubted, PLACE_A), ''));

    const fetchedSeen = async (place?: typeof PLACE_A) => {
      const seen: string[] = [];
      const provider = { run: async (_name: string, cmd: { cmd: string; args?: string[] }) => { seen.push((cmd.args ?? []).join(' ')); return { exitCode: 0, stdout: '', stderr: '' }; } };
      await filesFetched(provider, 'sbx', place);
      return seen.join('\n');
    };
    expect(await fetchedSeen()).toBe(await fetchedSeen(LEGACY_PLACE));
    assertNoLegacyPaths(await fetchedSeen(PLACE_A));

    const credSeen = async (place?: typeof PLACE_A) => {
      const seen: string[] = [];
      const provider = {
        write: async (_name: string, path: string) => { seen.push(path); },
        run: async (_name: string, cmd: { cmd: string; args?: string[] }) => { seen.push((cmd.args ?? []).join(' ')); return { exitCode: 0, stdout: '', stderr: '' }; }
      } as unknown as Parameters<typeof deliverCredential>[0]['provider'];
      const row = { providerName: 'sbx' } as SandboxRow;
      await deliverCredential({ provider, credential: async () => ({ token: 'tok', expiresAtMs: 1000 }) }, row, place ? { projectId: PROJECT_A, place } : undefined);
      return seen.join('\n');
    };
    expect(await credSeen()).toBe(await credSeen(LEGACY_PLACE));
    assertNoLegacyPaths(await credSeen(PLACE_A));

    const at = (row: SandboxRow, place: Place): Saving => ({ row, projectId: PROJECT_A, repo: row.repo, baseSha: row.baseSha, place });
    const diskSeen = async (fn: (deps: Parameters<typeof diskOf>[0], row: SandboxRow) => Promise<unknown>) => {
      const seen: string[] = [];
      const provider = {
        view: async () => ({ state: 'running' }),
        start: async () => {},
        stop: async () => {},
        run: async (_name: string, cmd: { cmd: string; args?: string[] }) => { seen.push((cmd.args ?? []).join(' ')); return { exitCode: 0, stdout: '0', stderr: '' }; }
      } as unknown as Parameters<typeof diskOf>[0]['provider'];
      const deps = { provider, github: async () => null, nowMs: () => 0 } as unknown as Parameters<typeof diskOf>[0];
      const row = { providerName: 'sbx', repo: 'org/repo', orgId: 'o', projectId: PROJECT_A, baseSha: null } as unknown as SandboxRow;
      await fn(deps, row);
      return seen.join('\n');
    };

    expect(await diskSeen((d, r) => diskOf(d, r, 'sbx'))).toBe(await diskSeen((d, r) => diskOf(d, at(r, LEGACY_PLACE), 'sbx')));
    assertNoLegacyPaths(await diskSeen((d, r) => diskOf(d, at(r, PLACE_A), 'sbx')));

    expect(await diskSeen((d, r) => takeDisk(d, r))).toBe(await diskSeen((d, r) => takeDisk(d, at(r, LEGACY_PLACE))));
    assertNoLegacyPaths(await diskSeen((d, r) => takeDisk(d, at(r, PLACE_A))));

    expect(await diskSeen((d, r) => noteClean(d, r))).toBe(await diskSeen((d, r) => noteClean(d, at(r, LEGACY_PLACE))));
    assertNoLegacyPaths(await diskSeen((d, r) => noteClean(d, at(r, PLACE_A))));
  });
});
