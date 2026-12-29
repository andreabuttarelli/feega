import { Agent, FEEGA_MODELS, type FeegaModel } from '../../../../src/lib/ai-models';
import type { RelayLease } from './credits-relay';

const PROVIDER = 'feega';
const PROVIDER_PACKAGE = '@ai-sdk/openai-compatible';
const ENABLED = '1';
const ASK_ALL = 'ask';

export const openCodeModelOf = (model: FeegaModel): string => `${PROVIDER}/${model.gateway}`;

const others = FEEGA_MODELS.filter((model) => model.agent === Agent.OpenCode);

const SEES_PICTURES = { attachment: true, modalities: { input: ['text', 'image'], output: ['text'] } };

const HOLDS = { limit: { context: 1_000_000, output: 64_000 } };

export function openCodeEnv(lease: RelayLease, picked: FeegaModel): Record<string, string> {
  const config = {
    autoupdate: false,
    model: openCodeModelOf(picked),
    permission: ASK_ALL,
    provider: {
      [PROVIDER]: {
        npm: PROVIDER_PACKAGE,
        name: 'Feega',
        options: { baseURL: `${lease.url}/v1`, apiKey: lease.secret },
        models: Object.fromEntries(others.map((model) => [model.gateway, { name: model.label, ...SEES_PICTURES, ...HOLDS }]))
      }
    }
  };

  return { OPENCODE_CONFIG_CONTENT: JSON.stringify(config), OPENCODE_DISABLE_PROJECT_CONFIG: ENABLED, OPENCODE_DISABLE_AUTOUPDATE: ENABLED, OPENCODE_DISABLE_MODELS_FETCH: ENABLED };
}
