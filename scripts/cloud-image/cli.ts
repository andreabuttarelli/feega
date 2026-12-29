import { appendFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { Agent37Region, type Http } from '../../src/lib/server/cloud-sandbox/agent37-provider';
import { AGENT37_BASE_TEMPLATE } from '../../src/lib/server/cloud-sandbox/limits';
import { meterOf } from './budget';
import { guardOf, Interrupted, type Signals } from './guard';
import { checkedMark, imageBuilder, machineNames, templateOf, type Image } from './image';
import { tarballOf } from './recipe';
import { releaseOf, type Npm } from './release';
import { agent37Api } from './templates';

export type World = {
  http: Http;
  npm: Npm;
  nowMs: () => number;
  sleep: (ms: number) => Promise<void>;
  out: (line: string) => void;
  err: (line: string) => void;
  signals: Signals;
  limitMs: number;
  runId: string;
};

enum Exit {
  Ok = 0,
  Failed = 1,
  Usage = 2,
  Interrupted = 130
}

enum Mode {
  Build = 'build',
  Reuse = 'reuse',
  DryRun = 'dry-run'
}

type Options = { version: string; mode: Mode; maxUsd: number };

type Env = Record<string, string | undefined>;

const VERSION = /^\d+\.\d+\.\d+$/;
const DEFAULT_MAX_USD = '0.02';
const MINUTE_MS = 60_000;
const SECRET = /sk_live_[A-Za-z0-9_-]+/g;
const USAGE = 'usage: npx vite-node scripts/cloud-image/build.ts <x.y.z> [--reuse] [--dry-run] [--max-usd <n>]';

function optionsOf(argv: string[]): Options {
  const { values, positionals } = parseArgs({ args: argv, allowPositionals: true, options: { reuse: { type: 'boolean' }, 'dry-run': { type: 'boolean' }, 'max-usd': { type: 'string', default: DEFAULT_MAX_USD } } });
  const [version, ...extra] = positionals;
  if (!version || extra.length || !VERSION.test(version)) {
    throw new Error('the version must be exactly x.y.z');
  }
  const maxUsd = Number(values['max-usd']);
  if (!(maxUsd > 0)) {
    throw new Error('--max-usd must be a number above 0');
  }
  const mode = values['dry-run'] ? Mode.DryRun : values.reuse ? Mode.Reuse : Mode.Build;

  return { version, mode, maxUsd };
}

function regionOf(env: Env): Agent37Region {
  const wanted = env.AGENT37_REGION || Agent37Region.Eu;
  const region = Object.values(Agent37Region).find((one) => one === wanted);
  if (!region) {
    throw new Error(`AGENT37_REGION must be one of ${Object.values(Agent37Region).join(', ')}`);
  }

  return region;
}

const planOf = ({ version, maxUsd }: Options, { runId, limitMs }: World): string[] => [
  `npm pack feega@${version} and compare its integrity with the registry`,
  `refuse if template ${templateOf(version)} exists`,
  `create ${machineNames(runId)[0]} from ${AGENT37_BASE_TEMPLATE} (2 vCPU, 4 GB, 10 GB)`,
  `root steps, upload ${tarballOf(version)}, verify sha256, install host, OpenCode and adapter`,
  `snapshot it as ${templateOf(version)}, marked unchecked, then remove the machine`,
  `create ${machineNames(runId)[1]} from ${templateOf(version)}, check tarball, host and editor, remove it`,
  `mark ${templateOf(version)} checked`,
  `limits: ${limitMs / MINUTE_MS} minutes, ${maxUsd} USD`
];

export async function main(argv: string[], env: Env, world: World): Promise<number> {
  const key = env.AGENT37_API_KEY ?? '';
  const redacted = (text: string) => (key ? text.replaceAll(key, '***') : text).replace(SECRET, '***');
  const log = (line: string) => world.err(redacted(line));
  const failed = (error: unknown) => log(error instanceof Error ? error.message : String(error));

  let options: Options;
  let region: Agent37Region;
  try {
    options = optionsOf(argv);
    region = regionOf(env);
  } catch (error) {
    failed(error);
    log(USAGE);

    return Exit.Usage;
  }

  if (options.mode === Mode.DryRun) {
    planOf(options, world).forEach((line) => world.out(line));

    return Exit.Ok;
  }
  if (!key) {
    log('AGENT37_API_KEY is not set');

    return Exit.Usage;
  }

  const meter = meterOf(world.nowMs);
  const guard = guardOf({ ...world, maxUsd: options.maxUsd, meter });
  const api = agent37Api(world.http, key);
  const spend = () => ({ minutes: meter.minutes(), estimatedUsd: meter.spentUsd() });

  const succeed = ({ template, version, release }: Image): number => {
    const result = { template, tarball: tarballOf(version), sha256: release.sha256, version, ...spend() };
    if (env.GITHUB_OUTPUT) {
      appendFileSync(env.GITHUB_OUTPUT, Object.entries(result).map(([name, value]) => `${name}=${value}\n`).join(''));
    }
    world.out(JSON.stringify(result));

    return Exit.Ok;
  };

  const fail = (error: unknown): number => {
    failed(error);
    world.out(JSON.stringify(spend()));

    return error instanceof Interrupted ? Exit.Interrupted : Exit.Failed;
  };

  try {
    const release = await guard.step(() => releaseOf(options.version, world.npm));
    const image = { template: templateOf(options.version), version: options.version, release };
    const found = await guard.step(() => api.template(image.template));
    if (found) {
      if (options.mode === Mode.Reuse && found.description === checkedMark(release.sha256)) {
        return succeed(image);
      }
      throw new Error(`template ${image.template} exists${options.mode === Mode.Reuse ? ' but is not marked checked for this tarball, it must not be used' : ', existing templates are never revised'}`);
    }

    const builder = imageBuilder({ ...world, api, key, region, log, guard, meter }, image);
    const outcome = await builder.build().then(
      () => ({ error: null }),
      (error: unknown) => ({ error })
    );
    const leftovers = await builder.cleanup();
    leftovers.forEach(log);
    if (outcome.error) {
      return fail(outcome.error);
    }

    return leftovers.length ? fail(new Error(`${image.template} is built and checked, but cleanup was not complete`)) : succeed(image);
  } catch (error) {
    return fail(error);
  } finally {
    guard.dispose();
  }
}
