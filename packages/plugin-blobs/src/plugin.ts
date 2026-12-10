import type { PluginApi } from '@feega/plugin-api/client';
import { OpKind, Place, type Selection, type Source } from '@feega/plugin-api/protocol';
import { DEFAULT_BLOB, dataOf, parseBlob, shuffled, type Blob } from './blob';
import { changeOf, treeOf } from './controls';
import { innerOf, sheetOf, svgOf, syntaxOf } from './markup';

export const SECTION = 'blob';
export const START = 'add';

const LABEL = 'Blob';

const sameAs = (a: Blob, b: Blob) => JSON.stringify(dataOf(a)) === JSON.stringify(dataOf(b));

const textOf = (at: Source) => `${at.file}:${at.line}:${at.col}`;

export function blobsPlugin(api: PluginApi, random: () => number = Math.random) {
  const section = api.section(SECTION);
  let selection: Selection | null = null;
  let blob: Blob | null = null;
  let saved: Blob | null = null;

  const show = () => section.render(blob ? treeOf(blob) : []);

  async function propose(ops: Parameters<PluginApi['propose']>[1]) {
    const outcome = await api.propose(LABEL, ops);
    if (!outcome.ok) {
      await api.notify(outcome.reason);
    }
  }

  async function write(next: Blob, target: Selection) {
    const at = textOf(target.source);
    const syntax = syntaxOf(target.source.file);
    await propose([
      { kind: OpKind.Attributes, at, set: dataOf(next) },
      { kind: OpKind.Markup, at, place: Place.Content, markup: innerOf(next, syntax), sheet: sheetOf(next) }
    ]);
  }

  async function change(id: string, value: string | number | boolean, live: boolean) {
    const next = blob && selection ? changeOf(blob, id, value, random) : null;
    if (!next || !selection) {
      return;
    }
    blob = next;
    if (!live && saved && !sameAs(next, saved)) {
      saved = next;
      await write(next, selection);
    }
    await show();
  }

  async function pick(next: Selection | null) {
    selection = next;
    blob = next ? parseBlob(next.attributes) : null;
    saved = blob;
    await show();
  }

  section.on(change);

  api.menu.on(async (item, target, place) => {
    if (item !== START || !target) {
      return;
    }
    const added = shuffled(DEFAULT_BLOB, random);
    await propose([{ kind: OpKind.Markup, at: textOf(target), place: place ?? Place.Auto, markup: svgOf(added, syntaxOf(target.file)) }]);
  });

  api.selection.watch(pick);
}
