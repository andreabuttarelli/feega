export type OpenCodeProvider = {
  readonly id: string;
  readonly label: string;
  readonly url: string;
};

export type PlanProvider = {
  id: string;
  label: string;
  url: string;
  connected: boolean;
};

export const DEFAULT_OPENCODE_PROVIDER = 'opencode-go';

export const OPENCODE_PROVIDERS: readonly OpenCodeProvider[] = [
  { id: 'opencode-go', label: 'OpenCode Go', url: 'https://opencode.ai/auth' },
  { id: 'opencode', label: 'OpenCode Zen', url: 'https://opencode.ai/auth' },
  { id: 'openrouter', label: 'OpenRouter', url: 'https://openrouter.ai/keys' },
  { id: 'anthropic', label: 'Anthropic', url: 'https://console.anthropic.com/settings/keys' },
  { id: 'openai', label: 'OpenAI', url: 'https://platform.openai.com/api-keys' },
  { id: 'google', label: 'Google Gemini', url: 'https://aistudio.google.com/apikey' },
  { id: 'deepseek', label: 'DeepSeek', url: 'https://platform.deepseek.com/api_keys' },
  { id: 'xai', label: 'xAI', url: 'https://console.x.ai' },
  { id: 'groq', label: 'Groq', url: 'https://console.groq.com/keys' },
  { id: 'mistral', label: 'Mistral', url: 'https://console.mistral.ai/api-keys' },
  { id: 'moonshotai', label: 'Moonshot AI', url: 'https://platform.moonshot.ai/console/api-keys' },
  { id: 'zai', label: 'Z.AI', url: 'https://z.ai/manage-apikey/apikey-list' },
  { id: 'vercel', label: 'Vercel AI Gateway', url: 'https://vercel.com/dashboard/ai-gateway' },
  { id: 'cerebras', label: 'Cerebras', url: 'https://cloud.cerebras.ai' },
  { id: 'togetherai', label: 'Together AI', url: 'https://api.together.ai/settings/api-keys' },
  { id: 'fireworks-ai', label: 'Fireworks AI', url: 'https://fireworks.ai/account/api-keys' },
  { id: 'cohere', label: 'Cohere', url: 'https://dashboard.cohere.com/api-keys' },
  { id: 'huggingface', label: 'Hugging Face', url: 'https://huggingface.co/settings/tokens' },
  { id: 'minimax', label: 'MiniMax', url: 'https://platform.minimax.io' },
  { id: 'alibaba', label: 'Alibaba', url: 'https://modelstudio.console.alibabacloud.com' }
];

const PROVIDER_IDS: ReadonlySet<string> = new Set(OPENCODE_PROVIDERS.map((entry) => entry.id));

export const isOpenCodeProvider = (id: unknown): id is string => typeof id === 'string' && PROVIDER_IDS.has(id);
