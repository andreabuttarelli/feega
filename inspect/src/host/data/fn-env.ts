export type EnvVars = Record<string, string | undefined>;

const FEEGA_OWN = /^(FEEGA_|RELAY_)/i;
const CODE_LOADING = /^(NODE_OPTIONS|NODE_PATH|LD_|DYLD_)/;

export function childEnv(declared: Record<string, string>, host: EnvVars): Record<string, string> {
  const own = Object.entries(declared).filter(([name]) => !FEEGA_OWN.test(name) && !CODE_LOADING.test(name));

  return { ...Object.fromEntries(own), PATH: host.PATH ?? '' };
}
