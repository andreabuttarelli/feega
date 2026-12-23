import { Agent, FEEGA_MODELS, typicalEdit } from '$lib/ai-models';
import { creditsOfMillicredits, millicreditsAt, priceOf, type ModelPrice } from './model-prices';

const NO_CACHE = { cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0 };

const usage = { input: typicalEdit.inputTokens, output: typicalEdit.outputTokens, ...NO_CACHE };

export async function editCredits(catalogue: (model: string) => Promise<ModelPrice | undefined>): Promise<Record<string, number>> {
  const priced = await Promise.all(
    FEEGA_MODELS.map(async (model) => {
      const price = model.agent === Agent.OpenCode ? await catalogue(model.gateway) : priceOf(model.id);

      return price ? ([model.id, creditsOfMillicredits(millicreditsAt(price, usage))] as const) : null;
    })
  );

  return Object.fromEntries(priced.flatMap((row) => (row ? [row] : [])));
}
