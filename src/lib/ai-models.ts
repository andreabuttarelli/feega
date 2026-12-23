export enum Agent {
  ClaudeCode = 'claude-code',
  OpenCode = 'opencode'
}

export type FeegaModel = { id: string; label: string; maker: string; agent: Agent; gateway: string; provider: string; zeroRetention: boolean; makerDefault?: true };

export const FEEGA_MODELS: readonly FeegaModel[] = [
  { id: 'claude-opus-5-6', label: 'Claude Opus 5.6', maker: 'Anthropic', agent: Agent.ClaudeCode, gateway: 'anthropic/claude-opus-5.6', provider: 'anthropic', zeroRetention: false },
  { id: 'claude-sonnet-5-6', label: 'Claude Sonnet 5.6', maker: 'Anthropic', agent: Agent.ClaudeCode, gateway: 'anthropic/claude-sonnet-5.6', provider: 'anthropic', zeroRetention: true },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', maker: 'Anthropic', agent: Agent.ClaudeCode, gateway: 'anthropic/claude-haiku-5.5', provider: 'anthropic', zeroRetention: true },
  { id: 'openai/gpt-6.3-astra', label: 'GPT-6.3 Astra', maker: 'OpenAI', agent: Agent.OpenCode, gateway: 'openai/gpt-6.3-astra', provider: 'openai', zeroRetention: true },
  { id: 'openai/gpt-6.2-sol', label: 'GPT-6.2 Sol', maker: 'OpenAI', agent: Agent.OpenCode, gateway: 'openai/gpt-6.2-sol', provider: 'openai', zeroRetention: true, makerDefault: true },
  { id: 'google/gemini-4-neon', label: 'Gemini 4 Neon', maker: 'Google', agent: Agent.OpenCode, gateway: 'google/gemini-4-neon', provider: 'vertex', zeroRetention: true },
  { id: 'google/gemini-3.8-flash', label: 'Gemini 3.8 Flash', maker: 'Google', agent: Agent.OpenCode, gateway: 'google/gemini-3.8-flash', provider: 'vertex', zeroRetention: true, makerDefault: true }
];

export const ANTHROPIC = 'Anthropic';

export const typicalEdit = { inputTokens: 30_000, outputTokens: 2_000 };

export const modelOf = (id: string): FeegaModel | undefined => FEEGA_MODELS.find((model) => model.id === id);

export const agentOf = (id: string): Agent | undefined => modelOf(id)?.agent;
