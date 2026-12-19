export enum Runtime {
  ClaudeAgent = 'claude_agent',
  OpenCode = 'opencode'
}

export type AiModel = {
  id: string;
  label: string;
  runtime: Runtime;
  creditMultiplier: number;
  vision: boolean;
};

export const MODELS: readonly AiModel[] = [
  { id: 'anthropic/claude-haiku-5.5', label: 'Haiku 5.5', runtime: Runtime.ClaudeAgent, creditMultiplier: 1, vision: true },
  { id: 'anthropic/claude-sonnet-5.5', label: 'Sonnet 5.5', runtime: Runtime.ClaudeAgent, creditMultiplier: 3, vision: true },
  { id: 'deepseek/deepseek-v4-pro', label: 'DeepSeek V4 Pro', runtime: Runtime.OpenCode, creditMultiplier: 1, vision: false },
  { id: 'moonshotai/kimi-k3', label: 'Kimi K3', runtime: Runtime.OpenCode, creditMultiplier: 1, vision: false }
];

export const DEFAULT_MODEL = MODELS[0].id;

export const modelOf = (id: string): AiModel | undefined => MODELS.find((model) => model.id === id);

export function fallbackOf(id: string): AiModel | undefined {
  const index = MODELS.findIndex((model) => model.id === id);
  if (index === -1) {
    return modelOf(DEFAULT_MODEL);
  }

  return MODELS[(index + 1) % MODELS.length];
}
