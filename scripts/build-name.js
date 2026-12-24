const COMMIT_CHARS = 12;
const LOCAL = 'dev';

/** @param {string} version @param {Record<string, string | undefined>} env */
export const buildNameOf = (version, env) => `${version}+${(env.VERCEL_GIT_COMMIT_SHA || env.GITHUB_SHA || LOCAL).slice(0, COMMIT_CHARS)}`;
