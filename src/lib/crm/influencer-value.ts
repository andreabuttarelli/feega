import { Platform, type Influencer } from './influencers';

type PlatformAssumption = { viewRate: number; ctr: number; signupRate: number };

export const ASSUMPTIONS: Record<Platform, PlatformAssumption> = {
  [Platform.Youtube]: { viewRate: 0.03, ctr: 0.02, signupRate: 0.05 },
  [Platform.Newsletter]: { viewRate: 0.4, ctr: 0.03, signupRate: 0.05 },
  [Platform.Podcast]: { viewRate: 0.15, ctr: 0.01, signupRate: 0.04 },
  [Platform.X]: { viewRate: 0.05, ctr: 0.01, signupRate: 0.03 },
  [Platform.Linkedin]: { viewRate: 0.05, ctr: 0.015, signupRate: 0.04 },
  [Platform.Tiktok]: { viewRate: 0.1, ctr: 0.01, signupRate: 0.02 },
  [Platform.Instagram]: { viewRate: 0.08, ctr: 0.01, signupRate: 0.02 },
  [Platform.Marketplace]: { viewRate: 0.02, ctr: 0.05, signupRate: 0.05 }
};

export const SPREAD = { low: 0.5, high: 1.5 };

export const SCORE_WEIGHTS = { cost: 0.5, engagement: 0.2, fit: 0.3 };

export const REFERENCE_COST_PER_1K_EUR = 20;
export const TARGET_ENGAGEMENT_PERCENT = 8;

const MAX_SCORE = 100;
const MIN_FIT = 1;
const FIT_STEPS = 4;
const PER_THOUSAND = 1000;
const SUFFIXES: Record<string, number> = { k: 1e3, m: 1e6 };
const AUDIENCE_NUMBER = /(\d[\d,]*(?:\.\d+)?)\s*([km])?/i;

export function audienceNumber(text: string | null) {
  const match = text?.match(AUDIENCE_NUMBER);
  if (!match) {
    return null;
  }

  return Number(match[1].replace(/,/g, '')) * (SUFFIXES[match[2]?.toLowerCase()] ?? 1);
}

export function reachEstimate(row: Influencer) {
  if (row.reach !== null) {
    return row.reach;
  }
  if (row.avgViews !== null) {
    return row.avgViews;
  }

  const audience = audienceNumber(row.audience);

  return audience === null ? null : audience * ASSUMPTIONS[row.platform].viewRate;
}

export function costPer1k(row: Influencer) {
  const reach = reachEstimate(row);
  if (row.costEur === null || !reach) {
    return null;
  }

  return (row.costEur / reach) * PER_THOUSAND;
}

const clamp = (value: number) => Math.min(MAX_SCORE, Math.max(0, value));

export function valueScore(row: Influencer) {
  const perThousand = costPer1k(row);
  if (perThousand === null) {
    return null;
  }

  const parts = [
    { weight: SCORE_WEIGHTS.cost, score: MAX_SCORE / (1 + perThousand / REFERENCE_COST_PER_1K_EUR) },
    ...(row.engagementRate === null ? [] : [{ weight: SCORE_WEIGHTS.engagement, score: clamp((row.engagementRate / TARGET_ENGAGEMENT_PERCENT) * MAX_SCORE) }]),
    ...(row.fitScore === null ? [] : [{ weight: SCORE_WEIGHTS.fit, score: clamp(((row.fitScore - MIN_FIT) / FIT_STEPS) * MAX_SCORE) }])
  ];
  const weights = parts.reduce((sum, part) => sum + part.weight, 0);

  return clamp(parts.reduce((sum, part) => sum + part.weight * part.score, 0) / weights);
}

export function expectedOf(reach: number, platform: Platform) {
  const rates = ASSUMPTIONS[platform];
  const clicks = reach * rates.ctr;
  const mid = clicks * rates.signupRate;

  return { clicks, signups: { low: mid * SPREAD.low, mid, high: mid * SPREAD.high } };
}
