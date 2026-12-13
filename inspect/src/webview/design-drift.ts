import type { DriftOccurrence, DriftStyle, DriftView } from '../messages';

export const unlinkedTotal = (drift: DriftView | null): number => drift?.styles.reduce((sum, style) => sum + style.occurrences.length, 0) ?? 0;

export const totalLabel = (count: number): string => (count === 1 ? '1 unlinked colour' : `${count} unlinked colours`);

export const badgeLabel = (count: number): string => `${count} unlinked`;

export const driftFor = (drift: DriftView | null, token: string | undefined): DriftStyle | null => drift?.styles.find((style) => style.token === token) ?? null;

export const placeLabel = (o: DriftOccurrence): string => `${o.file}:${o.line}`;

export const openAt = (o: DriftOccurrence): string => `${o.file}:${o.line}:${o.col}`;
