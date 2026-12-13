import type { InfluencerFilters } from './influencer-board';
import {
  CostStatus,
  InfluencerEventKind,
  isCostStatus,
  isInfluencerStage,
  isPlatform,
  type InfluencerDraft,
  type InfluencerStage
} from './influencers';

type Failure = { ok: false; error: string };
type Cost = { costEur: number | null; costStatus: CostStatus };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_SCORE = 1;
const MAX_SCORE = 5;
const MAX_COST_EUR = 10_000_000;
const EVENT_KINDS: readonly string[] = Object.values(InfluencerEventKind);
const BAD_COST = 'Cost is a positive number.';

const COUNT_FIELDS = ['avg_views', 'reach', 'avg_comments'] as const;
const MAX_COUNT = 2_000_000_000;
const MAX_RATE_PERCENT = 100;
const BAD_COUNT = 'Views, reach and comments are whole numbers.';
const BAD_RATE = 'Engagement is a percentage.';

const clean = (value: unknown) => (typeof value === 'string' ? value.trim() || null : null);

const scoreIn = (value: unknown) => {
  const score = Number(value);

  return value !== null && value !== '' && Number.isInteger(score) && score >= MIN_SCORE && score <= MAX_SCORE ? score : null;
};

const amountIn = (value: unknown) => {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const amount = Number(value);

  return Number.isFinite(amount) && amount >= 0 && amount <= MAX_COST_EUR ? amount : Number.NaN;
};

const countIn = (value: unknown) => {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const count = Number(value);

  return Number.isInteger(count) && count >= 0 && count <= MAX_COUNT ? count : Number.NaN;
};

const rateIn = (value: unknown) => {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const rate = Number(value);

  return Number.isFinite(rate) && rate >= 0 && rate <= MAX_RATE_PERCENT ? rate : Number.NaN;
};

const orNull = (value: number | null) => (value === null || Number.isNaN(value) ? null : value);

const costStatusIn = (value: unknown) => (typeof value === 'string' && isCostStatus(value) ? value : CostStatus.Unknown);

const draftOf = (read: (name: string) => unknown): InfluencerDraft | null => {
  const name = clean(read('name'));
  const platform = clean(read('platform'));
  const stage = clean(read('stage'));
  const costEur = amountIn(read('cost_eur'));
  if (!name || !platform || !isPlatform(platform)) {
    return null;
  }

  return {
    name,
    platform,
    url: clean(read('url')),
    audience: clean(read('audience')),
    topic: clean(read('topic')),
    costEur: Number.isNaN(costEur) ? null : costEur,
    costNote: clean(read('cost_note')),
    costStatus: costStatusIn(read('cost_status')),
    costSourceUrl: clean(read('cost_source_url')),
    contactEmail: clean(read('contact_email')),
    contactUrl: clean(read('contact_url')),
    country: clean(read('country')),
    fitScore: scoreIn(read('fit_score')),
    avgViews: orNull(countIn(read('avg_views'))),
    reach: orNull(countIn(read('reach'))),
    avgComments: orNull(countIn(read('avg_comments'))),
    engagementRate: orNull(rateIn(read('engagement_rate'))),
    metricsSourceUrl: clean(read('metrics_source_url')),
    metricsNote: clean(read('metrics_note')),
    why: clean(read('why')) ?? '',
    notes: clean(read('notes')) ?? '',
    stage: stage && isInfluencerStage(stage) ? stage : undefined
  };
};

export function influencersFromJson(text: string): { drafts: InfluencerDraft[]; skipped: number } {
  let rows: unknown;
  try {
    rows = JSON.parse(text);
  } catch {
    return { drafts: [], skipped: 0 };
  }
  if (!Array.isArray(rows)) {
    return { drafts: [], skipped: 0 };
  }

  const drafts = rows.flatMap((row) => {
    const draft = row && typeof row === 'object' ? draftOf((name) => (row as Record<string, unknown>)[name]) : null;

    return draft ? [draft] : [];
  });

  return { drafts, skipped: rows.length - drafts.length };
}

export function parseCostForm(form: URLSearchParams): ({ ok: true } & Cost) | Failure {
  const costEur = amountIn(form.get('cost_eur')?.trim() ?? null);
  const status = form.get('cost_status') ?? '';
  if (Number.isNaN(costEur)) {
    return { ok: false, error: BAD_COST };
  }
  if (!isCostStatus(status)) {
    return { ok: false, error: 'Unknown cost status.' };
  }

  const priced = costEur !== null && (status === CostStatus.Unknown || status === CostStatus.Asked);

  return { ok: true, costEur, costStatus: priced ? CostStatus.Estimated : status };
}

export function parseInfluencerForm(form: URLSearchParams): { ok: true; draft: InfluencerDraft } | Failure {
  const email = clean(form.get('contact_email'));
  const score = clean(form.get('fit_score'));
  const cost = parseCostForm(new URLSearchParams({ cost_eur: form.get('cost_eur') ?? '', cost_status: form.get('cost_status') || CostStatus.Unknown }));
  const platform = clean(form.get('platform'));

  if (!clean(form.get('name'))) {
    return { ok: false, error: 'Name is required.' };
  }
  if (!platform || !isPlatform(platform)) {
    return { ok: false, error: 'Unknown platform.' };
  }
  if (email && !EMAIL.test(email)) {
    return { ok: false, error: 'Email is not valid.' };
  }
  if (score && scoreIn(score) === null) {
    return { ok: false, error: 'Fit is 1 to 5.' };
  }
  if (!cost.ok) {
    return cost;
  }
  if (COUNT_FIELDS.some((field) => Number.isNaN(countIn(form.get(field)?.trim() ?? null)))) {
    return { ok: false, error: BAD_COUNT };
  }
  if (Number.isNaN(rateIn(form.get('engagement_rate')?.trim() ?? null))) {
    return { ok: false, error: BAD_RATE };
  }

  const draft = draftOf((name) => (name === 'cost_eur' ? cost.costEur : name === 'cost_status' ? cost.costStatus : form.get(name)));

  return draft ? { ok: true, draft } : { ok: false, error: 'Name is required.' };
}

export function parseInfluencerStageForm(form: URLSearchParams): { ok: true; stage: InfluencerStage } | Failure {
  const stage = form.get('stage') ?? '';

  return isInfluencerStage(stage) ? { ok: true, stage } : { ok: false, error: 'Unknown stage.' };
}

export function parseInfluencerEventForm(form: URLSearchParams): { ok: true; kind: InfluencerEventKind; body: string } | Failure {
  const kind = form.get('kind') ?? '';

  return EVENT_KINDS.includes(kind) ? { ok: true, kind: kind as InfluencerEventKind, body: form.get('body')?.trim() ?? '' } : { ok: false, error: 'Unknown event.' };
}

export function parseInfluencerFilters(params: URLSearchParams): InfluencerFilters {
  const platform = params.get('platform') ?? '';
  const costStatus = params.get('cost_status') ?? '';

  return { ...(isPlatform(platform) ? { platform } : {}), ...(isCostStatus(costStatus) ? { costStatus } : {}) };
}
