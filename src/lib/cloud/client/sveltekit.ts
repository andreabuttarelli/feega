import { PREVIEW_BASE_PLACEHOLDER } from '../preview-placeholder';
import { PREVIEW_BUILD_ENV, PREVIEW_OUT_DIR } from './client-preview';

const CONFIG = 'svelte.config.js';
const USER_CONFIG = 'svelte.config.vm-base.js';

export const PrefixKept = { Yes: 'yes', No: 'no' } as const;

export type Files = Record<string, Uint8Array>;

const WRAPPER = `import config from './${USER_CONFIG}';

const kit = { ...config.kit, paths: { ...config.kit?.paths, base: \`/preview/\${process.env.PORT}\` } };

async function staticKit() {
  const { default: adapter } = await import(process.env.${PREVIEW_BUILD_ENV});

  return {
    ...config.kit,
    adapter: adapter({ pages: '${PREVIEW_OUT_DIR}', assets: '${PREVIEW_OUT_DIR}', fallback: 'index.html', precompress: false, strict: false }),
    paths: { base: '${PREVIEW_BASE_PLACEHOLDER}', relative: false },
    prerender: { ...config.kit?.prerender, entries: ['*'], handleHttpError: 'warn', handleMissingId: 'warn', handleEntryGeneratorMismatch: 'warn' }
  };
}

export default { ...config, kit: process.env.${PREVIEW_BUILD_ENV} ? await staticKit() : kit };
`;

export function sveltekitInVm(files: Files) {
  if (!files[CONFIG]) {
    return { files, prefix: PrefixKept.No };
  }

  const { [CONFIG]: user, ...rest } = files;

  return { files: { ...rest, [USER_CONFIG]: user, [CONFIG]: new TextEncoder().encode(WRAPPER) }, prefix: PrefixKept.Yes };
}

export function sveltekitOutOfVm(files: Files) {
  if (!files[USER_CONFIG]) {
    return files;
  }

  const { [USER_CONFIG]: user, [CONFIG]: _, ...rest } = files;

  return { ...rest, [CONFIG]: user };
}
