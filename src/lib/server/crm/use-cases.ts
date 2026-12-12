import { dueByToday, filterContacts, sortByNextAction } from '$lib/crm/board';
import { contactsFromCsv } from '$lib/crm/csv';
import { funnelOf } from '$lib/crm/funnel';
import { stageAfter } from '$lib/crm/advance';
import { parseContactForm, parseEventForm, parseFilters, parseStageForm } from '$lib/crm/parse';
import { Stage, stageLabel } from '$lib/crm/stages';
import { EventKind, type Contact, type ContactDraft, type CrmEvent } from '$lib/crm/types';
import type { CrmRepository } from './port';

export type Outcome = { ok: true } | { ok: false; error: string };
export type ImportOutcome = { ok: true; added: number; duplicates: number; skipped: number } | { ok: false; error: string };

const NOT_FOUND = 'Contact not found.';
const BOOKED_ACTION = 'Call';
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_LENGTH = 10;
const WEBSITE_PREFIX = /^https?:\/\/(www\.)?/;
const TRAILING_SLASH = /\/+$/;
const CONTACT_STAMPED: readonly EventKind[] = [EventKind.EmailSent, EventKind.Call];

const missing = (): Outcome => ({ ok: false, error: NOT_FOUND });
const iso = (now: Date) => now.toISOString();

export async function loadBoard(repo: CrmRepository, orgId: string, params: URLSearchParams, now: Date) {
  const [all, events] = await Promise.all([repo.listContacts(orgId), repo.listEvents(orgId)]);
  const today = iso(now).slice(0, DAY_LENGTH);

  return {
    today,
    contacts: sortByNextAction(filterContacts(all, parseFilters(params))),
    due: dueByToday(all, today),
    tags: [...new Set(all.flatMap((contact) => contact.tags))].sort(),
    funnel: funnelOf(all, events, now),
    total: all.length
  };
}

export async function loadContact(repo: CrmRepository, orgId: string, id: string): Promise<{ contact: Contact; events: CrmEvent[] } | null> {
  const contact = await repo.getContact(orgId, id);
  if (!contact) {
    return null;
  }

  const events = await repo.listEvents(orgId, id);

  return { contact, events: [...events].sort((a, b) => b.at.localeCompare(a.at)) };
}

export async function addContact(repo: CrmRepository, orgId: string, form: URLSearchParams): Promise<Outcome & { id?: string }> {
  const parsed = parseContactForm(form);
  if (!parsed.ok) {
    return parsed;
  }

  const [created] = await repo.insertContacts(orgId, [parsed.draft]);

  return { ok: true, id: created.id };
}

export async function editContact(repo: CrmRepository, orgId: string, id: string, form: URLSearchParams): Promise<Outcome> {
  const parsed = parseContactForm(form);
  if (!parsed.ok) {
    return parsed;
  }

  return (await repo.updateContact(orgId, id, parsed.draft)) ? { ok: true } : missing();
}

export async function moveStage(repo: CrmRepository, orgId: string, id: string, stage: Stage, now: Date): Promise<Outcome> {
  const current = await repo.getContact(orgId, id);
  if (!current) {
    return missing();
  }
  if (current.stage === stage) {
    return { ok: true };
  }

  await repo.updateContact(orgId, id, { stage });
  await repo.addEvent(orgId, { contactId: id, kind: EventKind.StageChange, body: `${stageLabel(current.stage)} → ${stageLabel(stage)}`, at: iso(now) });

  return { ok: true };
}

export async function moveStageForm(repo: CrmRepository, orgId: string, id: string, form: URLSearchParams, now: Date): Promise<Outcome> {
  const parsed = parseStageForm(form);

  return parsed.ok ? moveStage(repo, orgId, id, parsed.stage, now) : parsed;
}

export async function logEvent(repo: CrmRepository, orgId: string, id: string, form: URLSearchParams, now: Date): Promise<Outcome> {
  const parsed = parseEventForm(form);
  if (!parsed.ok) {
    return parsed;
  }

  const current = await repo.getContact(orgId, id);
  if (!current) {
    return missing();
  }

  await repo.addEvent(orgId, { contactId: id, kind: parsed.kind, body: parsed.body, at: iso(now) });
  if (CONTACT_STAMPED.includes(parsed.kind)) {
    await repo.updateContact(orgId, id, { lastContactedAt: iso(now) });
  }

  const next = stageAfter(parsed.kind, current.stage);

  return next ? moveStage(repo, orgId, id, next, now) : { ok: true };
}

export async function bookCall(repo: CrmRepository, orgId: string, id: string, form: URLSearchParams, now: Date): Promise<Outcome> {
  const day = form.get('next_action_at')?.trim() ?? '';
  if (!DAY.test(day)) {
    return { ok: false, error: 'Pick the call date.' };
  }

  const moved = await moveStage(repo, orgId, id, Stage.CallBooked, now);
  if (!moved.ok) {
    return moved;
  }

  await repo.updateContact(orgId, id, { nextAction: BOOKED_ACTION, nextActionAt: day });

  return { ok: true };
}

const identity = (contact: Pick<ContactDraft, 'email' | 'website'>) =>
  [contact.email?.toLowerCase(), contact.website?.toLowerCase().replace(WEBSITE_PREFIX, '').replace(TRAILING_SLASH, '')].filter((key): key is string => Boolean(key));

export async function importCsv(repo: CrmRepository, orgId: string, text: string, firstDay: string | null = null): Promise<ImportOutcome> {
  const { drafts, skipped } = contactsFromCsv(text, DAY.test(firstDay ?? '') ? firstDay : null);
  if (drafts.length === 0) {
    return { ok: false, error: 'No contacts found in the file.' };
  }

  const known = new Set((await repo.listContacts(orgId)).flatMap(identity));
  const fresh = drafts.filter((draft) => {
    const keys = identity(draft);
    if (keys.some((key) => known.has(key))) {
      return false;
    }
    keys.forEach((key) => known.add(key));

    return true;
  });

  if (fresh.length > 0) {
    await repo.insertContacts(orgId, fresh);
  }

  return { ok: true, added: fresh.length, duplicates: drafts.length - fresh.length, skipped };
}
