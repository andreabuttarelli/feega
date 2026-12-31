export const PLAN_NAMES = ['Small', 'Medium', 'Large'] as const;

export const KNOWN_CREDITS: Readonly<Record<string, number>> = {
  'app.feega.mobile.credits.s.monthly': 1300,
  'app.feega.mobile.credits.m.monthly': 3250,
  'app.feega.mobile.credits.l.monthly': 6500
};

const PERIOD_WORD: Record<string, string> = { P1M: 'monthly', P1Y: 'yearly' };

export const billedOf = (period: string | null): string => PERIOD_WORD[period ?? ''] ?? '';

export const CLOUD_LINE = 'Your agents work with your computer off, AI included.';

export const DEVICE_LINE = 'Your agents work while your computer is on.';

export const trialLine = (hours: number): string => `Free trial: ${hours} hours, with your own Claude or Codex.`;
