export function wholeRows(room: number, row: number): number {
  return Math.max(1, Math.floor(room / row)) * row;
}
