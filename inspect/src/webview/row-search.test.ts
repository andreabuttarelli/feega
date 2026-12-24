import { describe, expect, it } from 'vitest';
import { matchingRows } from './row-search';

const rows = [
  { name: 'Ada', source: 'organic', value: 40 },
  { name: 'Bruno', source: 'ads', value: 55 },
  { name: 'Chiara', source: 'organic', value: 70 }
];
const columns = ['name', 'source', 'value'];

describe('table search', () => {
  it('keeps every row for an empty query', () => {
    expect(matchingRows(rows, columns, '  ')).toHaveLength(3);
  });

  it('matches any shown column, ignoring case', () => {
    expect(matchingRows(rows, columns, 'ORGANIC').map((row) => row.name)).toEqual(['Ada', 'Chiara']);
  });

  it('needs every word to match', () => {
    expect(matchingRows(rows, columns, 'organic 70').map((row) => row.name)).toEqual(['Chiara']);
  });

  it('finds numbers', () => {
    expect(matchingRows(rows, columns, '55').map((row) => row.name)).toEqual(['Bruno']);
  });
});
