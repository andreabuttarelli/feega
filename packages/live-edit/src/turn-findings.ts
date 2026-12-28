import type { Sheet } from './css-tokens';
import { scanButtons } from './detached-buttons';
import { unknownVariants } from './unknown-variants';
import { isExcepted, scanUnlinked, type Drift, type Exception } from './unlinked-colours';
import { scanUnlinkedScales } from './unlinked-scales';
import { scanUnlinkedText } from './unlinked-text';

export enum FindingKind {
  Colour = 'colour',
  Text = 'text',
  Scale = 'scale',
  Button = 'button',
  Variant = 'variant'
}

export type Finding = { kind: FindingKind; file: string; line: number; col: number; literal: string; text: string; context: string; replacement: string | null; message: string };

export type ChangedFile = { path: string; before: string | null; after: string };

const inDrift = (kind: FindingKind, drift: Drift): Finding[] =>
  drift.styles.flatMap((style) =>
    style.occurrences.map(({ file, line, col, literal, text, context, replacement }) => ({ kind, file, line, col, literal, text, context, replacement, message: `${literal} is not from the design system: use ${replacement}` }))
  );

const inButtons = (files: Sheet[], exceptions: Exception[]): Finding[] => {
  const { reference, detached } = scanButtons(files, exceptions);

  return detached.map(({ file, line, col, tag, label, context }) => ({ kind: FindingKind.Button, file, line, col, literal: `<${tag}`, text: `<${tag}`, context, replacement: null, message: `<${tag}> "${label}" does not use the shared ${reference!.name}` }));
};

const inVariants = (files: Sheet[], exceptions: Exception[]): Finding[] =>
  unknownVariants(files)
    .filter((one) => !isExcepted(exceptions, one.file, one.context, one.literal))
    .map(({ file, line, col, literal, context, component, prop, value, options }) => ({ kind: FindingKind.Variant, file, line, col, literal, text: literal, context, replacement: null, message: `<${component} ${prop}="${value}"> does not exist: ${options.join(' or ')}` }));

const allFindings = (files: Sheet[], exceptions: Exception[]): Finding[] => [
  ...inDrift(FindingKind.Colour, scanUnlinked(files, exceptions)),
  ...inDrift(FindingKind.Text, scanUnlinkedText(files, exceptions)),
  ...inDrift(FindingKind.Scale, scanUnlinkedScales(files, exceptions)),
  ...inButtons(files, exceptions),
  ...inVariants(files, exceptions)
];

const keyOf = ({ kind, file, literal }: Finding) => `${kind}\n${file}\n${literal}`;

function startOf(files: Sheet[], changes: ChangedFile[]): Sheet[] {
  const changed = new Map(changes.map((change) => [change.path, change.before]));

  return files.flatMap((file) => {
    if (!changed.has(file.path)) {
      return [file];
    }
    const before = changed.get(file.path);

    return typeof before === 'string' ? [{ path: file.path, text: before }] : [];
  });
}

export function turnFindings(after: Sheet[], changes: ChangedFile[], exceptions: Exception[]): Finding[] {
  const touched = new Set(changes.map((change) => change.path));
  const old = new Map<string, number>();
  for (const found of allFindings(startOf(after, changes), exceptions)) {
    old.set(keyOf(found), (old.get(keyOf(found)) ?? 0) + 1);
  }

  return allFindings(after, exceptions).filter((found) => {
    const left = old.get(keyOf(found)) ?? 0;
    old.set(keyOf(found), left - 1);

    return touched.has(found.file) && left <= 0;
  });
}
