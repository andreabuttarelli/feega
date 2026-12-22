import type { PluginApi } from '@feega/plugin-api/client';
import { OpKind, type Selection } from '@feega/plugin-api/protocol';
import { isKnob, treeOf, valuesOf, type Values } from './shader';

export const SECTION = 'shader';

const LABEL = 'Shader';

export function postShaderPlugin(api: PluginApi) {
  const section = api.section(SECTION);
  let selection: Selection | null = null;
  let values: Values | null = null;

  const show = () => section.render(values ? treeOf(values) : []);

  async function change(id: string, value: string | number | boolean, live: boolean) {
    if (!selection || !values || !isKnob(id)) {
      return;
    }
    values = { ...values, [id]: String(value) };
    await show();
    if (live) {
      return;
    }
    const { file, line, col } = selection.source;
    const outcome = await api.propose(LABEL, [{ kind: OpKind.Attributes, at: `${file}:${line}:${col}`, set: { [id]: String(value) } }]);
    if (!outcome.ok) {
      await api.notify(outcome.reason);
    }
  }

  async function pick(next: Selection | null) {
    selection = next;
    values = next ? valuesOf(next.attributes) : null;
    await show();
  }

  section.on((id, value, live) => void change(id, value, live));

  api.selection.watch(pick);
}
