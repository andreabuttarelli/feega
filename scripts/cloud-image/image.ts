import { agent37Provider, Agent37Region, type Http } from '../../src/lib/server/cloud-sandbox/agent37-provider';
import { opencodeCheck } from '../../src/lib/server/cloud-sandbox/bootstrap';
import { AGENT37_BASE_TEMPLATE } from '../../src/lib/server/cloud-sandbox/limits';
import { networkPolicyOf } from '../../src/lib/server/cloud-sandbox/policy';
import { RunState, type SandboxProvider } from '../../src/lib/server/cloud-sandbox/provider';
import { type Meter } from './budget';
import { type Guard } from './guard';
import * as recipe from './recipe';
import { type Release } from './release';
import { type Agent37Api, type Template } from './templates';

const PREFIX = 'zz-hosttpl';
const REMOVE_TRIES = 3;
const CLEANUP_CALL_MS = 60_000;
const MACHINE_TIMEOUT_MS = 15 * 60_000;
const POLL_MS = 5_000;
const BOOT_TRIES = 24;
const SAVE_TRIES = 72;
const ERROR_LINES = 8;

enum Role {
  Build = 'build',
  Check = 'check'
}

export type Ports = {
  api: Agent37Api;
  http: Http;
  key: string;
  region: Agent37Region;
  nowMs: () => number;
  sleep: (ms: number) => Promise<void>;
  log: (line: string) => void;
  guard: Guard;
  meter: Meter;
  runId: string;
};

export type Image = { template: string; version: string; release: Release };

export const templateOf = (version: string): string => `feega-base-${version.replaceAll('.', '-')}`;

export const checkedMark = (sha256: string): string => `feega checked sha256:${sha256}`;

const uncheckedMark = (runId: string): string => `feega unchecked ${runId}`;

export const machineNames = (runId: string): string[] => Object.values(Role).map((role) => `${PREFIX}-${role}-${runId}`);

const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

async function bounded<T>(work: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('no answer')), CLEANUP_CALL_MS);
  });

  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

type Machine = { name: string; provider: SandboxProvider; created: Promise<unknown> };

export function imageBuilder(ports: Ports, image: Image) {
  const { api, guard, meter, log } = ports;
  const tarball = recipe.tarballOf(image.version);
  const machines: Machine[] = [];
  const leftovers: string[] = [];
  let snapshotting: Promise<unknown> | null = null;
  let marking: Promise<unknown> | null = null;
  let checked = false;

  const providerOf = (template: string) => agent37Provider({ http: ports.http, key: ports.key, region: ports.region, nowMs: ports.nowMs, template });

  async function boot(role: Role, template: string): Promise<Machine & { id: string }> {
    guard.allowMachine();
    const name = `${PREFIX}-${role}-${ports.runId}`;
    const provider = providerOf(template);
    log(`creating ${name} from ${template}`);
    meter.start(name);
    const created = provider.create({ name, tags: { app: PREFIX }, timeoutMs: MACHINE_TIMEOUT_MS, networkPolicy: networkPolicyOf({ github: null }) });
    const machine = { name, provider, created };
    machines.push(machine);
    await guard.step(() => created);

    for (let attempt = 0; attempt < BOOT_TRIES; attempt++) {
      const view = await guard.step(() => provider.view(name));
      if (view.state === RunState.Running && view.sessionId) {
        return { ...machine, id: view.sessionId };
      }
      await guard.step(() => ports.sleep(POLL_MS));
    }

    throw new Error(`${name} never started running`);
  }

  async function sh({ name, provider }: Machine, label: string, script: string): Promise<string> {
    log(label);
    const done = await guard.step(() => provider.run(name, { cmd: 'bash', args: ['-c', script] }));
    if (done.exitCode !== 0) {
      throw new Error(`${label} exited ${done.exitCode}: ${(done.stderr || done.stdout).trim().split('\n').slice(-ERROR_LINES).join('\n')}`);
    }

    return done.stdout;
  }

  async function verifyHash(machine: Machine): Promise<void> {
    const out = await sh(machine, 'checking the tarball hash', recipe.hashScript(tarball));
    if (!out.startsWith(`${image.release.sha256} `)) {
      throw new Error(`the tarball in ${machine.name} has the wrong sha256`);
    }
  }

  async function prepare(machine: Machine & { id: string }): Promise<void> {
    log('root steps');
    const root = await guard.step(() => api.asRoot(machine.id, recipe.ROOT_SETUP));
    if (root.exit_code !== 0) {
      throw new Error(`root steps exited ${root.exit_code}: ${root.stderr ?? ''}`);
    }
    log('uploading the tarball');
    await guard.step(() => machine.provider.write(machine.name, tarball, image.release.bytes));
    await verifyHash(machine);
    await sh(machine, 'installing the host and the adapter', recipe.installScript(tarball));
  }

  async function ready(): Promise<Template> {
    for (let attempt = 0; attempt < SAVE_TRIES; attempt++) {
      const found = await guard.step(() => api.template(image.template));
      if (found?.status === 'failed') {
        throw new Error(`snapshot of ${image.template} failed`);
      }
      if (found && found.status !== 'saving') {
        return found;
      }
      await guard.step(() => ports.sleep(POLL_MS));
    }

    throw new Error(`snapshot of ${image.template} never became ready`);
  }

  async function snapshot(id: string): Promise<void> {
    log(`snapshot ${image.template}`);
    await guard.step(() => {
      const taken = api.snapshot(id, image.template, uncheckedMark(ports.runId));
      snapshotting = taken;

      return taken;
    });
    const found = await ready();
    if (found.revision !== 1) {
      throw new Error(`${image.template} already had a revision: another run made it`);
    }
  }

  async function startHost(machine: Machine): Promise<void> {
    log('starting the host');
    await guard.step(() => machine.provider.write(machine.name, recipe.STUB_FILE, recipe.STUB_RELAY));
    await sh(machine, 'preparing a test app', recipe.APP_SCRIPT);
    const { script, env } = recipe.hostLaunch(ports.nowMs());
    await guard.step(() => machine.provider.run(machine.name, { cmd: 'bash', args: ['-c', script], env, detached: true }));
  }

  async function hostReady(machine: Machine): Promise<void> {
    for (let attempt = 0; attempt < BOOT_TRIES; attempt++) {
      const out = await sh(machine, 'waiting for the host', recipe.READY_PROBE);
      if (recipe.isReady(out)) {
        return;
      }
      await guard.step(() => ports.sleep(POLL_MS));
    }

    throw new Error(`the host never reported ready: ${await sh(machine, 'reading the host log', recipe.LOG_TAIL)}`);
  }

  async function inspect(machine: Machine): Promise<void> {
    await verifyHash(machine);
    await sh(machine, 'checking the installed package', recipe.markScript(tarball));
    await sh(machine, 'checking the OpenCode version', opencodeCheck());
    await startHost(machine);
    await hostReady(machine);
    await sh(machine, 'checking the editor is up', recipe.EDITOR_PROBE);
  }

  async function remove({ name, provider, created }: Machine): Promise<void> {
    await bounded(created).catch(() => {});
    for (let attempt = 1; attempt <= REMOVE_TRIES; attempt++) {
      try {
        await bounded(provider.remove(name));
        meter.stop(name);
        log(`removed ${name}`);

        return;
      } catch (error) {
        log(`removing ${name} failed (${attempt}/${REMOVE_TRIES}): ${reasonOf(error)}`);
      }
    }
    leftovers.push(`LEFTOVER machine ${name}: delete it by hand`);
  }

  const removeAll = async (): Promise<void> => {
    for (const machine of machines.splice(0)) {
      await remove(machine);
    }
  };

  const ours = (found: Template): boolean => {
    const marks = [uncheckedMark(ports.runId), ...(marking ? [checkedMark(image.release.sha256)] : [])];

    return found.revision === 1 && marks.includes(found.description ?? '');
  };

  async function dropUnchecked(): Promise<void> {
    if (!snapshotting || checked) {
      return;
    }
    try {
      await bounded(snapshotting).catch(() => {});
      await bounded(marking ?? Promise.resolve()).catch(() => {});
      const found = await bounded(api.template(image.template));
      if (!found) {
        return;
      }
      if (!ours(found)) {
        log(`template ${image.template} was not made by this run alone: left as it is, do not use it unless it is marked checked`);

        return;
      }
      await bounded(api.dropTemplate(image.template));
      log(`deleted the unchecked template ${image.template}`);
    } catch (error) {
      leftovers.push(`UNCHECKED template ${image.template} may still exist, it must not be used: delete it by hand (${reasonOf(error)})`);
    }
  }

  async function build(): Promise<void> {
    const builder = await boot(Role.Build, AGENT37_BASE_TEMPLATE);
    await prepare(builder);
    await snapshot(builder.id);
    await removeAll();
    if (leftovers.length) {
      throw new Error('the build machine could not be removed');
    }

    await inspect(await boot(Role.Check, image.template));
    await guard.step(() => {
      const marked = api.describe(image.template, checkedMark(image.release.sha256));
      marking = marked;

      return marked;
    });
    checked = true;
  }

  return {
    build,
    async cleanup(): Promise<string[]> {
      await removeAll();
      await dropUnchecked();

      return leftovers;
    }
  };
}
