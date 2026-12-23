import { Agent, modelOf, type FeegaModel } from '../../../../src/lib/ai-models';

export const MODEL_CONFIG = 'model';

export const otherMakerOf = (chosen: Record<string, string>): FeegaModel | null => {
  const model = modelOf(chosen[MODEL_CONFIG] ?? '');

  return model?.agent === Agent.OpenCode ? model : null;
};

export const withoutModel = (chosen: Record<string, string>): Record<string, string> => Object.fromEntries(Object.entries(chosen).filter(([id]) => id !== MODEL_CONFIG));
