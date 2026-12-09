import { describe, expect, it } from 'vitest';
import type { ProjectFiles } from './i18n-files';
import { tableOf, missingLocales, writeCell, type Table } from './i18n-table';

const filesOf = (tree: Record<string, string>): ProjectFiles => ({ read: (path) => tree[path] ?? null, paths: Object.keys(tree) });

const EN = '{\n    "Hero": {\n        "title": "Plan your launch",\n        "cta": "Start free"\n    },\n    "Footer": {\n        "greeting": "Hello {name}",\n        "pricing": "Pricing"\n    }\n}\n';
const IT = '{\n    "Hero": {\n        "title": "Pianifica il lancio"\n    },\n    "Footer": {\n        "greeting": "Ciao {name}",\n        "pricing": ""\n    }\n}\n';
const NEXT = { 'messages/en.json': EN, 'messages/it.json': IT };

const rowOf = (table: Table, key: string) => table.rows.find((row) => row.key === key)!;

describe('the translations table model', () => {
  it('lists one row per key with a cell for every language', () => {
    const table = tableOf(filesOf(NEXT), 'en');

    expect(table.locales).toEqual(['en', 'it']);
    expect(table.rows.map((row) => row.key)).toEqual(['Hero.title', 'Hero.cta', 'Footer.greeting', 'Footer.pricing']);
    expect(rowOf(table, 'Hero.title')).toMatchObject({ group: 'Hero', cells: { en: { file: 'messages/en.json', key: 'Hero.title', value: 'Plan your launch' }, it: { file: 'messages/it.json', value: 'Pianifica il lancio' } } });
  });

  it('puts the default language first and sorts the others', () => {
    const tree = { ...NEXT, 'messages/de.json': '{}' };

    expect(tableOf(filesOf(tree), 'it').locales).toEqual(['it', 'de', 'en']);
    expect(tableOf(filesOf(tree), null).locales).toEqual(['de', 'en', 'it']);
  });

  it('flags a key absent from a language and an empty translation as missing', () => {
    const table = tableOf(filesOf(NEXT), 'en');

    expect(missingLocales(rowOf(table, 'Hero.cta'))).toEqual(['it']);
    expect(missingLocales(rowOf(table, 'Footer.pricing'))).toEqual(['it']);
    expect(missingLocales(rowOf(table, 'Hero.title'))).toEqual([]);
    expect(rowOf(table, 'Hero.cta').cells.it).toMatchObject({ file: 'messages/it.json', value: null });
  });

  it('lists a key that only a secondary language has', () => {
    const table = tableOf(filesOf({ ...NEXT, 'messages/it.json': IT.replace('"Hero": {', '"Hero": {\n        "extra": "Solo qui",') }), 'en');

    expect(rowOf(table, 'Hero.extra')).toMatchObject({ cells: { en: { value: null }, it: { value: 'Solo qui' } } });
    expect(missingLocales(rowOf(table, 'Hero.extra'))).toEqual(['en']);
  });

  it('ignores the inlang schema line and groups flat keys under none', () => {
    const flat = (title: string) => `{\n  "$schema": "https://inlang.com/schema/inlang-message-format",\n  "hero_title": "${title}"\n}\n`;
    const table = tableOf(filesOf({ 'messages/en.json': flat('Hi'), 'messages/it.json': flat('Ciao') }), 'en');

    expect(table.rows.map((row) => [row.key, row.group])).toEqual([['hero_title', '']]);
  });

  it('keeps the namespaces of one language apart', () => {
    const table = tableOf(filesOf({ 'locales/en/common.json': '{"save":"Save"}', 'locales/it/common.json': '{"save":"Salva"}', 'locales/en/hero.json': '{"save":"Hero save"}', 'locales/it/hero.json': '{}' }), 'en');

    expect(table.rows.map((row) => [row.key, row.group])).toEqual([['common:save', 'common'], ['hero:save', 'hero']]);
    expect(rowOf(table, 'hero:save').cells.it).toMatchObject({ file: 'locales/it/hero.json', key: 'save', value: null });
  });
});

describe('writing a cell', () => {
  const files = filesOf(NEXT);
  const table = tableOf(files, 'en');
  const idOf = (key: string) => rowOf(table, key).id;

  it('replaces the value and leaves the rest of the file as it was', () => {
    const out = writeCell(files, table, { row: idOf('Hero.title'), locale: 'it', value: 'Lancia il progetto' });

    expect(out).toEqual({ ok: true, change: { path: 'messages/it.json', before: IT, after: IT.replace('Pianifica il lancio', 'Lancia il progetto') } });
  });

  it('fills an empty value in place', () => {
    const out = writeCell(files, table, { row: idOf('Footer.pricing'), locale: 'it', value: 'Prezzi' });

    expect(out).toMatchObject({ ok: true, change: { after: IT.replace('"pricing": ""', '"pricing": "Prezzi"') } });
  });

  it('adds a missing key to the file of that language with the same indentation', () => {
    const out = writeCell(files, table, { row: idOf('Hero.cta'), locale: 'it', value: 'Inizia gratis' });

    expect(out).toMatchObject({ ok: true, change: { path: 'messages/it.json', after: IT.replace('"title": "Pianifica il lancio"\n', '"title": "Pianifica il lancio",\n        "cta": "Inizia gratis"\n') } });
    const after = (out as { change: { after: string } }).change.after;
    expect(tableOf(filesOf({ ...NEXT, 'messages/it.json': after }), 'en').rows.find((row) => row.key === 'Hero.cta')?.cells.it.value).toBe('Inizia gratis');
  });

  it('creates the group when the language file lacks it', () => {
    const bare = filesOf({ 'messages/en.json': EN, 'messages/it.json': '{\n    "Hero": {\n        "title": "Ciao"\n    }\n}\n' });
    const out = writeCell(bare, tableOf(bare, 'en'), { row: tableOf(bare, 'en').rows.find((row) => row.key === 'Footer.pricing')!.id, locale: 'it', value: 'Prezzi' });

    expect(out).toMatchObject({ ok: true, change: { after: '{\n    "Hero": {\n        "title": "Ciao"\n    },\n    "Footer": {\n        "pricing": "Prezzi"\n    }\n}\n' } });
  });

  it('adds a flat key after the last one', () => {
    const flat = filesOf({ 'messages/en.json': '{\n  "a": "A",\n  "b": "B"\n}\n', 'messages/it.json': '{\n  "a": "Ah"\n}\n' });
    const out = writeCell(flat, tableOf(flat, 'en'), { row: tableOf(flat, 'en').rows[1].id, locale: 'it', value: 'Bi' });

    expect(out).toMatchObject({ ok: true, change: { after: '{\n  "a": "Ah",\n  "b": "Bi"\n}\n' } });
  });

  it('keeps the placeholders of the text it translates', () => {
    expect(writeCell(files, table, { row: idOf('Footer.greeting'), locale: 'it', value: 'Ciao {nome}' })).toMatchObject({ ok: false });
    expect(writeCell(files, table, { row: idOf('Footer.greeting'), locale: 'it', value: 'Salve {name}' })).toMatchObject({ ok: true });
  });

  it('takes the placeholders of the default language for a cell that has none yet', () => {
    const lacking = filesOf({ ...NEXT, 'messages/it.json': '{}' });
    const row = tableOf(lacking, 'en').rows.find((one) => one.key === 'Footer.greeting')!.id;

    expect(writeCell(lacking, tableOf(lacking, 'en'), { row, locale: 'it', value: 'Ciao' })).toMatchObject({ ok: false });
    expect(writeCell(lacking, tableOf(lacking, 'en'), { row, locale: 'it', value: 'Ciao {name}' })).toMatchObject({ ok: true });
  });

  it('refuses an empty value, an unknown row and a language without a file', () => {
    expect(writeCell(files, table, { row: idOf('Hero.title'), locale: 'it', value: '  ' })).toMatchObject({ ok: false });
    expect(writeCell(files, table, { row: 'nope', locale: 'it', value: 'x' })).toMatchObject({ ok: false });
    expect(writeCell(files, table, { row: idOf('Hero.title'), locale: 'fr', value: 'x' })).toMatchObject({ ok: false });
  });
});
