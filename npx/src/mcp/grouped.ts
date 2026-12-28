import type { ToolAnnotations } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { Access, ActionRisk, FAMILIES, LEAN_TOOLS_ENV, LeanTool, leanEntries, stripPrefix, type Family, type LeanEntry } from './families';
import type { Tool } from './tools';

export { LEAN_TOOLS_ENV };

export enum SurfaceMode {
  Grouped = 'grouped',
  Lean = 'lean'
}

export const surfaceModeOf = (env: NodeJS.ProcessEnv = process.env): SurfaceMode =>
  env[LEAN_TOOLS_ENV] === '1' || env[LEAN_TOOLS_ENV] === 'true' ? SurfaceMode.Lean : SurfaceMode.Grouped;

export class Batch {
  constructor(readonly items: unknown[]) {}
}

export type Alias = { family: string; action: string; renames: Record<string, string> };

type Fields = Record<string, unknown>;

type JsonSchema = { properties?: Record<string, Fields>; required?: string[] };

const ACTION = 'action';
const SAFE_RANGE = new RegExp(`,"minimum":-${Number.MAX_SAFE_INTEGER},"maximum":${Number.MAX_SAFE_INTEGER}`, 'g');

const swapped = (renames: Record<string, string>): Record<string, string> => Object.fromEntries(Object.entries(renames).map(([from, to]) => [to, from]));

export const renamed = (input: Fields, renames: Record<string, string>): Fields => Object.fromEntries(Object.entries(input).map(([key, value]) => [renames[key] ?? key, value]));

const shapeOf = (tool: Tool, renames: Record<string, string> = {}): z.ZodRawShape => Object.fromEntries(Object.entries(tool.input).map(([key, value]) => [renames[key] ?? key, value]));

const jsonOf = (shape: z.ZodRawShape): JsonSchema & Fields => {
  const { $schema: _schema, ...schema } = z.toJSONSchema(z.object(shape), { io: 'input' }) as JsonSchema & Fields;

  return JSON.parse(JSON.stringify(schema).replace(SAFE_RANGE, ''));
};

function familyTool(family: Family, all: Record<string, Tool>): Tool | null {
  const present = Object.entries(family.actions).filter(([, spec]) => all[spec.tool]);
  if (present.length === 0) {
    return null;
  }
  const names = present.map(([action]) => action) as [string, ...string[]];
  const lines = present.map(([action, spec]) => `${action}: ${spec.hint}`);

  return {
    description: `${family.summary}\n${lines.join('\n')}`,
    input: { [ACTION]: z.enum(names) },
    actions: Object.fromEntries(present.map(([action, spec]) => [action, shapeOf(all[spec.tool], spec.renames)])),
    bare: present.find(([, spec]) => spec.tool === family.name)?.[0],
    run: async ({ [ACTION]: action, ...input }: Fields & { action: string }) => {
      const spec = family.actions[action];

      return all[spec.tool].run(renamed(input, swapped(spec.renames ?? {})));
    }
  };
}

export function surface(all: Record<string, Tool>, families: Family[] = FAMILIES): { tools: Record<string, Tool>; aliases: Record<string, Alias> } {
  const grouped: Record<string, Tool> = {};
  const aliases: Record<string, Alias> = {};
  const claimed = new Set<string>();

  for (const family of families) {
    const tool = familyTool(family, all);
    if (!tool) {
      continue;
    }
    grouped[family.name] = tool;
    for (const [action, spec] of Object.entries(family.actions).filter(([, spec]) => all[spec.tool])) {
      claimed.add(spec.tool);
      if (spec.tool !== family.name) {
        aliases[spec.tool] = { family: family.name, action, renames: spec.renames ?? {} };
      }
    }
  }
  const standalone = Object.entries(all).filter(([name]) => !claimed.has(name));

  return { tools: { ...Object.fromEntries(standalone), ...grouped }, aliases };
}

type LaneMeta = { summary: string; annotations: ToolAnnotations };

const LANE_META: Record<LeanTool, LaneMeta> = {
  [LeanTool.Help]: {
    summary: 'Get description, rules and exact argument schema for any Feega action or group (e.g. "boards.add", "boards", "show", or omit to list all).',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
  },
  [LeanTool.Read]: {
    summary: 'Read editor, project, design, git, boards, views, variants, routines, plugins, tokens, nav, props, memory, penpot and reviews. Call feega_help for arguments.',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
  },
  [LeanTool.Ui]: {
    summary: 'Control what the user sees in the Feega editor (cursor, tabs, layout, device, theme, top bar). Call feega_help for arguments.',
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
  },
  [LeanTool.Write]: {
    summary: 'Edit local project and Feega files (non-destructive; no delete, push, deploy or send). Call feega_help for arguments.',
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }
  },
  [LeanTool.Remember]: {
    summary: 'Save or update persistent agent memory notes in .feega. Call feega_help for arguments.',
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }
  },
  [LeanTool.Helpers]: {
    summary: 'Start or coordinate background agents, teammates, worktrees and persona swarms. Call feega_help for arguments.',
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }
  },
  [LeanTool.Delete]: {
    summary: 'Delete or discard variants, views, cards, board items, routines, sessions, worktrees or memory notes. Call feega_help for arguments.',
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false }
  },
  [LeanTool.Outward]: {
    summary: 'Publish, deploy, push PR, send messages or run connected external app tools. Call feega_help for arguments.',
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true }
  }
};

const ACTION_LANES: LeanTool[] = [
  LeanTool.Read,
  LeanTool.Ui,
  LeanTool.Write,
  LeanTool.Remember,
  LeanTool.Helpers,
  LeanTool.Delete,
  LeanTool.Outward
];

const LEAN_CALL_SCHEMA: Fields = {
  type: 'object',
  properties: {
    action: { type: 'string', description: 'Action name from the list' },
    args: { type: 'object', additionalProperties: true, description: 'Arguments; call feega_help for schema' },
    steps: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          action: { type: 'string' },
          args: { type: 'object', additionalProperties: true }
        },
        required: ['action']
      },
      description: 'Run multiple actions in order'
    }
  },
  additionalProperties: false
};

const HELP_SCHEMA: Fields = {
  type: 'object',
  properties: {
    target: { type: 'string', description: 'Action (e.g. "boards.add"), group (e.g. "boards"), or tool; omit to list all' }
  },
  additionalProperties: false
};

function laneSummary(lane: LeanTool, entries: LeanEntry[]): string {
  const groups = new Map<string, string[]>();
  for (const entry of entries) {
    const group = stripPrefix(entry.family);
    const list = groups.get(group) ?? [];
    list.push(entry.key === group ? '' : entry.action);
    groups.set(group, list);
  }
  const lines = [...groups.entries()].map(([group, actions]) => (actions.length === 1 && actions[0] === '' ? group : `${group}: ${actions.join(', ')}`));

  return `${LANE_META[lane].summary}\n${lines.join('\n')}`;
}

function presentEntries(all: Record<string, Tool>, families: Family[]): LeanEntry[] {
  const known = leanEntries(families).filter((entry) => all[entry.tool]);
  const claimed = new Set(known.map((entry) => entry.tool));
  const extra: LeanEntry[] = Object.keys(all)
    .filter((name) => !claimed.has(name))
    .map((name) => ({
      key: stripPrefix(name),
      family: name,
      action: stripPrefix(name),
      tool: name,
      access: Access.Change,
      lean: LeanTool.Write,
      risk: ActionRisk.Edit
    }));

  return [...known, ...extra];
}

function parseStepArgs(entry: LeanEntry, rawTool: Tool, rawArgs: unknown): Fields {
  const shape = shapeOf(rawTool, entry.renames);
  const given = rawArgs === undefined ? {} : rawArgs;
  if (!given || typeof given !== 'object' || Array.isArray(given)) {
    throw new Error(`Invalid arguments for "${entry.key}": args must be an object.\nValid arguments schema: ${JSON.stringify(jsonOf(shape))}`);
  }
  const result = z.object(shape).safeParse(given);
  if (!result.success) {
    throw new Error(`Invalid arguments for "${entry.key}": ${z.prettifyError(result.error)}\nValid arguments schema: ${JSON.stringify(jsonOf(shape))}`);
  }

  return renamed(result.data as Fields, swapped(entry.renames ?? {}));
}

function resolveStep(lane: LeanTool, rawStep: unknown, laneMap: Map<string, LeanEntry>, allByKey: Map<string, LeanEntry>, all: Record<string, Tool>): { entry: LeanEntry; args: Fields } {
  const valid = [...laneMap.keys()].join(', ');
  if (!rawStep || typeof rawStep !== 'object' || Array.isArray(rawStep)) {
    throw new Error(`Invalid step for ${lane}. Valid actions: ${valid}`);
  }
  const { action, args } = rawStep as { action?: unknown; args?: unknown };
  if (typeof action !== 'string' || !action) {
    throw new Error(`Missing action for ${lane}. Valid actions: ${valid}`);
  }
  const entry = laneMap.get(action);
  if (!entry) {
    const elsewhere = allByKey.get(action);
    if (elsewhere) {
      throw new Error(`Action "${action}" belongs to ${elsewhere.lean}, not ${lane}. Valid actions for ${lane}: ${valid}`);
    }
    throw new Error(`Unknown action "${action}" for ${lane}. Valid actions: ${valid}`);
  }

  return { entry, args: parseStepArgs(entry, all[entry.tool], args) };
}

function laneTool(lane: LeanTool, entries: LeanEntry[], allByKey: Map<string, LeanEntry>, all: Record<string, Tool>): Tool {
  const laneMap = new Map(entries.map((entry) => [entry.key, entry]));
  const valid = [...laneMap.keys()].join(', ');

  return {
    description: laneSummary(lane, entries),
    input: {},
    schema: LEAN_CALL_SCHEMA,
    annotations: LANE_META[lane].annotations,
    run: async (raw: unknown) => {
      const given = (raw ?? {}) as { action?: unknown; args?: unknown; steps?: unknown };
      const hasAction = given.action !== undefined;
      const hasSteps = given.steps !== undefined;
      if (hasAction === hasSteps) {
        throw new Error(`Pass either { action, args } or { steps } to ${lane}. Valid actions: ${valid}`);
      }
      if (hasSteps) {
        if (!Array.isArray(given.steps) || given.steps.length === 0) {
          throw new Error(`steps must be a non-empty array for ${lane}. Valid actions: ${valid}`);
        }
        const planned = given.steps.map((step) => resolveStep(lane, step, laneMap, allByKey, all));
        const results: unknown[] = [];
        for (const { entry, args } of planned) {
          results.push(await all[entry.tool].run(args));
        }

        return new Batch(results);
      }
      const { entry, args } = resolveStep(lane, { action: given.action, args: given.args }, laneMap, allByKey, all);

      return all[entry.tool].run(args);
    }
  };
}

function helpTool(entries: LeanEntry[], families: Family[], all: Record<string, Tool>, guides: Record<string, string>): Tool {
  const byKey = new Map(entries.map((entry) => [entry.key, entry]));
  const byRaw = new Map(entries.map((entry) => [entry.tool, entry]));
  const familySummary = new Map(families.map((family) => [stripPrefix(family.name), family.summary]));

  const detailOf = (entry: LeanEntry) => {
    const rawTool = all[entry.tool];
    const group = stripPrefix(entry.family);
    const rules = guides[entry.key] ?? guides[group] ?? guides[entry.tool];

    return {
      action: entry.key,
      tool: entry.lean,
      access: entry.access,
      description: rawTool.description,
      ...(rules && { rules }),
      inputSchema: jsonOf(shapeOf(rawTool, entry.renames))
    };
  };

  return {
    description: LANE_META[LeanTool.Help].summary,
    input: {},
    schema: HELP_SCHEMA,
    annotations: LANE_META[LeanTool.Help].annotations,
    run: async (raw: unknown) => {
      const { target } = (raw ?? {}) as { target?: unknown };
      if (target === undefined || target === '') {
        const grouped: Record<string, string[]> = {};
        for (const lane of ACTION_LANES) {
          const keys = entries.filter((entry) => entry.lean === lane).map((entry) => entry.key);
          if (keys.length) {
            grouped[lane] = keys;
          }
        }

        return { tools: grouped };
      }
      if (typeof target !== 'string') {
        throw new Error('target must be a string: an action, group or tool name.');
      }
      const direct = byKey.get(target) ?? byRaw.get(target);
      if (direct) {
        return detailOf(direct);
      }
      const laneMatch = ACTION_LANES.find((lane) => lane === target || stripPrefix(lane) === target);
      if (laneMatch) {
        const items = entries.filter((entry) => entry.lean === laneMatch);

        return { tool: laneMatch, description: LANE_META[laneMatch].summary, actions: items.map((entry) => ({ action: entry.key, access: entry.access, hint: entry.hint ?? all[entry.tool].description })) };
      }
      const group = stripPrefix(target);
      const groupEntries = entries.filter((entry) => stripPrefix(entry.family) === group);
      if (groupEntries.length) {
        return { group, ...(familySummary.has(group) && { summary: familySummary.get(group) }), ...(guides[group] && { rules: guides[group] }), actions: groupEntries.map(detailOf) };
      }
      const validGroups = [...new Set(entries.map((entry) => stripPrefix(entry.family)))].join(', ');
      throw new Error(`Unknown help target "${target}". Valid groups: ${validGroups}`);
    }
  };
}

export function leanSurface(all: Record<string, Tool>, families: Family[] = FAMILIES, guides: Record<string, string> = {}): { tools: Record<string, Tool>; entries: LeanEntry[] } {
  const entries = presentEntries(all, families);
  const byKey = new Map(entries.map((entry) => [entry.key, entry]));
  const tools: Record<string, Tool> = {};
  if (entries.length) {
    tools[LeanTool.Help] = helpTool(entries, families, all, guides);
  }
  for (const lane of ACTION_LANES) {
    const items = entries.filter((entry) => entry.lean === lane);
    if (items.length) {
      tools[lane] = laneTool(lane, items, byKey, all);
    }
  }

  return { tools, entries };
}

export function schemaOf(tool: Tool): Fields {
  if (tool.schema) {
    return tool.schema;
  }
  if (!tool.actions) {
    return jsonOf(tool.input);
  }
  const properties: Record<string, Fields> = {};
  const oneOf: Fields[] = [];

  for (const [action, shape] of Object.entries(tool.actions)) {
    const { properties: fields = {}, required = [] } = jsonOf(shape);
    for (const [key, field] of Object.entries(fields)) {
      if (properties[key] && properties[key].type !== field.type) {
        throw new Error(`${key} has two types in one tool`);
      }
      properties[key] ??= field;
    }
    oneOf.push({ properties: { [ACTION]: { const: action } }, ...(required.length ? { required } : {}) });
  }

  return { type: 'object', properties: { [ACTION]: { type: 'string', enum: Object.keys(tool.actions) }, ...properties }, required: [ACTION], additionalProperties: false, oneOf };
}

function parsed(shape: z.ZodRawShape, given: Fields): Fields {
  const result = z.object(shape).safeParse(given);
  if (!result.success) {
    throw new Error(`Invalid arguments: ${z.prettifyError(result.error)}`);
  }

  return result.data;
}

export function argsOf(tool: Tool, raw: unknown): Fields {
  const given = (raw ?? {}) as Fields;
  if (!tool.actions) {
    return parsed(tool.input, given);
  }
  const action = given[ACTION] ?? tool.bare;
  const shape = typeof action === 'string' ? tool.actions[action] : undefined;
  if (!shape) {
    throw new Error(`action must be one of: ${Object.keys(tool.actions).join(', ')}`);
  }

  return { [ACTION]: action, ...parsed(shape, given) };
}
