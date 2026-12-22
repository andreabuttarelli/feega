import type { ApplyAsk } from '../messages';
import { PropKind, type PropControl } from '../../../packages/source-map/src/prop-model';
import { validProp } from '../../../packages/source-map/src/prop-validate';

type Json = ApplyAsk['set'][string];

export type SetAsk = { component: string; usage: string; which?: ApplyAsk['which']; set?: Record<string, unknown>; remove?: string[] };

export type SetDeps = {
  controls: (file: string) => Promise<PropControl[] | null>;
  apply: (ask: ApplyAsk) => Promise<{ ok: true } | { ok: false; reason: string }>;
};

export type SetReply = { ok: true; set: string[]; removed: string[] } | { ok: false; errors: string[] };

export type ControlsReply = { ok: true; controls: PropControl[] } | { ok: false; errors: string[] };

const HIDDEN = 'hidden by the component author';

const unreadable = (file: string) => ({ ok: false as const, errors: [`The props of ${file} could not be read.`] });

const settable = (controls: PropControl[]) => controls.filter((control) => !control.hidden && control.kind !== PropKind.Callback && control.kind !== PropKind.Children);

function problemOf(controls: PropControl[], name: string, given?: { value: unknown }): string | null {
  const control = controls.find((c) => c.name === name);
  if (!control) {
    return `${name}: no such prop, the settable ones are ${settable(controls).map((c) => c.name).join(', ')}`;
  }
  if (control.hidden) {
    return `${name}: ${HIDDEN}`;
  }
  if (!given) {
    return null;
  }
  const checked = validProp(control, given.value);

  return checked.ok ? null : `${name}: ${checked.reason}`;
}

export async function controlsReply(deps: SetDeps, file: string): Promise<ControlsReply> {
  const controls = await deps.controls(file);

  return controls ? { ok: true, controls: settable(controls) } : unreadable(file);
}

export async function setProps(deps: SetDeps, ask: SetAsk): Promise<SetReply> {
  const controls = await deps.controls(ask.component);
  if (!controls) {
    return unreadable(ask.component);
  }

  const given = Object.entries(ask.set ?? {});
  const remove = ask.remove ?? [];
  const errors = [...given.map(([name, value]) => problemOf(controls, name, { value })), ...remove.map((name) => problemOf(controls, name))].filter((error) => error !== null);
  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const set = Object.fromEntries(given.map(([name, value]) => [name, validProp(controls.find((c) => c.name === name) as PropControl, value)])) as Record<string, { ok: true; value: Json }>;
  const values = Object.fromEntries(Object.entries(set).map(([name, checked]) => [name, checked.value]));
  const out = await deps.apply({ component: ask.component, usage: ask.usage, which: ask.which, set: values, remove });

  return out.ok ? { ok: true, set: Object.keys(values), removed: remove } : { ok: false, errors: [out.reason] };
}
