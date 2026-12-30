import type { FeegaModel } from '$lib/ai-models';
import { CATALOGUE_URL } from './gateway-prices';

const RANKING_URL = 'https://vercel.com/api/ai/leaderboard-export?dataset=models&modality=text';
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const RETRY_MS = HOUR_MS;
const RANKING_DAYS = 2;
const NEW_FOR_MS = 14 * DAY_MS;
const POPULAR_SHOWN = 3;
const ANSWER_WITHIN_MS = 3_000;

export type Standouts = { popular: string[]; fresh: string[] };

type Sold = Pick<FeegaModel, 'id' | 'gateway'>;

type Listed = { id: string; name: string; released?: number };

type Ranked = { date: string; name: string; metric: string; share_percent: number };

type BookDeps = { send: typeof fetch; models: readonly Sold[]; now: () => number };

const dayOf = (at: number): string => new Date(at).toISOString().slice(0, 'YYYY-MM-DD'.length);

function mostUsed(rows: Ranked[]): string[] {
  const byTokens = rows.filter((row) => row?.metric === 'tokens' && typeof row.date === 'string');
  const latest = byTokens.map((row) => row.date).sort().at(-1);

  return byTokens
    .filter((row) => row.date === latest)
    .sort((a, b) => b.share_percent - a.share_percent)
    .map((row) => row.name);
}

export function standoutBook({ send, models, now }: BookDeps) {
  let known: Promise<Standouts> | null = null;
  let askAgainAt = 0;

  const rowsAt = async <T>(url: string, field: string): Promise<T[] | null> => {
    try {
      const reply = await send(url, { signal: AbortSignal.timeout(ANSWER_WITHIN_MS) });
      const rows = reply.ok ? (await reply.json())[field] : null;

      return Array.isArray(rows) ? rows : null;
    } catch {
      return null;
    }
  };

  async function ask(at: number): Promise<Standouts> {
    const [listed, ranked] = await Promise.all([rowsAt<Listed>(CATALOGUE_URL, 'data'), rowsAt<Ranked>(`${RANKING_URL}&from=${dayOf(at - RANKING_DAYS * DAY_MS)}`, 'rows')]);
    if (!listed || !ranked) {
      askAgainAt = at + RETRY_MS;
    }

    const sold = models.flatMap((model) => {
      const entry = listed?.find((one) => one.id === model.gateway);

      return entry ? [{ ...entry, id: model.id }] : [];
    });

    return {
      popular: mostUsed(ranked ?? []).flatMap((name) => sold.find((one) => one.name === name)?.id ?? []).slice(0, POPULAR_SHOWN),
      fresh: sold.filter(({ released }) => released !== undefined && at - released * 1000 < NEW_FOR_MS).map((one) => one.id)
    };
  }

  function read(): Promise<Standouts> {
    const at = now();
    if (!known || at >= askAgainAt) {
      askAgainAt = at + DAY_MS;
      known = ask(at);
    }

    return known;
  }

  return { read };
}
