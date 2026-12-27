export const GRID_COLUMNS = 12;
export const CARD_COLUMNS_MAX = 4;
const SPAN_PER_COLUMN = GRID_COLUMNS / CARD_COLUMNS_MAX;

export const spanOfColumns = (columns: number): number => Math.min(CARD_COLUMNS_MAX, Math.max(1, Math.round(columns))) * SPAN_PER_COLUMN;

export const columnsOfSpan = (span: number): number => Math.min(CARD_COLUMNS_MAX, Math.max(1, Math.round(span / SPAN_PER_COLUMN)));

export const columnsAtPointer = (pointerX: number, cardLeft: number, gridWidth: number): number => Math.min(CARD_COLUMNS_MAX, Math.max(1, Math.round(((pointerX - cardLeft) / gridWidth) * CARD_COLUMNS_MAX)));

export const widerBy = (span: number, step: number): number => spanOfColumns(columnsOfSpan(span) + step);
