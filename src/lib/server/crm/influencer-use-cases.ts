import { DEFAULT_TEMPLATES, parseTemplateForm, renderTemplate, variablesOf, type EmailTemplate } from '$lib/crm/email-templates';
import { budgetOf, filterInfluencers, sortInfluencers } from '$lib/crm/influencer-board';
import { parseSimulation, simulate } from '$lib/crm/influencer-simulate';
import { influencersFromJson, parseCostForm, parseInfluencerEventForm, parseInfluencerFilters, parseInfluencerForm, parseInfluencerStageForm } from '$lib/crm/influencer-parse';
import { CostStatus, InfluencerEventKind, InfluencerStage, type Influencer, type InfluencerDraft, type InfluencerEvent } from '$lib/crm/influencers';
import type { CrmRepository } from './port';
import type { ImportOutcome, Outcome } from './use-cases';

const NOT_FOUND = 'Influencer not found.';
const NO_TEMPLATE = 'Template not found.';
const NO_INFLUENCERS = 'No influencers found. Paste a JSON array.';
const URL_PREFIX = /^https?:\/\/(www\.)?/;
const TRAILING_SLASH = /\/+$/;
const CONTACT_STAMPED: readonly InfluencerEventKind[] = [InfluencerEventKind.EmailSent];

type PreparedEmail = { ok: true; email: { subject: string; body: string } } | { ok: false; error: string };

const missing = (): Outcome => ({ ok: false, error: NOT_FOUND });

const saved = (row: Influencer | null): Outcome => (row ? { ok: true } : missing());

export async function loadInfluencers(repo: CrmRepository, orgId: string, params: URLSearchParams) {
  const all = await repo.listInfluencers(orgId);

  return { influencers: sortInfluencers(filterInfluencers(all, parseInfluencerFilters(params))), budget: budgetOf(all), total: all.length };
}

export async function loadInfluencer(repo: CrmRepository, orgId: string, id: string): Promise<{ influencer: Influencer; events: InfluencerEvent[] } | null> {
  const influencer = await repo.getInfluencer(orgId, id);
  if (!influencer) {
    return null;
  }

  const events = await repo.listInfluencerEvents(orgId, id);

  return { influencer, events: [...events].sort((a, b) => b.at.localeCompare(a.at)) };
}

export async function editInfluencer(repo: CrmRepository, orgId: string, id: string, form: URLSearchParams): Promise<Outcome> {
  const parsed = parseInfluencerForm(form);

  return parsed.ok ? saved(await repo.updateInfluencer(orgId, id, parsed.draft)) : parsed;
}

export async function moveInfluencer(repo: CrmRepository, orgId: string, id: string, form: URLSearchParams): Promise<Outcome> {
  const parsed = parseInfluencerStageForm(form);

  return parsed.ok ? saved(await repo.updateInfluencer(orgId, id, { stage: parsed.stage })) : parsed;
}

export async function setInfluencerCost(repo: CrmRepository, orgId: string, id: string, form: URLSearchParams): Promise<Outcome> {
  const parsed = parseCostForm(form);

  return parsed.ok ? saved(await repo.updateInfluencer(orgId, id, { costEur: parsed.costEur, costStatus: parsed.costStatus })) : parsed;
}

export async function logInfluencerEvent(repo: CrmRepository, orgId: string, id: string, form: URLSearchParams, now: Date): Promise<Outcome> {
  const parsed = parseInfluencerEventForm(form);
  if (!parsed.ok) {
    return parsed;
  }
  if (!(await repo.getInfluencer(orgId, id))) {
    return missing();
  }

  await repo.addInfluencerEvent(orgId, { influencerId: id, kind: parsed.kind, body: parsed.body, at: now.toISOString() });
  if (CONTACT_STAMPED.includes(parsed.kind)) {
    await repo.updateInfluencer(orgId, id, { lastContactedAt: now.toISOString() });
  }

  return { ok: true };
}

const urlKey = (url: string) => url.toLowerCase().replace(URL_PREFIX, '').replace(TRAILING_SLASH, '');

const nameKey = (row: Pick<InfluencerDraft, 'name' | 'platform'>) => `${row.platform}:${row.name.toLowerCase()}`;

const keysOf = (row: Pick<InfluencerDraft, 'name' | 'platform' | 'url'>) => (row.url ? [urlKey(row.url)] : [nameKey(row)]);

export async function importInfluencers(repo: CrmRepository, orgId: string, text: string): Promise<ImportOutcome> {
  const { drafts, skipped } = influencersFromJson(text);
  if (drafts.length === 0) {
    return { ok: false, error: NO_INFLUENCERS };
  }

  const known = new Set((await repo.listInfluencers(orgId)).flatMap((row) => [...keysOf(row), nameKey(row)]));
  const fresh = drafts.filter((draft) => {
    const keys = keysOf(draft);
    if (keys.some((key) => known.has(key))) {
      return false;
    }
    keys.forEach((key) => known.add(key));

    return true;
  });

  if (fresh.length > 0) {
    await repo.insertInfluencers(orgId, fresh);
  }

  return { ok: true, added: fresh.length, duplicates: drafts.length - fresh.length, skipped };
}

const noTemplate = (): Outcome => ({ ok: false, error: NO_TEMPLATE });

export async function loadTemplates(repo: CrmRepository, orgId: string): Promise<EmailTemplate[]> {
  return [...(await repo.listTemplates(orgId))].sort((a, b) => a.name.localeCompare(b.name));
}

export async function seedTemplates(repo: CrmRepository, orgId: string): Promise<Outcome> {
  const known = new Set((await repo.listTemplates(orgId)).map((row) => row.name));
  const missing = DEFAULT_TEMPLATES.filter((draft) => !known.has(draft.name));
  if (missing.length > 0) {
    await repo.insertTemplates(orgId, missing);
  }

  return { ok: true };
}

export async function createTemplate(repo: CrmRepository, orgId: string, form: URLSearchParams): Promise<Outcome> {
  const parsed = parseTemplateForm(form);
  if (!parsed.ok) {
    return parsed;
  }

  await repo.insertTemplates(orgId, [parsed.draft]);

  return { ok: true };
}

export async function editTemplate(repo: CrmRepository, orgId: string, id: string, form: URLSearchParams): Promise<Outcome> {
  const parsed = parseTemplateForm(form);
  if (!parsed.ok) {
    return parsed;
  }

  return (await repo.updateTemplate(orgId, id, parsed.draft)) ? { ok: true } : noTemplate();
}

export async function removeTemplate(repo: CrmRepository, orgId: string, id: string): Promise<Outcome> {
  return (await repo.deleteTemplate(orgId, id)) ? { ok: true } : noTemplate();
}

export async function prepareEmail(repo: CrmRepository, orgId: string, influencerId: string, templateId: string): Promise<PreparedEmail> {
  const [influencer, template] = await Promise.all([repo.getInfluencer(orgId, influencerId), repo.getTemplate(orgId, templateId)]);
  if (!influencer) {
    return { ok: false, error: NOT_FOUND };
  }
  if (!template) {
    return { ok: false, error: NO_TEMPLATE };
  }

  return { ok: true, email: renderTemplate(template, variablesOf(influencer)) };
}

export async function markSent(repo: CrmRepository, orgId: string, id: string, form: URLSearchParams, now: Date): Promise<Outcome> {
  const influencer = await repo.getInfluencer(orgId, id);
  if (!influencer) {
    return missing();
  }

  const asksPrice = influencer.costStatus === CostStatus.Unknown && influencer.stage === InfluencerStage.ToContact;
  const body = [form.get('subject')?.trim(), form.get('body')?.trim()].filter(Boolean).join('\n\n');

  await repo.addInfluencerEvent(orgId, { influencerId: id, kind: InfluencerEventKind.EmailSent, body, at: now.toISOString() });
  await repo.updateInfluencer(orgId, id, { lastContactedAt: now.toISOString(), ...(asksPrice ? { stage: InfluencerStage.AskedPrice } : {}) });

  return { ok: true };
}

export async function simulateBudget(repo: CrmRepository, orgId: string, params: URLSearchParams) {
  const options = parseSimulation(params);

  return { options, result: simulate(await repo.listInfluencers(orgId), options) };
}
