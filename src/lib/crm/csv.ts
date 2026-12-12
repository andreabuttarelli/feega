import type { ContactDraft } from './types';

type Field = 'name' | 'company' | 'role' | 'email' | 'website' | 'sourceUrl' | 'profileUrl' | 'country' | 'tags' | 'nextAction' | 'nextActionAt' | 'score' | 'notes';

const COLUMN_FIELDS: Record<string, Field> = {
  name: 'name',
  name_handle: 'name',
  contact: 'name',
  company: 'company',
  role: 'role',
  email: 'email',
  website: 'website',
  url: 'website',
  source_url: 'sourceUrl',
  profile_url: 'profileUrl',
  country: 'country',
  tags: 'tags',
  contact_type: 'tags',
  flags: 'tags',
  next_action: 'nextAction',
  next_action_at: 'nextActionAt',
  score: 'score',
  fit_1_5: 'score',
  notes: 'notes',
  pain_quote: 'notes'
};

const TAG_SEPARATOR = /[;|,]/;
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MIN_SCORE = 1;
const MAX_SCORE = 5;
const EMAIL_COLUMNS = ['email', 'contact_channel', 'contact_route'];
const PROFILE_COLUMN = 'contact_route';
const FIRST_EMAIL_COLUMNS = ['email_first_line', 'email_subject'];
const FIRST_EMAIL_ACTION = 'Send first email';
const IGNORED_COLUMNS = ['id'];

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;

  for (let index = 0; index < text.length; index++) {
    const char = text[index];

    if (quoted) {
      if (char !== '"') {
        cell += char;
      } else if (text[index + 1] === '"') {
        cell += '"';
        index++;
      } else {
        quoted = false;
      }
      continue;
    }

    if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') {
        index++;
      }
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += char;
    }
  }

  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows;
}

const blankToNull = (value: string | undefined) => (value?.trim() ? value.trim() : null);

function scoreOf(value: string | undefined) {
  const score = Number(value);

  return Number.isInteger(score) && score >= MIN_SCORE && score <= MAX_SCORE ? score : null;
}

function emptyDraft(): ContactDraft {
  return { name: '', company: null, role: null, email: null, website: null, sourceUrl: null, profileUrl: null, country: null, tags: [], nextAction: null, nextActionAt: null, score: null, notes: '' };
}

function draftOf(headers: readonly string[], cells: readonly string[]): ContactDraft {
  const draft = emptyDraft();
  const extra: string[] = [];

  headers.forEach((header, index) => {
    const value = cells[index]?.trim() ?? '';
    const field = COLUMN_FIELDS[header];
    if (!value || IGNORED_COLUMNS.includes(header)) {
      return;
    }

    const email = EMAIL_COLUMNS.includes(header) ? value.match(EMAIL)?.[0] : undefined;
    if (email) {
      draft.email = email;
    } else if (header === PROFILE_COLUMN) {
      draft.profileUrl = value;
    } else if (FIRST_EMAIL_COLUMNS.includes(header)) {
      draft.nextAction = FIRST_EMAIL_ACTION;
      extra.push(`${header}: ${value}`);
    } else if (field === 'tags') {
      draft.tags.push(...value.split(TAG_SEPARATOR).map((tag) => tag.trim()).filter(Boolean));
    } else if (field === 'score') {
      draft.score = scoreOf(value);
    } else if (field === 'nextActionAt') {
      draft.nextActionAt = DAY.test(value) ? value : null;
    } else if (field === 'notes') {
      extra.unshift(value);
    } else if (field) {
      draft[field] = value as never;
    } else {
      extra.push(`${header}: ${value}`);
    }
  });

  draft.company ??= blankToNull(draft.name);
  draft.notes = extra.join('\n');

  return draft;
}

export function contactsFromCsv(text: string, defaultDay: string | null = null): { drafts: ContactDraft[]; skipped: number } {
  const [header = [], ...body] = parseCsv(text).filter((row) => row.some((cell) => cell.trim()));
  const headers = header.map((name) => name.trim().toLowerCase());
  const drafts = body.map((cells) => draftOf(headers, cells)).filter((draft) => draft.name).map((draft) => ({ ...draft, nextActionAt: draft.nextActionAt ?? defaultDay }));

  return { drafts, skipped: body.length - drafts.length };
}
