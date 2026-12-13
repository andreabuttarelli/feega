import type { DriftOccurrence, DriftPlace, DriftStyle, DriftView, Source } from '../messages';

export const unlinkedTotal = (drift: DriftView | null): number => drift?.styles.reduce((sum, style) => sum + style.occurrences.length, 0) ?? 0;

export const totalLabel = (count: number): string => (count === 1 ? '1 unlinked colour' : `${count} unlinked colours`);

export const badgeLabel = (count: number): string => `${count} unlinked`;

export const driftFor = (drift: DriftView | null, token: string | undefined): DriftStyle | null => drift?.styles.find((style) => style.token === token) ?? null;

export const placeLabel = (o: DriftOccurrence): string => `${o.file}:${o.line}`;

export const sourceOf = ({ file, line, col }: DriftPlace): Source => ({ file, line, col });

export const exceptedLabel = (count: number): string => `${count} excepted`;

export const styleBadge = (style: DriftStyle): string => (style.occurrences.length ? badgeLabel(style.occurrences.length) : exceptedLabel(style.excepted.length));
