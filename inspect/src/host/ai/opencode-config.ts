import { join } from 'node:path';
import { Agent, FEEGA_MODELS, type FeegaModel } from '../../../../src/lib/ai-models';
import { CLOUD_SANDBOX_HOST, HOST_ENV } from '../../sources';
import { OPENCODE_PROVIDERS } from '../../opencode-providers';
import { feegaHome } from '../feega-home';
import type { RelayLease } from './credits-relay';
import { envOpenCodeKeyStore } from './opencode-key';

const PROVIDER = 'feega';
const PROVIDER_PACKAGE = '@ai-sdk/openai-compatible';
const ENABLED = '1';
const FREE_PROVIDER = 'opencode';
const ASK_ALL = 'ask';
const XDG_DATA_HOME = 'XDG_DATA_HOME';
const OPENCODE_DATA = 'opencode-data';

const onCloudHost = (): boolean => process.env[HOST_ENV] === CLOUD_SANDBOX_HOST;

export const openCodeModelOf = (model: FeegaModel): string => `${PROVIDER}/${model.gateway}`;

const others = FEEGA_MODELS.filter((model) => model.agent === Agent.OpenCode);

const SEES_PICTURES = { attachment: true, modalities: { input: ['text', 'image'], output: ['text'] } };

const READS_TEXT = { attachment: false, modalities: { input: ['text'], output: ['text'] } };

const CONTEXT = 1_000_000;
const OUTPUT = 64_000;

const abilitiesOf = ({ free }: FeegaModel) => ({ ...(free ? READS_TEXT : SEES_PICTURES), limit: { context: free?.context ?? CONTEXT, output: OUTPUT } });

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
        models: Object.fromEntries(others.map((model) => [model.gateway, { name: model.label, ...abilitiesOf(model) }]))
      }
    }
  };

  const env: Record<string, string> = {
    OPENCODE_CONFIG_CONTENT: JSON.stringify(config),
    OPENCODE_DISABLE_PROJECT_CONFIG: ENABLED,
    OPENCODE_DISABLE_AUTOUPDATE: ENABLED,
    OPENCODE_DISABLE_MODELS_FETCH: ENABLED
  };
  if (onCloudHost()) {
    env[XDG_DATA_HOME] = join(feegaHome(), OPENCODE_DATA);
  }

  return env;
}

export function ownOpenCodeEnv(env: NodeJS.ProcessEnv): Record<string, string> {
  const keys = envOpenCodeKeyStore(env);
  const latest = keys?.latest();
  const provider = OPENCODE_PROVIDERS.find((item) => item.id === latest);
  if (!keys || !provider) {
    return {};
  }

  const config = {
    autoupdate: false,
    model: `${provider.id}/${provider.model}`,
    ...(!keys.connected().includes(FREE_PROVIDER) && { disabled_providers: [FREE_PROVIDER] })
  };

  return { OPENCODE_CONFIG_CONTENT: JSON.stringify(config), OPENCODE_DISABLE_AUTOUPDATE: ENABLED };
}
