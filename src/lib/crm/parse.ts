import type { Filters } from './board';
import { Stage, isStage } from './stages';
import { EventKind, type ContactDraft } from './types';

type Failure = { ok: false; error: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MIN_SCORE = 1;
const MAX_SCORE = 5;
const LOGGABLE: readonly string[] = [EventKind.EmailSent, EventKind.Reply, EventKind.Call, EventKind.Note];

const text = (form: URLSearchParams, name: string) => form.get(name)?.trim() || null;

const scoreIn = (value: string | null) => {
  const score = Number(value);

  return Number.isInteger(score) && score >= MIN_SCORE && score <= MAX_SCORE ? score : null;
};

export function parseContactForm(form: URLSearchParams): { ok: true; draft: ContactDraft } | Failure {
  const name = text(form, 'name');
  const email = text(form, 'email');
  const day = text(form, 'next_action_at');
  const score = text(form, 'score');

  if (!name) {
    return { ok: false, error: 'Name is required.' };
  }
  if (email && !EMAIL.test(email)) {
    return { ok: false, error: 'Email is not valid.' };
  }
  if (day && !DAY.test(day)) {
    return { ok: false, error: 'Date must be YYYY-MM-DD.' };
  }
  if (score && scoreIn(score) === null) {
    return { ok: false, error: 'Score is 1 to 5.' };
  }

  return {
    ok: true,
    draft: {
      name,
      company: text(form, 'company'),
      role: text(form, 'role'),
      email,
      website: text(form, 'website'),
      sourceUrl: text(form, 'source_url'),
      profileUrl: text(form, 'profile_url'),
      country: text(form, 'country'),
      tags: (form.get('tags') ?? '').split(',').map((tag) => tag.trim()).filter(Boolean),
      nextAction: text(form, 'next_action'),
      nextActionAt: day,
      score: scoreIn(score),
      notes: form.get('notes')?.trim() ?? ''
    }
  };
}

export function parseEventForm(form: URLSearchParams): { ok: true; kind: EventKind; body: string } | Failure {
  const kind = form.get('kind') ?? '';

  return LOGGABLE.includes(kind) ? { ok: true, kind: kind as EventKind, body: form.get('body')?.trim() ?? '' } : { ok: false, error: 'Unknown event.' };
}

export function parseStageForm(form: URLSearchParams): { ok: true; stage: Stage } | Failure {
  const stage = form.get('stage') ?? '';

  return isStage(stage) ? { ok: true, stage } : { ok: false, error: 'Unknown stage.' };
}

export function parseFilters(params: URLSearchParams): Filters {
  const stage = params.get('stage') ?? '';
  const tag = params.get('tag')?.trim();
  const minScore = scoreIn(params.get('score'));
  const search = params.get('q')?.trim();

  return {
    ...(isStage(stage) ? { stage } : {}),
    ...(tag ? { tag } : {}),
    ...(minScore ? { minScore } : {}),
    ...(search ? { search } : {})
  };
}
