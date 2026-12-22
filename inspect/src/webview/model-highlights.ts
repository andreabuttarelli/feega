import type { ModeView } from '../host/ai/agent-session';
import { DEFAULT_ID, newer, parserOf, type Parsed } from '../host/ai/model-family';

const SHORT_LIST = 5;

export type Highlighted = { shown: ModeView[]; more: ModeView[] };

const whole = (values: ModeView[]): Highlighted => ({ shown: values, more: [] });

export const highlightModels = (provider: string | null, values: ModeView[], current: string): Highlighted => {
  const parse = parserOf(provider);
  if (!parse || values.length <= SHORT_LIST) {
    return whole(values);
  }
  const parsed = new Map<string, Parsed>();
  for (const value of values) {
    const found = value.id === DEFAULT_ID ? null : parse(value.name);
    if (value.id !== DEFAULT_ID && !found) {
      return whole(values);
    }
    if (found) {
      parsed.set(value.id, found);
    }
  }

  const newest = new Map<string, ModeView>();
  for (const value of values) {
    const found = parsed.get(value.id);
    const best = found && newest.get(found.family);
    if (found && found.variant === null && (!best || newer(found.version, parsed.get(best.id)!.version))) {
      newest.set(found.family, value);
    }
  }

  const picked = new Set([...newest.values()].map((value) => value.id).concat(current));
  const repeats = (value: ModeView) => values.some((other) => picked.has(other.id) && other.id !== DEFAULT_ID && value.description !== '' && other.name.toLowerCase().startsWith(value.description.toLowerCase()));
  const standard = values.find((value) => value.id === DEFAULT_ID);
  if (standard && !repeats(standard)) {
    picked.add(standard.id);
  }

  return { shown: values.filter((value) => picked.has(value.id)), more: values.filter((value) => !picked.has(value.id)) };
};
