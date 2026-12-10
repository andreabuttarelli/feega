const LATEST_URL = 'https://registry.npmjs.org/feega/latest';
const TIMEOUT_MS = 5000;

export async function releaseVersionOf({ fetch: get = fetch, fallback }) {
  try {
    const response = await get(LATEST_URL, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    const body = await response.json();

    return response.ok && typeof body.version === 'string' ? body.version : fallback;
  } catch {
    return fallback;
  }
}

const VERSION_FLAG = '--version=';
const RELEASE_FLAG = '--release-version';
const TAG_REF = 'tag';
const TAG_VERSION = /v(\d[^/]*)$/;

const tagVersionOf = (env) => (env.GITHUB_REF_TYPE === TAG_REF ? env.GITHUB_REF_NAME?.match(TAG_VERSION)?.[1] : undefined);

export async function versionToBuild({ argv, env, fallback }) {
  const told = argv.find((arg) => arg.startsWith(VERSION_FLAG))?.slice(VERSION_FLAG.length);
  const version = told ?? (argv.includes(RELEASE_FLAG) ? await releaseVersionOf({ fallback }) : fallback);
  const tagged = tagVersionOf(env);

  if (tagged !== undefined && tagged !== version) {
    throw new Error(`${version} is not the tag version ${tagged}`);
  }

  return version;
}
