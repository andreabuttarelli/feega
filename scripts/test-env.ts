const PINNED = {
  PUBLIC_SUPABASE_URL: 'http://localhost:54321',
  PUBLIC_SUPABASE_ANON_KEY: 'ci-placeholder-anon-key',
  PUBLIC_APP_URL: ''
};

export function pinTestEnv(env: Record<string, string | undefined> = process.env) {
  if (!env.VITEST) {
    return;
  }

  Object.assign(env, PINNED);
}
