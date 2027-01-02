export type OpenCodeProvider = {
  readonly id: string;
  readonly label: string;
  readonly url: string;
  readonly model: string;
};

export type PlanProvider = {
  id: string;
  label: string;
  url: string;
  connected: boolean;
};

export const DEFAULT_OPENCODE_PROVIDER = 'opencode-go';

export const OPENCODE_PROVIDERS: readonly OpenCodeProvider[] = [
  { id: 'opencode-go', label: 'OpenCode Go', url: 'https://opencode.ai/auth', model: 'deepseek-v4.1-flash' },
  { id: 'opencode', label: 'OpenCode Zen', url: 'https://opencode.ai/auth', model: 'claude-sonnet-5-5' },
  { id: 'openrouter', label: 'OpenRouter', url: 'https://openrouter.ai/keys', model: 'anthropic/claude-sonnet-5.5' },
  { id: 'anthropic', label: 'Anthropic', url: 'https://console.anthropic.com/settings/keys', model: 'claude-sonnet-5-5' },
  { id: 'openai', label: 'OpenAI', url: 'https://platform.openai.com/api-keys', model: 'gpt-6.1-sol' },
  { id: 'google', label: 'Google Gemini', url: 'https://aistudio.google.com/apikey', model: 'gemini-4-hydrogen' },
  { id: 'deepseek', label: 'DeepSeek', url: 'https://platform.deepseek.com/api_keys', model: 'deepseek-flash' },
  { id: 'xai', label: 'xAI', url: 'https://console.x.ai', model: 'grok-4.7' },
  { id: 'groq', label: 'Groq', url: 'https://console.groq.com/keys', model: 'qwen/qwen3.8-27b' },
  { id: 'mistral', label: 'Mistral', url: 'https://console.mistral.ai/api-keys', model: 'mistral-large-latest' },
  { id: 'moonshotai', label: 'Moonshot AI', url: 'https://platform.moonshot.ai/console/api-keys', model: 'kimi-k3.1-pro' },
  { id: 'zai', label: 'Z.AI', url: 'https://z.ai/manage-apikey/apikey-list', model: 'glm-5.3' },
  { id: 'vercel', label: 'Vercel AI Gateway', url: 'https://vercel.com/dashboard/ai-gateway', model: 'anthropic/claude-sonnet-5.5' },
  { id: 'cerebras', label: 'Cerebras', url: 'https://cloud.cerebras.ai', model: 'qwen-3.8-27b' },
  { id: 'togetherai', label: 'Together AI', url: 'https://api.together.ai/settings/api-keys', model: 'moonshotai/Kimi-K3.1-Pro' },
  { id: 'fireworks-ai', label: 'Fireworks AI', url: 'https://app.fireworks.ai/settings/users/api-keys', model: 'accounts/fireworks/models/kimi-k3p1-pro' },
  { id: 'cohere', label: 'Cohere', url: 'https://dashboard.cohere.com/api-keys', model: 'command-a-plus-05-2026' },
  { id: 'huggingface', label: 'Hugging Face', url: 'https://huggingface.co/settings/tokens', model: 'moonshotai/Kimi-K3.1-Pro' },
  { id: 'minimax', label: 'MiniMax', url: 'https://platform.minimax.io', model: 'MiniMax-M3.1-Flash' },
  { id: 'alibaba', label: 'Alibaba', url: 'https://modelstudio.console.alibabacloud.com', model: 'qwen3.8-max' }
];

const PROVIDER_IDS: ReadonlySet<string> = new Set(OPENCODE_PROVIDERS.map((entry) => entry.id));

export const isOpenCodeProvider = (id: unknown): id is string => typeof id === 'string' && PROVIDER_IDS.has(id);
