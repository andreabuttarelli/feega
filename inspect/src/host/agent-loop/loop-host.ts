import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { listVariants, overrideOf, overridesOf } from '../../../../packages/source-map/src/variants-store';
import { issuesOfReport, mergeIssues, Severity, type Issue } from '../../webview/site-issues';
import { diffOf } from '../diff-preview';
import { Device } from './frames';
import { outlineView, sourceOf } from './outline-view';
import type { Probe } from './page-probe';

export type LoopDeps = {
  probe: Probe;
  base: () => string | null;
  variantUrl: (id: string) => Promise<string | null>;
  routes: () => Promise<string[]>;
  root: () => string;
};

export type LookAsk = { route: string; device: Device; variant?: string };

export type CheckAsk = { route?: string; device?: Device; variant?: string };

export type CompareAsk = { route: string; variant: string; device: Device };

export type LoopAnswer = Record<string, unknown>;

export type AgentLoop = {
  look: (ask: LookAsk) => Promise<LoopAnswer>;
  check: (ask: CheckAsk) => Promise<LoopAnswer>;
  compare: (ask: CompareAsk) => Promise<LoopAnswer>;
};

const NO_SERVER = 'The dev server is not running. Open the project in Feega first.';
const WRONG_ROUTE = 'The route must be a route of the app, like /about.';
const ROUTES_CHECKED_CAP = 20;
const UNREACHABLE = 'unreachable';
const BASE_LABEL = 'Base';
const SINGLE_ROUTE_DEVICES = [Device.Phone, Device.Desktop];
const ALL_ROUTES_DEVICES = [Device.Phone];

const noVariant = (id: string) => `No variant ${id}. List them with feega_variant_list; the dev server must be running.`;

type Resolved = { url: string } | { error: string };

type Seen = { route: string; issue: Issue; devices: Device[] };

export function agentLoop({ probe, base, variantUrl, routes, root }: LoopDeps): AgentLoop {
  async function resolve(route: string, variant?: string): Promise<Resolved> {
    const origin = variant === undefined ? base() : await variantUrl(variant);
    if (variant !== undefined && origin === null) {
      return { error: noVariant(variant) };
    }
    if (origin === null) {
      return { error: NO_SERVER };
    }
    const url = new URL(route, origin);

    return url.origin === new URL(origin).origin ? { url: url.href } : { error: WRONG_ROUTE };
  }

  async function guarded(work: () => Promise<LoopAnswer>): Promise<LoopAnswer> {
    try {
      return await work();
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
  }

  const shot = async (route: string, device: Device, variant?: string) => {
    const at = await resolve(route, variant);
    if ('error' in at) {
      throw new Error(at.error);
    }

    return probe.look(at.url, device);
  };

  const look = (ask: LookAsk) =>
    guarded(async () => {
      const { png, outline } = await shot(ask.route, ask.device, ask.variant);

      return { png, look: { route: ask.route, device: ask.device, variant: ask.variant ?? null, ...outlineView(outline) } };
    });

  async function checkRoute(route: string, devices: Device[], variant: string | undefined, found: Seen[], checked: { route: string; device: Device }[]) {
    for (const device of devices) {
      checked.push({ route, device });
      const at = await resolve(route, variant);
      try {
        if ('error' in at) {
          throw new Error(at.error);
        }
        const { report, statuses } = await probe.check(at.url, device);
        mergeIssues([issuesOfReport(report, { statuses })]).forEach((issue) => remember(found, route, issue, device));
      } catch (error) {
        remember(found, route, unreachable(error), device);
      }
    }
  }

  const check = (ask: CheckAsk) =>
    guarded(async () => {
      const targets = ask.route === undefined ? (await routes()).slice(0, ROUTES_CHECKED_CAP) : [ask.route];
      const devices = ask.device ? [ask.device] : ask.route === undefined ? ALL_ROUTES_DEVICES : SINGLE_ROUTE_DEVICES;
      const found: Seen[] = [];
      const checked: { route: string; device: Device }[] = [];
      for (const route of targets) {
        await checkRoute(route, devices, ask.variant, found, checked);
      }
      const issues = found.map(({ route, issue, devices: on }) => ({ route, kind: issue.kind, severity: issue.severity, message: issue.message, src: issue.src === null ? null : sourceOf(issue.src), count: issue.count, on }));

      return { check: { checked, issues, counts: { error: count(issues, Severity.Error), warning: count(issues, Severity.Warning) } } };
    });

  const compare = (ask: CompareAsk) =>
    guarded(async () => {
      const manifest = (await listVariants(root())).find((m) => m.id === ask.variant);
      if (!manifest) {
        return { error: noVariant(ask.variant) };
      }
      const before = await shot(ask.route, ask.device);
      const after = await shot(ask.route, ask.device, ask.variant);
      const png = await probe.sideBySide([
        { label: BASE_LABEL, png: before.png },
        { label: manifest.name, png: after.png }
      ]);

      return { png, compare: { route: ask.route, device: ask.device, variant: { id: manifest.id, name: manifest.name }, files: await changedLines(root(), ask.variant) } };
    });

  return { look, check, compare };
}

const count = (issues: { severity: string }[], severity: Severity) => issues.filter((i) => i.severity === severity).length;

const unreachable = (error: unknown): Issue => ({ kind: UNREACHABLE as Issue['kind'], severity: Severity.Error, message: error instanceof Error ? error.message : String(error), src: null, count: 1 });

function remember(found: Seen[], route: string, issue: Issue, device: Device) {
  const same = found.find((seen) => seen.route === route && seen.issue.kind === issue.kind && seen.issue.message === issue.message && seen.issue.src === issue.src);
  if (same) {
    same.devices.push(device);
    return;
  }
  found.push({ route, issue, devices: [device] });
}

async function changedLines(root: string, id: string) {
  const files = await overridesOf(root, id);
  const changes = await Promise.all(files.map(async (path) => ({ path, before: (await readFile(join(root, path), 'utf8').catch(() => '')) as string, after: (await overrideOf(root, id, path)) ?? '' })));

  return diffOf(changes);
}
