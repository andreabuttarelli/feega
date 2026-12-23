import { parseSheets, LIGHT, type Sheet } from './css-tokens';
import { Kind as DesignKind, planDesign, scanDesign, type Item } from './design-system';
import type { FileChange, ReadFile } from './files';
import { colourOf } from './token-colour';
import type { Home } from './token-home';
import { DiffAction, Kind, type DiffRow, type ImportRow, type ImportToken, type Skipped } from './import-kinds';

export { DiffAction, Kind, type DiffRow, type ImportRow, type ImportToken, type Skipped };

const squeezed = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();

const comparable = (kind: Kind, value: string) => (kind === Kind.Color ? (colourOf(value) ?? squeezed(value)) : squeezed(value));

function codeValue(item: Item | undefined, mode: string | undefined): string | null {
  const token = item?.token;
  if (!token) {
    return null;
  }

  return mode ? (token.modes[mode]?.raw ?? null) : token.raw;
}

export function diffTokens(tokens: ImportToken[], items: Item[]): DiffRow[] {
  const byName = new Map(items.filter((item) => item.token).map((item) => [item.token!.name, item]));

  return tokens.map(({ name, kind, value, mode }) => {
    const code = codeValue(byName.get(name), mode);
    const action = code === null ? DiffAction.Add : comparable(kind, code) === comparable(kind, value) ? DiffAction.Skip : DiffAction.Update;

    return { name, kind, mode, figma: value, code, action };
  });
}

const NO_SHEET = 'no stylesheet with tokens';

type Text = Map<string, string>;

const readerOf = (texts: Text): ReadFile => async (path) => texts.get(path) ?? null;

const sheetsOf = (texts: Text): Sheet[] => [...texts].map(([path, text]) => ({ path, text }));

function offsetOf(text: string, line: number, column: number): number {
  let offset = 0;
  for (let i = 1; i < line; i++) {
    offset = text.indexOf('\n', offset) + 1;
  }

  return offset + column;
}

const INDENT = '  ';

function declared(text: string, closeAt: number, name: string, value: string): string {
  const lineStart = text.lastIndexOf('\n', closeAt - 1) + 1;
  const lead = text.slice(lineStart, closeAt);
  if (/^\s*$/.test(lead)) {
    return `${text.slice(0, lineStart)}${lead}${INDENT}${name}: ${value};\n${text.slice(lineStart)}`;
  }

  return `${text.slice(0, closeAt)}${name}: ${value}; ${text.slice(closeAt)}`;
}

function added(texts: Text, row: ImportRow): Skipped | null {
  const mode = row.mode ?? LIGHT;
  const { blocks } = parseSheets(sheetsOf(texts));
  const block = blocks.find((b) => b.mode.toLowerCase() === mode.toLowerCase());
  if (!blocks.length) {
    return { name: row.name, mode: row.mode, reason: NO_SHEET };
  }
  if (!block) {
    return { name: row.name, mode: row.mode, reason: `no ${mode} block in the stylesheets` };
  }
  const text = texts.get(block.close.file) ?? '';
  texts.set(block.close.file, declared(text, offsetOf(text, block.close.line, block.close.column), row.name, row.value));

  return null;
}

async function updated(texts: Text, items: Item[], row: ImportRow): Promise<Skipped | null> {
  const planned = await planDesign(readerOf(texts), items, { id: `${idKind(items, row.name)}:${row.name}`, value: row.value, mode: row.mode });
  if (!planned.ok) {
    return { name: row.name, mode: row.mode, reason: planned.reason };
  }
  for (const change of planned.changes) {
    texts.set(change.path, change.after);
  }

  return null;
}

const idKind = (items: Item[], name: string): string => items.find((item) => item.token?.name === name)?.kind ?? DesignKind.Other;

const isLight = (mode: string | undefined) => !mode || mode.toLowerCase() === LIGHT.toLowerCase();

const declarations = (rows: ImportRow[]) => rows.map((row) => `${INDENT}${row.name}: ${row.value};\n`).join('');

function rendered(before: string, rows: ImportRow[]): string {
  const modes = [...new Set(rows.filter((row) => !isLight(row.mode)).map((row) => row.mode!))];
  const blocks = [`:root {\n${declarations(rows.filter((row) => isLight(row.mode)))}}\n`, ...modes.map((mode) => `.${mode.toLowerCase()} {\n${declarations(rows.filter((row) => row.mode === mode))}}\n`)];

  return `${before}${before ? '\n' : ''}${blocks.join('\n')}`;
}

export async function planImport(sheets: Sheet[], rows: ImportRow[], home: Home | null = null): Promise<{ changes: FileChange[]; skipped: Skipped[] }> {
  const original: Text = new Map(sheets.map((s) => [s.path, s.text]));
  const texts: Text = new Map(original);
  const homeless = !parseSheets(sheetsOf(texts)).blocks.length;
  const planting = homeless && home !== null && rows.length > 0;
  if (planting) {
    const before = original.get(home!.path) ?? '';
    original.set(home!.path, before);
    texts.set(home!.path, rendered(before, rows));
    original.set(home!.wire.path, home!.wire.before);
    texts.set(home!.wire.path, home!.wire.after);
  }
  const skipped: Skipped[] = [];

  for (const row of planting ? [] : rows) {
    const items = scanDesign(sheetsOf(texts));
    const exists = codeValue(items.find((item) => item.token?.name === row.name), row.mode) !== null;
    const miss = exists ? await updated(texts, items, row) : added(texts, row);
    if (miss) {
      skipped.push(miss);
    }
  }

  const changes = [...texts].filter(([path, after]) => after !== original.get(path)).map(([path, after]) => ({ path, before: original.get(path)!, after }));

  return { changes, skipped };
}
