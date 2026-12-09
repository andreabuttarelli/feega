import { describe, expect, it } from 'vitest';
import type { Row, Table } from '@feega/site-text/i18n-table';
import { RowFilter, columnsShown, groupsOf, moveColumn, reconcile, rowOfCell, rowsShown, toggleColumn } from './translations-view';

const cell = (value: string | null, locale: string, key: string) => ({ file: `messages/${locale}.json`, key, value });
const row = (key: string, en: string | null, it: string | null, de: string | null = 'x'): Row => ({ id: `|${key}`, key, group: key.split('.')[0], cells: { en: cell(en, 'en', key), it: cell(it, 'it', key), de: cell(de, 'de', key) } });

const TABLE: Table = { locales: ['en', 'it', 'de'], rows: [row('Hero.title', 'Plan', 'Pianifica'), row('Hero.cta', 'Start', null), row('Footer.pricing', 'Pricing', 'Prezzi', null), row('Footer.about', 'About', 'Chi siamo')] };

describe('the columns of the translations table', () => {
  it('shows every language, in table order, until told otherwise', () => {
    expect(columnsShown(reconcile(null, TABLE.locales))).toEqual(['en', 'it', 'de']);
  });

  it('hides and shows a language', () => {
    const hidden = toggleColumn(reconcile(null, TABLE.locales), 'it');

    expect(columnsShown(hidden)).toEqual(['en', 'de']);
    expect(columnsShown(toggleColumn(hidden, 'it'))).toEqual(['en', 'it', 'de']);
  });

  it('keeps one language visible', () => {
    const one = toggleColumn(toggleColumn(reconcile(null, TABLE.locales), 'it'), 'de');

    expect(columnsShown(toggleColumn(one, 'en'))).toEqual(['en']);
  });

  it('moves a language left or right and stops at the ends', () => {
    const prefs = reconcile(null, TABLE.locales);

    expect(columnsShown(moveColumn(prefs, 'de', -1))).toEqual(['en', 'de', 'it']);
    expect(columnsShown(moveColumn(prefs, 'en', -1))).toEqual(['en', 'it', 'de']);
    expect(columnsShown(moveColumn(prefs, 'de', 1))).toEqual(['en', 'it', 'de']);
  });

  it('keeps the choice when the files gain a language, and drops one that went away', () => {
    const prefs = moveColumn(toggleColumn(reconcile(null, TABLE.locales), 'it'), 'de', -1);

    expect(columnsShown(reconcile(prefs, ['en', 'it', 'de', 'fr']))).toEqual(['en', 'de', 'fr']);
    expect(columnsShown(reconcile(prefs, ['en', 'it']))).toEqual(['en']);
  });
});

describe('the rows of the translations table', () => {
  const all = columnsShown(reconcile(null, TABLE.locales));

  it('lists every row without a filter', () => {
    expect(rowsShown(TABLE.rows, { query: '', filter: RowFilter.All, columns: all }).map((r) => r.key)).toEqual(['Hero.title', 'Hero.cta', 'Footer.pricing', 'Footer.about']);
  });

  it('searches the key and the text of the shown languages', () => {
    const find = (query: string, columns = all) => rowsShown(TABLE.rows, { query, filter: RowFilter.All, columns }).map((r) => r.key);

    expect(find('footer')).toEqual(['Footer.pricing', 'Footer.about']);
    expect(find('PREZZI')).toEqual(['Footer.pricing']);
    expect(find('prezzi', ['en'])).toEqual([]);
  });

  it('keeps only the rows missing a shown language', () => {
    expect(rowsShown(TABLE.rows, { query: '', filter: RowFilter.Missing, columns: all }).map((r) => r.key)).toEqual(['Hero.cta', 'Footer.pricing']);
    expect(rowsShown(TABLE.rows, { query: '', filter: RowFilter.Missing, columns: ['en', 'it'] }).map((r) => r.key)).toEqual(['Hero.cta']);
  });

  it('groups the rows by namespace in file order', () => {
    expect(groupsOf(TABLE.rows).map((g) => [g.name, g.rows.length])).toEqual([['Hero', 2], ['Footer', 2]]);
  });

  it('finds the row of the selected text by its file and key', () => {
    expect(rowOfCell(TABLE, { file: 'messages/it.json', key: 'Footer.about' })).toBe('|Footer.about');
    expect(rowOfCell(TABLE, { file: 'messages/it.json', key: 'Nope' })).toBeNull();
  });
});
