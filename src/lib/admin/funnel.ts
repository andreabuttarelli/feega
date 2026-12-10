import { ACTION_EXCLUDED_EVENTS, LEFT_LABEL, STEPS, Step, Tone, UNKNOWN_REASON, childrenOf, stepDef, toneOf } from './funnel-steps';
import type { UsageRow } from './usage-row';

export { Step } from './funnel-steps';

export enum FunnelNode {
  Step = 'step',
  Reason = 'reason',
  Left = 'left'
}

export type FunnelFilters = { surface: string; os: string; framework: string };
export type Counted = { name: string; count: number };
export type Action = { event: string; count: number; installs: number };
export type NodeView = { id: string; label: string; column: number; count: number; tone: Tone; order: number };
export type LinkView = { source: string; target: string; value: number };

export type NodeDetail = {
  id: string;
  label: string;
  count: number;
  ofPrevious: number | null;
  ofTotal: number;
  medianMs: number | null;
  errors: Counted[];
  surfaces: Counted[];
  systems: Counted[];
  frameworks: Counted[];
  actions: Action[];
};

export type Funnel = {
  total: number;
  nodes: NodeView[];
  links: LinkView[];
  details: Record<string, NodeDetail>;
  options: { surface: string[]; os: string[]; framework: string[] };
};

type Walk = { visited: string[]; at: Map<string, number>; reasons: Map<string, string> };

const ID_SEPARATOR = ':';
const PERCENT = 100;
const PERCENT_PRECISION = 10;
const TOP_ERRORS = 8;
const TOP_ACTIONS = 10;
const ORDER_STEP = 0;
const ORDER_REASON = 1;
const ORDER_LEFT = 2;

const KIND_ORDER = { [FunnelNode.Step]: ORDER_STEP, [FunnelNode.Reason]: ORDER_REASON, [FunnelNode.Left]: ORDER_LEFT };

export const nodeId = (kind: FunnelNode, step: string, reason?: string) => (kind === FunnelNode.Step ? step : [kind, step, reason].filter(Boolean).join(ID_SEPARATOR));

const time = (row: UsageRow) => Date.parse(row.created_at);
const dayOf = (row: UsageRow) => row.created_at.slice(0, 10);

function reachedTimes(events: UsageRow[]) {
  const at = new Map<string, number>();

  for (const def of STEPS) {
    const reached = def.reachedAt(events);

    if (reached !== null) {
      at.set(def.step, reached);
    }
  }

  for (const def of [...STEPS].reverse()) {
    const child = childrenOf(def.step).find((entry) => !entry.terminal && at.has(entry.step));

    if (child && !at.has(def.step)) {
      at.set(def.step, at.get(child.step) as number);
    }
  }

  return at;
}

function reasonOf(events: UsageRow[], step: Step) {
  const last = events.filter((row) => row.event === step).at(-1);

  return last?.error_class ?? UNKNOWN_REASON;
}

export function classifyInstall(rows: UsageRow[]): Walk {
  const events = [...rows].sort((a, b) => time(a) - time(b));
  const at = reachedTimes(events);
  const visited: string[] = [];
  const reasons = new Map<string, string>();

  for (let step: Step | null = Step.Install; step !== null; ) {
    if (!at.has(step)) {
      break;
    }

    visited.push(step);

    const children = childrenOf(step);
    const pass = children.find((entry) => !entry.terminal && at.has(entry.step));
    const lost = children.filter((entry) => entry.terminal && at.has(entry.step)).sort((a, b) => (at.get(b.step) as number) - (at.get(a.step) as number))[0];

    if (pass) {
      step = pass.step;
      continue;
    }

    if (lost) {
      const reason = reasonOf(events, lost.step);
      const id = nodeId(FunnelNode.Reason, lost.step, reason);

      visited.push(lost.step, id);
      reasons.set(id, reason);
      break;
    }

    if (children.length > 0) {
      visited.push(nodeId(FunnelNode.Left, step));
    }

    break;
  }

  return { visited, at, reasons };
}

const percent = (part: number, whole: number) => (whole === 0 ? 0 : Math.round((part / whole) * PERCENT * PERCENT_PRECISION) / PERCENT_PRECISION);

function ranked(values: string[], limit = Infinity): Counted[] {
  const counts = new Map<string, number>();

  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }

  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, limit);
}

const median = (values: number[]) => {
  if (values.length === 0) {
    return null;
  }

  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

type Install = { id: string; events: UsageRow[]; walk: Walk; surface: string; os: string; framework: string };

const UNSET = 'unknown';

function describe(id: string, rows: UsageRow[]): Install {
  const events = [...rows].sort((a, b) => time(a) - time(b));

  return {
    id,
    events,
    walk: classifyInstall(events),
    surface: events.find((row) => row.event === Step.Install)?.editor ?? events[0].editor ?? UNSET,
    os: events.find((row) => row.os)?.os ?? UNSET,
    framework: events.find((row) => row.framework)?.framework ?? UNSET
  };
}

function cohortOf(rows: UsageRow[], range: { from: string; to: string }) {
  const byInstall = new Map<string, UsageRow[]>();

  for (const row of rows) {
    byInstall.set(row.install_id, [...(byInstall.get(row.install_id) ?? []), row]);
  }

  return [...byInstall]
    .filter(([, events]) => events.some((row) => row.event === Step.Install && dayOf(row) >= range.from && dayOf(row) <= range.to))
    .map(([id, events]) => describe(id, events));
}

const unique = (values: string[]) => [...new Set(values)].sort();

const parentOf = (id: string, install: Install) => {
  const index = install.walk.visited.indexOf(id);

  return index > 0 ? install.walk.visited[index - 1] : null;
};

function parse(id: string) {
  const [head, step, ...rest] = id.split(ID_SEPARATOR);

  if (head === FunnelNode.Reason || head === FunnelNode.Left) {
    return { kind: head, step, reason: rest.join(ID_SEPARATOR) };
  }

  return { kind: FunnelNode.Step, step: id, reason: '' };
}

function labelOf(id: string) {
  const { kind, step, reason } = parse(id);

  if (kind === FunnelNode.Left) {
    return LEFT_LABEL;
  }

  return kind === FunnelNode.Reason ? reason : (stepDef(step)?.label ?? id);
}

function windowOf(id: string, install: Install) {
  const visited = install.walk.visited;
  const index = visited.indexOf(id);
  const anchor = [...visited.slice(0, index + 1)].reverse().find((entry) => install.walk.at.has(entry)) as string;
  const next = visited.slice(index + 1).find((entry) => install.walk.at.has(entry));

  return [install.walk.at.get(anchor) as number, next ? (install.walk.at.get(next) as number) : Infinity] as const;
}

function actionsOf(id: string, members: Install[]): Action[] {
  const counts = new Map<string, { count: number; installs: Set<string> }>();

  for (const install of members) {
    const [start, end] = windowOf(id, install);

    for (const row of install.events.filter((entry) => time(entry) >= start && time(entry) < end && !ACTION_EXCLUDED_EVENTS.includes(entry.event))) {
      const own = counts.get(row.event) ?? { count: 0, installs: new Set<string>() };

      own.count += 1;
      own.installs.add(install.id);
      counts.set(row.event, own);
    }
  }

  return [...counts]
    .map(([event, { count, installs }]) => ({ event, count, installs: installs.size }))
    .sort((a, b) => b.count - a.count || a.event.localeCompare(b.event))
    .slice(0, TOP_ACTIONS);
}

function detailOf(id: string, members: Install[], total: number, previous: number | null): NodeDetail {
  const times = members.flatMap((install) => {
    const parent = parentOf(id, install);
    const own = install.walk.at.get(id);
    const before = parent === null ? undefined : install.walk.at.get(parent);

    return own !== undefined && before !== undefined ? [own - before] : [];
  });

  return {
    id,
    label: labelOf(id),
    count: members.length,
    ofPrevious: previous === null ? null : percent(members.length, previous),
    ofTotal: percent(members.length, total),
    medianMs: median(times),
    errors: ranked(members.flatMap((install) => unique(install.events.flatMap((row) => (row.error_class ? [row.error_class] : [])))), TOP_ERRORS),
    surfaces: ranked(members.map((install) => install.surface)),
    systems: ranked(members.map((install) => install.os)),
    frameworks: ranked(members.map((install) => install.framework)),
    actions: actionsOf(id, members)
  };
}

const columnOf = (id: string) => {
  const { kind, step } = parse(id);
  const column = stepDef(step)?.column ?? 0;

  return kind === FunnelNode.Step ? column : column + 1;
};

const kindOf = (id: string) => parse(id).kind;

const tableRank = (id: string) => STEPS.findIndex((def) => def.step === parse(id).step);

const toneFor = (id: string) => (kindOf(id) === FunnelNode.Step ? toneOf(stepDef(id)?.terminal ?? false) : Tone.Lost);

export function buildFunnel(rows: UsageRow[], range: { from: string; to: string }, filters: FunnelFilters): Funnel {
  const cohort = cohortOf(rows, range);
  const wanted = (install: Install) => (!filters.surface || install.surface === filters.surface) && (!filters.os || install.os === filters.os) && (!filters.framework || install.framework === filters.framework);
  const installs = cohort.filter(wanted);
  const membersOf = new Map<string, Install[]>();
  const linkValues = new Map<string, number>();

  for (const install of installs) {
    const { visited } = install.walk;

    visited.forEach((id, index) => {
      membersOf.set(id, [...(membersOf.get(id) ?? []), install]);

      if (index > 0) {
        const key = `${visited[index - 1]}${'\n'}${id}`;

        linkValues.set(key, (linkValues.get(key) ?? 0) + 1);
      }
    });
  }

  const total = installs.length;
  const details: Record<string, NodeDetail> = {};
  const nodes: NodeView[] = [];

  for (const [id, members] of membersOf) {
    const parents = unique(members.flatMap((install) => (parentOf(id, install) ? [parentOf(id, install) as string] : [])));
    const nearest = [...parents].sort((a, b) => columnOf(b) - columnOf(a))[0];
    const previous = nearest === undefined ? null : (membersOf.get(nearest)?.length ?? null);

    details[id] = detailOf(id, members, total, previous);
    nodes.push({ id, label: details[id].label, column: columnOf(id), count: members.length, tone: toneFor(id), order: 0 });
  }

  nodes.sort((a, b) => a.column - b.column || KIND_ORDER[kindOf(a.id)] - KIND_ORDER[kindOf(b.id)] || tableRank(a.id) - tableRank(b.id) || b.count - a.count);
  nodes.forEach((node, index) => (node.order = index));

  return {
    total,
    nodes,
    links: [...linkValues].map(([key, value]) => {
      const [source, target] = key.split('\n');

      return { source, target, value };
    }),
    details,
    options: { surface: unique(cohort.map((install) => install.surface)), os: unique(cohort.map((install) => install.os)), framework: unique(cohort.map((install) => install.framework)) }
  };
}
