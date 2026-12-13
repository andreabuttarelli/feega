import { describe, expect, it } from 'vitest';
import { CostStatus, InfluencerEventKind, InfluencerStage, Platform } from './influencers';
import { influencersFromJson, parseCostForm, parseInfluencerEventForm, parseInfluencerFilters, parseInfluencerForm, parseInfluencerStageForm } from './influencer-parse';

const form = (entries: Record<string, string>) => new URLSearchParams(entries);

describe('influencersFromJson', () => {
  it('reads the columns of the table, with defaults for what is missing', () => {
    const text = JSON.stringify([
      { name: 'Fireship', platform: 'youtube', url: 'https://youtube.com/@fireship', audience: '3M subscribers', cost_eur: 4000, cost_status: 'estimated', fit_score: 4, stage: 'quoted', why: 'Devs' },
      { name: 'Bare', platform: 'newsletter' }
    ]);

    const { drafts, skipped } = influencersFromJson(text);

    expect(skipped).toBe(0);
    expect(drafts[0]).toMatchObject({ name: 'Fireship', platform: Platform.Youtube, audience: '3M subscribers', costEur: 4000, costStatus: CostStatus.Estimated, fitScore: 4, stage: InfluencerStage.Quoted, why: 'Devs' });
    expect(drafts[1]).toMatchObject({ name: 'Bare', platform: Platform.Newsletter, costEur: null, costStatus: CostStatus.Unknown, fitScore: null, stage: undefined, notes: '' });
  });

  it('skips rows without a name or with a platform that is not known', () => {
    const text = JSON.stringify([{ platform: 'youtube' }, { name: 'X', platform: 'myspace' }, { name: 'Ok', platform: 'x' }, 'text', null]);

    const { drafts, skipped } = influencersFromJson(text);

    expect(drafts.map((draft) => draft.name)).toEqual(['Ok']);
    expect(skipped).toBe(4);
  });

  it('drops a score out of range and an unknown cost status or stage, and reads numeric strings', () => {
    const text = JSON.stringify([{ name: 'A', platform: 'x', fit_score: 9, cost_status: 'free', stage: 'won', cost_eur: '12.5' }]);

    expect(influencersFromJson(text).drafts[0]).toMatchObject({ fitScore: null, costStatus: CostStatus.Unknown, stage: undefined, costEur: 12.5 });
  });

  it('answers nothing for text that is not a JSON array', () => {
    expect(influencersFromJson('not json')).toEqual({ drafts: [], skipped: 0 });
    expect(influencersFromJson('{"name":"A"}')).toEqual({ drafts: [], skipped: 0 });
  });
});

describe('parseInfluencerForm', () => {
  it('reads every field of the detail form', () => {
    const parsed = parseInfluencerForm(form({ name: 'Ana', platform: 'podcast', url: 'https://x.test', cost_eur: '90', cost_status: 'public', fit_score: '5', contact_email: 'a@b.co', notes: 'hi', why: 'fits' }));

    expect(parsed).toMatchObject({ ok: true, draft: { name: 'Ana', platform: Platform.Podcast, costEur: 90, costStatus: CostStatus.Public, fitScore: 5, contactEmail: 'a@b.co', notes: 'hi', why: 'fits', audience: null } });
  });

  it('refuses a missing name, an unknown platform, a bad email and a bad score', () => {
    const ok = { name: 'Ana', platform: 'x' };

    expect(parseInfluencerForm(form({ ...ok, name: '' }))).toEqual({ ok: false, error: 'Name is required.' });
    expect(parseInfluencerForm(form({ ...ok, platform: 'myspace' }))).toEqual({ ok: false, error: 'Unknown platform.' });
    expect(parseInfluencerForm(form({ ...ok, contact_email: 'nope' }))).toEqual({ ok: false, error: 'Email is not valid.' });
    expect(parseInfluencerForm(form({ ...ok, fit_score: '7' }))).toEqual({ ok: false, error: 'Fit is 1 to 5.' });
  });
});

describe('parseCostForm', () => {
  it('reads an amount and a status', () => {
    expect(parseCostForm(form({ cost_eur: '75', cost_status: 'public' }))).toEqual({ ok: true, costEur: 75, costStatus: CostStatus.Public });
  });

  it('turns a blank amount into no cost', () => {
    expect(parseCostForm(form({ cost_eur: '', cost_status: 'asked' }))).toEqual({ ok: true, costEur: null, costStatus: CostStatus.Asked });
  });

  it('calls an amount with no known status an estimate', () => {
    expect(parseCostForm(form({ cost_eur: '60', cost_status: 'unknown' }))).toEqual({ ok: true, costEur: 60, costStatus: CostStatus.Estimated });
  });

  it('refuses a negative or non numeric amount and an unknown status', () => {
    expect(parseCostForm(form({ cost_eur: '-5', cost_status: 'public' }))).toEqual({ ok: false, error: 'Cost is a positive number.' });
    expect(parseCostForm(form({ cost_eur: 'abc', cost_status: 'public' }))).toEqual({ ok: false, error: 'Cost is a positive number.' });
    expect(parseCostForm(form({ cost_eur: '5', cost_status: 'free' }))).toEqual({ ok: false, error: 'Unknown cost status.' });
  });
});

describe('small forms', () => {
  it('reads the stage', () => {
    expect(parseInfluencerStageForm(form({ stage: 'booked' }))).toEqual({ ok: true, stage: InfluencerStage.Booked });
    expect(parseInfluencerStageForm(form({ stage: 'won' }))).toEqual({ ok: false, error: 'Unknown stage.' });
  });

  it('reads an event of the three kinds', () => {
    expect(parseInfluencerEventForm(form({ kind: 'reply', body: ' hi ' }))).toEqual({ ok: true, kind: InfluencerEventKind.Reply, body: 'hi' });
    expect(parseInfluencerEventForm(form({ kind: 'call' }))).toEqual({ ok: false, error: 'Unknown event.' });
  });

  it('reads the filters and ignores unknown values', () => {
    expect(parseInfluencerFilters(new URLSearchParams('platform=podcast&cost_status=asked'))).toEqual({ platform: Platform.Podcast, costStatus: CostStatus.Asked });
    expect(parseInfluencerFilters(new URLSearchParams('platform=zzz&cost_status='))).toEqual({});
  });
});

describe('metrics', () => {
  it('reads the metrics in a form and in the JSON import', () => {
    const parsed = parseInfluencerForm(form({ name: 'Ana', platform: 'x', avg_views: '1200', reach: '5000', avg_comments: '30', engagement_rate: '4.5', metrics_source_url: 'https://m.test', metrics_note: 'last 10 posts' }));

    expect(parsed).toMatchObject({ ok: true, draft: { avgViews: 1200, reach: 5000, avgComments: 30, engagementRate: 4.5, metricsSourceUrl: 'https://m.test', metricsNote: 'last 10 posts' } });
    expect(influencersFromJson(JSON.stringify([{ name: 'A', platform: 'x', avg_views: 900, engagement_rate: '3.2' }])).drafts[0]).toMatchObject({ avgViews: 900, reach: null, engagementRate: 3.2 });
  });

  it('leaves the metrics empty when they are not given and refuses bad ones in a form', () => {
    expect(parseInfluencerForm(form({ name: 'Ana', platform: 'x' }))).toMatchObject({ ok: true, draft: { avgViews: null, engagementRate: null } });
    expect(parseInfluencerForm(form({ name: 'Ana', platform: 'x', reach: '1.5' }))).toEqual({ ok: false, error: 'Views, reach and comments are whole numbers.' });
    expect(parseInfluencerForm(form({ name: 'Ana', platform: 'x', engagement_rate: '150' }))).toEqual({ ok: false, error: 'Engagement is a percentage.' });
  });
});
