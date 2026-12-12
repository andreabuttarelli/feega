import { Severity } from '../webview/swarm-scenario';

export enum ReviewStatus {
  Open = 'open',
  MaybeFixed = 'maybe-fixed',
  Resolved = 'resolved'
}

export type ReviewDraft = { route: string; persona: string; device?: string; selector?: string; source?: string; text: string; severity: Severity };

export type ReviewNote = ReviewDraft & { id: string; status: ReviewStatus; at: number; fixedAt?: number };

export const REVIEWS_FILE = '.feega/reviews.json';

const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';
const oneOf = <T extends string>(values: Record<string, T>, value: unknown): T | null => (Object.values(values).find((one) => one === value) as T | undefined) ?? null;

function noteOf(raw: unknown): ReviewNote | null {
  const row = raw as Record<string, unknown> | null;
  if (typeof row !== 'object' || row === null || !isText(row.id) || !isText(row.route) || !isText(row.persona) || !isText(row.text) || typeof row.at !== 'number') {
    return null;
  }
  const severity = oneOf(Severity, row.severity);
  const status = oneOf(ReviewStatus, row.status);
  if (severity === null || status === null) {
    return null;
  }
  const optional = (key: string) => (isText(row[key]) ? { [key]: row[key] as string } : {});

  return { id: row.id, route: row.route, persona: row.persona, text: row.text, severity, status, at: row.at, ...optional('device'), ...optional('selector'), ...optional('source'), ...(typeof row.fixedAt === 'number' ? { fixedAt: row.fixedAt } : {}) };
}

export function parseReviews(text: string): ReviewNote[] {
  try {
    const raw = JSON.parse(text);

    return Array.isArray(raw) ? raw.flatMap((one) => noteOf(one) ?? []) : [];
  } catch {
    return [];
  }
}

export const serializeReviews = (notes: ReviewNote[]): string => `${JSON.stringify(notes, null, 2)}\n`;

export const addNote = (notes: ReviewNote[], draft: ReviewDraft, id: string, at: number): ReviewNote[] => [...notes, { ...draft, id, status: ReviewStatus.Open, at }];

export const setStatus = (notes: ReviewNote[], id: string, status: ReviewStatus): ReviewNote[] => notes.map((note) => (note.id === id ? { ...note, status } : note));

const fileOf = (source: string | undefined) => source?.split(':')[0];

export function markMaybeFixed(notes: ReviewNote[], file: string, now: number, routesOfFile: string[] = []): ReviewNote[] {
  return notes.map((note) => {
    const touched = note.source ? fileOf(note.source) === file : routesOfFile.includes(note.route);

    return note.status === ReviewStatus.Open && touched ? { ...note, status: ReviewStatus.MaybeFixed, fixedAt: now } : note;
  });
}

export function reviewPrompt(route: string, persona: string, device: string, notes: ReviewNote[]): string {
  const mine = notes.filter((note) => note.route === route && note.persona === persona && note.status !== ReviewStatus.Resolved);

  return [
    `Review ${route} again as the persona ${persona} on ${device}: call feega_review_screen with route ${route}, persona ${persona} and device ${device}.`,
    'Earlier notes, now maybe fixed. Look at the new screen and check each one:',
    ...mine.map((note) => `- ${note.id}: ${note.text}${note.source ? ` (${note.source})` : ''}`),
    'For each note that is fixed, call feega_review_note with its id and status resolved. For each that is not, call it with its id and the updated text. Add new notes for new problems.'
  ].join('\n');
}
