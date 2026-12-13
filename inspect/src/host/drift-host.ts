import { occurrencesAt, type Drift } from '@feega/live-edit/unlinked-colours';
import { DriftScope, ToView, type DriftPlace, type DriftView, type ViewMessage } from '../messages';
import { addException, driftExceptions } from './design-config';
import { driftOf } from './design-view';
import { withSelectors } from './rule-selector';
import type { fileEdits } from './file-edits';

type Edits = Pick<ReturnType<typeof fileEdits>, 'colourDrift' | 'textDrift' | 'buttonScan' | 'typeScan' | 'driftLink' | 'designScan'>;

type Deps = { root: string; edits: Edits; post: (message: ViewMessage) => unknown; written: (out: Awaited<ReturnType<Edits['driftLink']>>) => Promise<unknown>; designShown: () => Promise<unknown> };

export function driftHost({ root, edits, post, written, designShown }: Deps) {
  const scans: Record<DriftScope, () => Promise<Drift>> = {
    [DriftScope.Colour]: async () => edits.colourDrift(await driftExceptions(root)),
    [DriftScope.Text]: async () => edits.textDrift(await driftExceptions(root))
  };

  async function located(view: DriftView): Promise<DriftView> {
    const styles = await Promise.all(view.styles.map(async (style) => ({ ...style, occurrences: await withSelectors(root, style.occurrences) })));

    return { ...view, styles };
  }

  async function show() {
    const loc = await located(driftOf(await scans[DriftScope.Colour]()));
    post({ kind: ToView.Drift, ...loc });
    const text = await edits.textDrift(await driftExceptions(root));
    post({ kind: ToView.TextDrift, ...(await located(driftOf(text))), repeated: text.repeated });
    post({ kind: ToView.Buttons, report: await edits.buttonScan(await driftExceptions(root)) });
    post({ kind: ToView.Typography, rows: await edits.typeScan() });
  }

  async function link(scope: DriftScope, token: string, at?: DriftPlace) {
    const { styles } = await scans[scope]();
    await written(await edits.driftLink(occurrencesAt(styles, token, at)));
    await designShown();
  }

  async function except(scope: DriftScope, token: string, at: DriftPlace) {
    const [found] = occurrencesAt((await scans[scope]()).styles, token, at);
    if (found) {
      await addException(root, { file: found.file, context: found.context, literal: found.literal });
    }
    await show();
  }

  async function exceptButton(at: DriftPlace) {
    const found = (await edits.buttonScan(await driftExceptions(root))).detached.find((d) => d.file === at.file && d.line === at.line && d.col === at.col);
    if (found) {
      await addException(root, { file: found.file, context: found.context, literal: `<${found.tag}` });
    }
    await show();
  }

  return { show, link, except, exceptButton };
}
