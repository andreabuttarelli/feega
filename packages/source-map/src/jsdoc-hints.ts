import { PropKind, type PropControl } from './prop-model.ts';

type Hints = { min?: number; max?: number; step?: number; unit?: string; control?: string; label?: string; hidden?: boolean };

const MEMBER_DOC = /\/\*\*([\s\S]*?)\*\/\s*(?:readonly\s+)?([A-Za-z_$][\w$]*)\??\s*:/g;
const TAG = /@(\w+)[ \t]*([^@\r\n]*)/g;
const NUMERIC_TAGS = new Set(['min', 'max', 'step']);
const TEXT_TAGS = new Set(['unit', 'control', 'label']);
const FLAG_TAGS = new Set(['hidden']);
const SLIDER_RANGE = { min: 0, max: 100 };

const CONTROLS: Record<string, Partial<PropControl> & { kind: PropKind }> = {
  text: { kind: PropKind.Text },
  textarea: { kind: PropKind.Text, multiline: true },
  number: { kind: PropKind.Number },
  slider: { kind: PropKind.Number, ...SLIDER_RANGE },
  toggle: { kind: PropKind.Toggle },
  color: { kind: PropKind.Color },
  image: { kind: PropKind.Image },
  link: { kind: PropKind.Link },
  font: { kind: PropKind.Font },
  date: { kind: PropKind.Date }
};

function parsedTag(name: string, value: string): Hints {
  if (NUMERIC_TAGS.has(name) && value !== '' && Number.isFinite(Number(value))) {
    return { [name]: Number(value) };
  }
  if (TEXT_TAGS.has(name) && value !== '') {
    return { [name]: value.trim() };
  }

  return FLAG_TAGS.has(name) ? { hidden: true } : {};
}

const cleaned = (value: string) => value.replace(/\*+\/?\s*$/, '').trim();

const hintsOfDoc = (doc: string): Hints => [...doc.matchAll(TAG)].reduce<Hints>((hints, [, name, value]) => ({ ...hints, ...parsedTag(name, cleaned(value)) }), {});

export function hintsOf(source: string): Map<string, Hints> {
  const found = new Map<string, Hints>();
  for (const [, doc, name] of source.matchAll(MEMBER_DOC)) {
    const hints = hintsOfDoc(doc);
    if (Object.keys(hints).length > 0) {
      found.set(name, hints);
    }
  }

  return found;
}

function hinted(control: PropControl, hints: Map<string, Hints>): PropControl {
  const { control: kind, ...rest } = hints.get(control.name) ?? {};
  const forced = kind === undefined ? undefined : CONTROLS[kind];
  const withNested = {
    ...control,
    ...(control.fields && { fields: control.fields.map((field) => hinted(field, hints)) }),
    ...(control.item && { item: hinted(control.item, hints) })
  };

  return { ...withNested, ...forced, ...rest };
}

export function withHints(controls: PropControl[] | null, source: string): PropControl[] | null {
  const hints = hintsOf(source);

  return controls && hints.size > 0 ? controls.map((control) => hinted(control, hints)) : controls;
}
