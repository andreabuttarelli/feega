import { fileAccountStore, renewAt, renewing, type AccountStore } from '../../inspect/src/host/account';
import { CLOUD_BASE, cloudApi } from '../../inspect/src/host/cloud-api';
import { RELAY_URL } from '../../inspect/src/host/share/share-host';
import { bearerOf } from './mcp/auth';

const WEB_URL_VAR = 'FEEGA_WEB_URL';
const RELAY_URL_VAR = 'FEEGA_RELAY_URL';
const SHARE_TOKEN_VAR = 'FEEGA_SHARE_HOST_TOKEN';

export const callerTokenOf = async (env: NodeJS.ProcessEnv, store: AccountStore) => (await bearerOf({ env, store })) ?? env[SHARE_TOKEN_VAR] ?? null;

export const cloudApiOf = (env: NodeJS.ProcessEnv, store: AccountStore) => cloudApi({ base: env[WEB_URL_VAR], token: () => callerTokenOf(env, store) });

export const accountStoreOf = (env: NodeJS.ProcessEnv) => renewing(fileAccountStore(), renewAt(env[WEB_URL_VAR] ?? CLOUD_BASE));

export const relayUrlOf = (env: NodeJS.ProcessEnv) => env[RELAY_URL_VAR] ?? RELAY_URL;
