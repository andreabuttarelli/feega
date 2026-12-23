import { ANTHROPIC, Agent, FEEGA_MODELS, modelOf, type FeegaModel } from '../../../../src/lib/ai-models';
import { ConfigCategory, type ConfigView, type ModeView } from './agent-session';

export const MODEL_CONFIG = 'model';

const CLAUDE_MODEL_OF_VALUE: Record<string, string> = { default: 'claude-sonnet-5-6', sonnet: 'claude-sonnet-5-6', opus: 'claude-opus-5-6', haiku: 'claude-haiku-5-5' };

const CLAUDE_VALUE_OF_MODEL: Record<string, string> = { 'claude-opus-5-6': 'opus', 'claude-sonnet-5-6': 'sonnet', 'claude-haiku-5-5': 'haiku' };

export const otherMakerOf = (chosen: Record<string, string>): FeegaModel | null => {
  const model = modelOf(chosen[MODEL_CONFIG] ?? '');

  return model?.agent === Agent.OpenCode ? model : null;
};

export const labelOfValue = (value: string): string => modelOf(value)?.label ?? 'Claude';

export const makerOfValue = (value: string): string => modelOf(value)?.maker ?? ANTHROPIC;

export const withoutModel = (chosen: Record<string, string>): Record<string, string> => Object.fromEntries(Object.entries(chosen).filter(([id]) => id !== MODEL_CONFIG));

const priced = (value: ModeView, group: string, edits: Record<string, number>, model: string | undefined): ModeView => {
  const credits = model === undefined ? undefined : edits[model];

  const zeroRetention = model === undefined ? undefined : modelOf(model)?.zeroRetention;

  return { ...value, group, ...(credits !== undefined && { credits }), ...(zeroRetention && { zeroRetention }) };
};

const DEFAULT_NOTE = 'Default';

const DEFAULT_CLAUDE = 'claude-sonnet-5-6';

const shortLabel = (model: FeegaModel): string => model.label.replace(/^Claude /, '');

const namedClaude = (value: ModeView): ModeView => {
  const model = modelOf(CLAUDE_MODEL_OF_VALUE[value.id] ?? '');
  if (!model) {
    return value;
  }

  return { ...value, name: shortLabel(model), description: model.id === DEFAULT_CLAUDE ? DEFAULT_NOTE : value.description };
};

const claudeRows = (values: ModeView[], edits: Record<string, number>): ModeView[] => values.map((value) => priced(namedClaude(value), ANTHROPIC, edits, CLAUDE_MODEL_OF_VALUE[value.id]));

const ownClaudeRows = (edits: Record<string, number>): ModeView[] =>
  FEEGA_MODELS.filter((model) => model.maker === ANTHROPIC).map((model) => priced({ id: CLAUDE_VALUE_OF_MODEL[model.id], name: shortLabel(model), description: '' }, ANTHROPIC, edits, model.id));

const cheaperFirst = (a: FeegaModel, b: FeegaModel): number => Number(b.makerDefault ?? false) - Number(a.makerDefault ?? false);

const otherRows = (edits: Record<string, number>): ModeView[] => {
  const sold = FEEGA_MODELS.filter((model) => model.agent === Agent.OpenCode && edits[model.id] !== undefined);
  const makers = [...new Set(sold.map((model) => model.maker))];

  return makers.flatMap((maker) =>
    sold
      .filter((model) => model.maker === maker)
      .sort(cheaperFirst)
      .map((model) => priced({ id: model.id, name: model.label, description: '' }, maker, edits, model.id))
  );
};

export function soldConfigs(configs: ConfigView[], edits: Record<string, number>, on: FeegaModel | null): ConfigView[] {
  const model = configs.find((config) => config.category === ConfigCategory.Model);
  if (!model || Object.keys(edits).length === 0) {
    return configs;
  }

  const values = [...(on ? ownClaudeRows(edits) : claudeRows(model.values, edits)), ...otherRows(edits)];

  return configs.map((config) => (config === model ? { ...model, current: on?.id ?? model.current, values } : config));
}
