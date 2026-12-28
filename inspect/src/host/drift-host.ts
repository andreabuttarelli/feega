import { occurrencesAt, type Drift, type Exception, type Occurrence } from '@feega/live-edit/unlinked-colours';
import { DriftScope, ToView, type DriftPlace, type DriftView, type ViewMessage } from '../messages';
import { LinkAction, matching, NOTHING_MATCHES, type LinkAsk, type Linked, DriftKind } from './agent-loop/unlinked';
import { driftExceptions, ExceptionOp } from './design-config';
import { driftOf } from './design-view';
import { withSelectors } from './rule-selector';
import type { DesignPass, fileEdits } from './file-edits';

type Edits = Pick<ReturnType<typeof fileEdits>, 'colourDrift' | 'textDrift' | 'scaleDrift' | 'buttonScan' | 'driftLink' | 'driftExceptions'>;

type Written = Awaited<ReturnType<Edits['driftLink']>>;

type Deps = { root: () => string; edits: () => Edits; post: (message: ViewMessage) => unknown; written: (out: Written) => Promise<Written>; designShown: () => Promise<unknown> };

const SCOPE_OF: Record<DriftKind, DriftScope> = {
  [DriftKind.Colour]: DriftScope.Colour,
  [DriftKind.Text]: DriftScope.Text,
  [DriftKind.Scale]: DriftScope.Scale
};

const exceptionOf = ({ file, context, literal }: Occurrence): Exception => ({ file, context, literal });

export function driftHost({ root: rootNow, edits: editsNow, post, written, designShown }: Deps) {
  const scans: Record<DriftScope, (exceptions: Exception[]) => Promise<Drift>> = {
    [DriftScope.Colour]: (exceptions) => editsNow().colourDrift(exceptions),
    [DriftScope.Text]: (exceptions) => editsNow().textDrift(exceptions),
    [DriftScope.Scale]: (exceptions) => editsNow().scaleDrift(exceptions)
  };

  async function located(view: DriftView): Promise<DriftView> {
    const styles = await Promise.all(view.styles.map(async (style) => ({ ...style, occurrences: await withSelectors(rootNow(), style.occurrences) })));

    return { ...view, styles };
  }

  async function show({ colour, text, scale, buttons, types }: DesignPass, signal?: AbortSignal) {
    const exceptions = await driftExceptions(rootNow());
    const colourView = await located(driftOf(colour, exceptions));
    const textView = await located(driftOf(text, exceptions));
    const scaleView = await located(driftOf(scale, exceptions));
    if (signal?.aborted) {
      return;
    }

    post({ kind: ToView.Drift, ...colourView });
    post({ kind: ToView.TextDrift, ...textView, repeated: text.repeated });
    post({ kind: ToView.ScaleDrift, ...scaleView });
    post({ kind: ToView.Buttons, report: buttons });
    post({ kind: ToView.Typography, rows: types });
  }

  async function link(scope: DriftScope, token: string, at?: DriftPlace) {
    const { styles } = await scans[scope](await driftExceptions(rootNow()));
    await written(await editsNow().driftLink(occurrencesAt(styles, token, at)));
    await designShown();
  }

  async function except(scope: DriftScope, token: string, at: DriftPlace) {
    const [found] = occurrencesAt((await scans[scope](await driftExceptions(rootNow()))).styles, token, at);
    if (found) {
      await written(await editsNow().driftExceptions(ExceptionOp.Add, [exceptionOf(found)]));
    }
    await designShown();
  }

  async function restore(scope: DriftScope, token: string, at: DriftPlace) {
    const [found] = occurrencesAt((await scans[scope]([])).styles, token, at);
    if (found) {
      await written(await editsNow().driftExceptions(ExceptionOp.Restore, [exceptionOf(found)]));
    }
    await designShown();
  }

  async function exceptButton(at: DriftPlace) {
    const found = (await editsNow().buttonScan(await driftExceptions(rootNow()))).detached.find((d) => d.file === at.file && d.line === at.line && d.col === at.col);
    if (found) {
      await written(await editsNow().driftExceptions(ExceptionOp.Add, [{ file: found.file, context: found.context, literal: `<${found.tag}` }]));
    }
    await designShown();
  }

  async function apply(ask: LinkAsk): Promise<Linked> {
    const { styles } = await scans[SCOPE_OF[ask.kind ?? DriftKind.Colour]](await driftExceptions(rootNow()));
    const found = matching(styles.flatMap((style) => style.occurrences), ask);
    if (!found.length) {
      return { ok: false, reason: NOTHING_MATCHES };
    }
    const out = await written(ask.action === LinkAction.Except ? await editsNow().driftExceptions(ExceptionOp.Add, found.map(exceptionOf)) : await editsNow().driftLink(found));
    await designShown();

    return out.ok ? { ok: true, changed: found.length } : out;
  }

  return { show, link, except, restore, exceptButton, apply };
}
