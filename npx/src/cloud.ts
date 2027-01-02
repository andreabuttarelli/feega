import { accountToken, liveAccount, type AccountStore } from '../../inspect/src/host/account';
import type { HomeAccount } from '../../inspect/src/host/ai/home-ai';
import { cloudApi } from '../../inspect/src/host/cloud-api';
import { RELAY_URL } from '../../inspect/src/host/share/share-host';
import { CREDENTIAL_VAR, machineAccountStore } from '../../inspect/src/host/machine-credential';
import { bearerOf } from './mcp/auth';

const WEB_URL_VAR = 'FEEGA_WEB_URL';
const RELAY_URL_VAR = 'FEEGA_RELAY_URL';
const SHARE_TOKEN_VAR = 'FEEGA_SHARE_HOST_TOKEN';

export const callerTokenOf = async (env: NodeJS.ProcessEnv, store: AccountStore) => (await bearerOf({ env, store })) ?? env[SHARE_TOKEN_VAR] ?? null;

export const cloudApiOf = (env: NodeJS.ProcessEnv, store: AccountStore) => cloudApi({ base: env[WEB_URL_VAR], token: () => callerTokenOf(env, store) });

export const accountStoreOf = (env: NodeJS.ProcessEnv) => (env[CREDENTIAL_VAR] ? machineAccountStore(env) : liveAccount(env));

export const relayUrlOf = (env: NodeJS.ProcessEnv) => env[RELAY_URL_VAR] ?? RELAY_URL;

export const homeAccountOf = (store: AccountStore, api: ReturnType<typeof cloudApi>): HomeAccount => ({
  gateway: async () => {
    const token = await accountToken(store);

    return token ? { url: api.gatewayUrl, token } : null;
  },
  credits: api.credits,
  creditUse: api.creditUse
});
