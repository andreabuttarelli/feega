import { ConfigCategory, type ConfigView } from './agent-session';

const MODEL_REJECTED = /model is not supported|model .* (is )?not available|does not have access to (the )?model/i;

export type ModelSwitch = { id: string; value: string; name: string };

export function modelFallback(configs: ConfigView[], answer: string, tried: string[]): ModelSwitch | null {
  const models = configs.find((config) => config.category === ConfigCategory.Model);
  if (!models || !MODEL_REJECTED.test(answer)) {
    return null;
  }
  const next = models.values.find((value) => value.id !== models.current && !tried.includes(value.id));

  return next ? { id: models.id, value: next.id, name: next.name } : null;
}
