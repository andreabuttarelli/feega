import { liveAtOf, reader } from '@feega/live-edit/live-ask';
import type { LiteralWritten } from '@feega/live-edit/literal-text';
import { FormatKind, Outcome, describeFormat, formatOf, rewriteFormat, type FormatEdit } from '@feega/site-text/i18n-format';
import { Editability } from './editability';
import { spotAt, type Spot } from './element-spot';
import type { Probe } from './agency-types';
import type { LocaleAsk } from './translations';

export type FormatInfo = { description: string; kind: FormatKind; locale: string | null; currency: string | null; value: string; options: Record<string, string> };

const NOT_THERE = 'Cannot find this text in the file';
const GONE = 'The text changed in the file. Reload and try again';

export function formatProbe(spot: Spot, context: LocaleAsk): Partial<Probe> | null {
  const found = spot.inner === null ? null : formatOf(spot.inner);
  if (!found || found.outcome === Outcome.NotFormat) {
    return null;
  }
  if (found.outcome === Outcome.Locked) {
    return { hint: found.hint, formatHint: found.hint };
  }
  const { format } = found;
  const info: FormatInfo = { description: describeFormat(format, context.lang ?? null), kind: format.kind, locale: format.locale, currency: format.currency, value: format.value, options: format.options };

  return { format: info, editability: Editability.Text, text: format.value, tag: spot.tag };
}

export async function formatWritten(root: string, at: string, edit: FormatEdit): Promise<LiteralWritten> {
  const read = reader(root);
  const place = liveAtOf(at);
  const spot = await spotAt(read, at);
  const file = place ? await read(place.file) : null;
  if (!place || !spot || spot.inner === null || file === null) {
    return { ok: false, reason: NOT_THERE };
  }
  const out = rewriteFormat(spot.inner, edit);
  if (!out.ok) {
    return out;
  }
  const start = spot.innerStart;
  if (file.slice(start, start + spot.inner.length) !== spot.inner) {
    return { ok: false, reason: GONE };
  }
  const after = file.slice(0, start) + out.inner + file.slice(start + spot.inner.length);

  return { ok: true, changes: after === file ? [] : [{ path: place.file, before: file, after }] };
}
