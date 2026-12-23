import type { AiCredits } from '../messages';
import type { AiNote } from '../welcome/welcome';

export const OFF_LINE = "Feega's AI is not switched on for your team yet. You can do all of this by hand.";

export const OUT_LINE = "You used this month's credits. You can still do all of this by hand.";

type Ports = { credential: () => Promise<string | null>; credits: () => Promise<Pick<AiCredits, 'balance' | 'buyUrl' | 'enabled'> | null> };

export async function aiNoteOf({ credential, credits }: Ports): Promise<AiNote | null> {
  if (!(await credential())) {
    return { line: OFF_LINE, buyUrl: null };
  }

  const balance = await credits().catch(() => null);

  return balance?.enabled && balance.balance <= 0 ? { line: OUT_LINE, buyUrl: balance.buyUrl } : null;
}
