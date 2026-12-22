export const PLAN_NAMES = ['Small', 'Medium', 'Large'] as const;

const ALWAYS = ['Agents work with your computer off', 'Follow and approve from your phone'];

const LAST = ['For one person', 'For daily work', 'One balance for the whole team'];

const HALF = 2;

export const KNOWN_CREDITS: Readonly<Record<string, number>> = {
  'app.feega.mobile.credits.s.monthly': 1300,
  'app.feega.mobile.credits.m.monthly': 3250,
  'app.feega.mobile.credits.l.monthly': 6500
};

export const multipleOf = (credits: number, base: number): string => `${Math.round((credits / base) * HALF) / HALF}x`;

type Spec = { index: number; credits: number | null; baseCredits: number | null; trialHours: number | null };

export function ticksOf({ index, credits, baseCredits, trialHours }: Spec): string[] {
  const more = index > 0 && credits && baseCredits ? [`${multipleOf(credits, baseCredits)} the credits of Small`] : [];
  const trial = trialHours ? [`Free trial: ${trialHours} hours of machine, use your own Claude or Codex`] : [];

  return [...more, ...ALWAYS, LAST[index] ?? LAST[0], ...trial];
}

const PERIOD_WORD: Record<string, string> = { P1M: 'monthly', P1Y: 'yearly' };

export const billedOf = (period: string | null): string => PERIOD_WORD[period ?? ''] ?? '';
