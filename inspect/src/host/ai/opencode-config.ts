import { Agent, FEEGA_MODELS } from '../../../../src/lib/ai-models';
import type { RelayLease } from './credits-relay';

const PROVIDER = 'feega';
const PROVIDER_PACKAGE = '@ai-sdk/openai-compatible';
const ENABLED = '1';

const others = FEEGA_MODELS.filter((model) => model.agent === Agent.OpenCode);

export function openCodeEnv(lease: RelayLease): Record<string, string> {
  const config = {
    autoupdate: false,
    model: `${PROVIDER}/${others[0].gateway}`,
    provider: {
      [PROVIDER]: {
        npm: PROVIDER_PACKAGE,
        name: 'Feega',
        options: { baseURL: `${lease.url}/v1`, apiKey: lease.secret },
        models: Object.fromEntries(others.map((model) => [model.gateway, { name: model.label }]))
      }
    }
  };

  return { OPENCODE_CONFIG_CONTENT: JSON.stringify(config), OPENCODE_DISABLE_PROJECT_CONFIG: ENABLED, OPENCODE_DISABLE_AUTOUPDATE: ENABLED, OPENCODE_DISABLE_MODELS_FETCH: ENABLED };
}
