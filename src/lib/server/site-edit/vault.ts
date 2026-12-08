import { envDb } from '$lib/server/cloud-env/service-db';
import { envOf, listEnv, putEnv } from '$lib/server/cloud-env/store';

export type Vault = {
  names: (projectId: string) => Promise<string[]>;
  values: (projectId: string) => Promise<Record<string, string>>;
  put: (projectId: string, userId: string, vars: { key: string; value: string }[]) => Promise<void>;
};

export const realVault = (): Vault => ({
  names: async (projectId) => (await listEnv(envDb(), projectId)).map((one) => one.key),
  values: (projectId) => envOf(envDb(), projectId),
  put: async (projectId, userId, vars) => void (await putEnv(envDb(), { projectId, userId }, vars))
});
