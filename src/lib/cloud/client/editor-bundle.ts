import { FEEGA_BUNDLE, FEEGA_VERSION } from './api-paths';

export const buildOf = (assetVersion: string, bundleHash: string) => `${assetVersion}:${bundleHash}`;

const NEVER_CACHED = { cache: 'no-store' } as const;

async function versionOf(): Promise<string> {
  const response = await fetch(`${FEEGA_VERSION}?${Date.now()}`, NEVER_CACHED);
  if (!response.ok) {
    throw new Error(`the editor version answered ${response.status}`);
  }

  return (await response.text()).trim();
}

async function fetchBundle() {
  const version = await versionOf();
  const response = await fetch(`${FEEGA_BUNDLE}?v=${version}`, NEVER_CACHED);
  if (!response.ok) {
    throw new Error(`the editor bundle answered ${response.status}`);
  }

  return { bundle: (await response.json()) as Record<string, string>, hash: version };
}

let started: ReturnType<typeof fetchBundle> | undefined;

export const editorBundle = () => (started ??= fetchBundle().catch((error) => ((started = undefined), Promise.reject(error))));

export const forgetEditorBundle = () => void (started = undefined);
