type Wire = Record<string, any>;

export const PART_CHARS = 48 * 1024;

export const PART_KIND = 'phone-part';
export const EARLIER_KIND = 'earlier';

const WINDOW_CHARS = 90 * 1024;
const FIELD_CHARS = 8 * 1024;
const DIFF_TOO_BIG = 'Too big to show on the phone. Open it on your computer.';
const TOOL_FIELDS = ['id', 'title', 'status', 'kind', 'diffs', 'command', 'parent'];

const cut = (text: unknown): unknown => (typeof text === 'string' && text.length > FIELD_CHARS ? `${text.slice(0, FIELD_CHARS)}…` : text);

const slimDiff = (diff: Wire): Wire => ((diff.before?.length ?? 0) + (diff.after?.length ?? 0) > FIELD_CHARS ? { path: diff.path, before: null, after: DIFF_TOO_BIG } : diff);

const slimTool = (tool: Wire): Wire => {
  const kept = Object.fromEntries(TOOL_FIELDS.filter((field) => tool[field] !== undefined).map((field) => [field, tool[field]]));

  return { ...kept, ...(kept.diffs && { diffs: (kept.diffs as Wire[]).map(slimDiff) }), ...(kept.command !== undefined && { command: cut(kept.command) }) };
};

const slim = (item: Wire): Wire => ({ ...item, ...(item.tool && { tool: slimTool(item.tool) }), ...(item.kind === 'thought' && { text: cut(item.text) }), ...(item.context && { context: cut(item.context) }) });

const recent = (items: Wire[], before: number): Wire[] => {
  const end = Math.min(before, items.length);
  const slimmed = items.map(slim);
  let from = end;
  let chars = 0;
  while (from > 0 && (from === end || chars + JSON.stringify(slimmed[from - 1]).length <= WINDOW_CHARS)) {
    from--;
    chars += JSON.stringify(slimmed[from]).length;
  }

  return slimmed.map((item, at) => (at >= from && at < end ? item : { kind: EARLIER_KIND }));
};

const slimChange = (change: Wire): Wire => (change.add ? { ...change, add: change.add.map(slim) } : change);

const SLIMMED: Record<string, (message: Wire, before: number) => Wire> = {
  'ai-chat': (message, before) => ({
    ...message,
    ...(message.epoch && message.items?.length && { items: recent(message.items, before) }),
    ...(message.changes && { changes: message.changes.map(slimChange) })
  }),
  'ai-change': (message) => ({ ...message, change: slimChange(message.change) }),
  'ai-event': (message) => (message.event?.tool ? { ...message, event: { ...message.event, tool: slimTool(message.event.tool) } } : message)
};

const slimmed = (text: string, beforeOf: Before): string => {
  try {
    const message = JSON.parse(text) as Wire;
    const diet = SLIMMED[message.kind];

    return diet ? JSON.stringify(diet(message, beforeOf(message.request) ?? Number.POSITIVE_INFINITY)) : text;
  } catch {
    return text;
  }
};

type Before = (request: string) => number | undefined;

export function forPhone(text: string, id: string, beforeOf: Before = () => undefined): string[] {
  const light = slimmed(text, beforeOf);
  if (light.length <= PART_CHARS) {
    return [light];
  }

  const of = Math.ceil(light.length / PART_CHARS);

  return Array.from({ length: of }, (_, at) => JSON.stringify({ kind: PART_KIND, id, at, of, data: light.slice(at * PART_CHARS, (at + 1) * PART_CHARS) }));
}
