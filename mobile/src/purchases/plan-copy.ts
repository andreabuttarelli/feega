export const PLAN_NAMES = ['Small', 'Medium', 'Large'] as const;

const ALWAYS = ['Agents work with your computer off', 'Follow and approve from your phone'];

const LAST = ['For one person', 'For daily work', 'One balance for the whole team'];

export const multipleOf = (credits: number, base: number): string => `${Number((credits / base).toFixed(1))}x`;

type Spec = { index: number; credits: number | null; baseCredits: number | null; trialHours: number | null };

export function ticksOf({ index, credits, baseCredits, trialHours }: Spec): string[] {
  const more = index > 0 && credits && baseCredits ? [`Everything in Small, with ${multipleOf(credits, baseCredits)} the hours`] : [];
  const trial = trialHours ? [`Free trial: ${trialHours} hours of machine, use your own Claude or Codex`] : [];

  return [...more, ...ALWAYS, LAST[index] ?? LAST[0], ...trial];
}

const PERIOD_WORD: Record<string, string> = { P1M: 'monthly', P1Y: 'yearly' };

export const billedOf = (period: string | null): string => PERIOD_WORD[period ?? ''] ?? '';
