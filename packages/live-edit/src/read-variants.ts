import type { LiveAt } from './class-patch';
import type { ReadFile } from './files';
import { readProps } from './read-props';
import type { Which } from './usage-tag';
import { variantsIn, type VariantModel } from './variant-axes';

export type VariantsAsk = { component: string; usage: LiveAt; which?: Which };

export type VariantsRead = ({ ok: true; values: Record<string, string>; dynamic: string[]; spread: boolean } & VariantModel) | { ok: false; reason: string };

export async function readVariants(read: ReadFile, ask: VariantsAsk): Promise<VariantsRead> {
  const text = await read(ask.component);
  if (text === null) {
    return { ok: false, reason: `${ask.component}: cannot read the file` };
  }

  const model = variantsIn(ask.component, text);
  if (!model.axes.length) {
    return { ok: true, ...model, values: {}, dynamic: [], spread: false };
  }

  const props = await readProps(read, ask);
  if (!props.ok) {
    return props;
  }

  const names = new Set(model.axes.map((axis) => axis.prop));
  const literals = Object.entries(props.values).filter((entry): entry is [string, string] => names.has(entry[0]) && typeof entry[1] === 'string');
  return { ok: true, ...model, values: Object.fromEntries(literals), dynamic: props.dynamic.filter((name) => names.has(name)), spread: props.spread };
}
