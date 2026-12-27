import type { Row } from '../host/data/data-model';

export function matchingRows(rows: Row[], columns: string[], query: string): Row[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return rows;
  }

  return rows.filter((row) => {
    const line = columns.map((column) => String(row[column] ?? '')).join(' ').toLowerCase();

    return words.every((word) => line.includes(word));
  });
}
