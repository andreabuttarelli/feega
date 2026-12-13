import { occurrencesAt, type Drift, type Exception, type Occurrence } from '@feega/live-edit/unlinked-colours';
import { DriftScope, ToView, type DriftPlace, type DriftView, type ViewMessage } from '../messages';
import { LinkAction, matching, NOTHING_MATCHES, type LinkAsk, type Linked, DriftKind } from './agent-loop/unlinked';
import { driftExceptions, ExceptionOp } from './design-config';
import { driftOf } from './design-view';
import { withSelectors } from './rule-selector';
import type { fileEdits } from './file-edits';

type Edits = Pick<ReturnType<typeof fileEdits>, 'colourDrift' | 'textDrift' | 'buttonScan' | 'typeScan' | 'driftLink' | 'driftExceptions' | 'designScan'>;

type Written = Awaited<ReturnType<Edits['driftLink']>>;

type Deps = { root: string; edits: Edits; post: (message: ViewMessage) => unknown; written: (out: Written) => Promise<Written>; designShown: () => Promise<unknown> };

const SCOPE_OF: Record<DriftKind, DriftScope> = {
  [DriftKind.Colour]: DriftScope.Colour,
  [DriftKind.Text]: DriftScope.Text
};

const exceptionOf = ({ file, context, literal }: Occurrence): Exception => ({ file, context, literal });

export function driftHost({ root, edits, post, written, designShown }: Deps) {
  const scans: Record<DriftScope, (exceptions: Exception[]) => Promise<Drift>> = {
    [DriftScope.Colour]: (exceptions) => edits.colourDrift(exceptions),
    [DriftScope.Text]: (exceptions) => edits.textDrift(exceptions)
  };

  async function located(view: DriftView): Promise<DriftView> {
    const styles = await Promise.all(view.styles.map(async (style) => ({ ...style, occurrences: await withSelectors(root, style.occurrences) })));

    return { ...view, styles };
  }

  async function show() {
    const exceptions = await driftExceptions(root);
    post({ kind: ToView.Drift, ...(await located(driftOf(await scans[DriftScope.Colour]([]), exceptions))) });
    const text = await edits.textDrift([]);
    post({ kind: ToView.TextDrift, ...(await located(driftOf(text, exceptions))), repeated: text.repeated });
    post({ kind: ToView.Buttons, report: await edits.buttonScan(exceptions) });
    post({ kind: ToView.Typography, rows: await edits.typeScan() });
  }

  async function link(scope: DriftScope, token: string, at?: DriftPlace) {
    const { styles } = await scans[scope](await driftExceptions(root));
    await written(await edits.driftLink(occurrencesAt(styles, token, at)));
    await designShown();
  }

  async function except(scope: DriftScope, token: string, at: DriftPlace) {
    const [found] = occurrencesAt((await scans[scope](await driftExceptions(root))).styles, token, at);
    if (found) {
      await written(await edits.driftExceptions(ExceptionOp.Add, [exceptionOf(found)]));
    }
    await show();
  }

  async function restore(scope: DriftScope, token: string, at: DriftPlace) {
    const [found] = occurrencesAt((await scans[scope]([])).styles, token, at);
    if (found) {
      await written(await edits.driftExceptions(ExceptionOp.Restore, [exceptionOf(found)]));
    }
    await show();
  }

  async function exceptButton(at: DriftPlace) {
    const found = (await edits.buttonScan(await driftExceptions(root))).detached.find((d) => d.file === at.file && d.line === at.line && d.col === at.col);
    if (found) {
      await written(await edits.driftExceptions(ExceptionOp.Add, [{ file: found.file, context: found.context, literal: `<${found.tag}` }]));
    }
    await show();
  }

  async function apply(ask: LinkAsk): Promise<Linked> {
    const { styles } = await scans[SCOPE_OF[ask.kind ?? DriftKind.Colour]](await driftExceptions(root));
    const found = matching(styles.flatMap((style) => style.occurrences), ask);
    if (!found.length) {
      return { ok: false, reason: NOTHING_MATCHES };
    }
    const out = await written(ask.action === LinkAction.Except ? await edits.driftExceptions(ExceptionOp.Add, found.map(exceptionOf)) : await edits.driftLink(found));
    await designShown();

    return out.ok ? { ok: true, changed: found.length } : out;
  }

  return { show, link, except, restore, exceptButton, apply };
}
