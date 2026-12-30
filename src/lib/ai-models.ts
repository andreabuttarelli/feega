export enum Agent {
  ClaudeCode = 'claude-code',
  OpenCode = 'opencode'
}

export type FreeTerms = { context: number };

export type FeegaModel = { id: string; label: string; maker: string; agent: Agent; gateway: string; hosts: readonly string[]; zeroRetention: boolean; free?: FreeTerms };

const claude = (id: string, label: string, gateway: string, zeroRetention: boolean): FeegaModel => ({ id, label, maker: 'Anthropic', agent: Agent.ClaudeCode, gateway, hosts: ['anthropic'], zeroRetention });

const openCode = (maker: string, id: string, label: string, ...hosts: string[]): FeegaModel => ({ id, label, maker, agent: Agent.OpenCode, gateway: id, hosts, zeroRetention: true });

export const FREE_GROUP = 'Free';

const freeModel = (id: string, label: string, host: string, context: number): FeegaModel => ({ id, label, maker: FREE_GROUP, agent: Agent.OpenCode, gateway: id, hosts: [host], zeroRetention: false, free: { context } });

export const FEEGA_MODELS: readonly FeegaModel[] = [
  claude('claude-opus-5-6', 'Claude Opus 5.6', 'anthropic/claude-opus-5.6', false),
  claude('claude-sonnet-5-6', 'Claude Sonnet 5.6', 'anthropic/claude-sonnet-5.6', true),
  claude('claude-haiku-5-5', 'Claude Haiku 5.5', 'anthropic/claude-haiku-5.5', true),
  openCode('OpenAI', 'openai/gpt-6.3-astra', 'GPT-6.3 Astra', 'openai'),
  openCode('OpenAI', 'openai/gpt-6.2-sol', 'GPT-6.2 Sol', 'openai'),
  openCode('OpenAI', 'openai/gpt-6-luna', 'GPT-6 Luna', 'openai'),
  openCode('Google', 'google/gemini-4-neon', 'Gemini 4 Neon', 'vertex'),
  openCode('Google', 'google/gemini-helium', 'Gemini Helium', 'vertex'),
  openCode('DeepSeek', 'deepseek/deepseek-v4.1-flash-1214', 'DeepSeek V4.1 Flash', 'baseten', 'modal', 'fireworks'),
  openCode('Z.ai', 'zai/glm-5.4', 'GLM 5.4', 'baseten', 'mistral'),
  openCode('Z.ai', 'zai/glm-5.3-flash', 'GLM 5.3 Flash', 'baseten', 'digitalocean', 'nebius'),
  freeModel('nvidia/nemotron-3.5-lightning-free', 'Nemotron 3.5 Lightning', 'nvidia', 1_000_000),
  freeModel('recursive/flint-v1.1', 'Flint v1.1', 'recursive', 262_144),
  freeModel('reflection/beam-contributor', 'Beam 1.0 Contributor', 'reflection', 1_048_576),
  freeModel('stealth/glyph-cluster', 'Glyph Cluster', 'stealth', 256_000)
];

const REPLACED_BY: Record<string, string> = { 'google/gemini-3.8-flash': 'google/gemini-helium' };

export const CLOUD_START_MODEL = 'deepseek/deepseek-v4.1-flash-1214';

export const startingModelOf = ({ cloud, sold }: { cloud: boolean; sold: Record<string, number> }): string | null => (cloud && sold[CLOUD_START_MODEL] !== undefined ? CLOUD_START_MODEL : null);

export const ANTHROPIC = 'Anthropic';

export const typicalEdit = { inputTokens: 30_000, outputTokens: 2_000 };

export const modelOf = (id: string): FeegaModel | undefined => {
  const current = REPLACED_BY[id] ?? id;

  return FEEGA_MODELS.find((model) => model.id === current);
};

export const agentOf = (id: string): Agent | undefined => modelOf(id)?.agent;
