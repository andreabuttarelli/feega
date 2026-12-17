import { z } from 'zod';
import { FAMILIES, type Family } from './families';
import type { Tool } from './tools';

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

export function schemaOf(tool: Tool): Fields {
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
