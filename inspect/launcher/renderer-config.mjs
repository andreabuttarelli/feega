import { readdirSync } from 'node:fs';

const CONFIG_FILE = /^electron\.vite\.config\.[cm]?[jt]s$/;

export async function rendererConfigOf(dir, loadElectronVite) {
  if (!readdirSync(dir).some((name) => CONFIG_FILE.test(name))) {
    return null;
  }

  const { resolveConfig } = await loadElectronVite();
  const { config } = await resolveConfig({ root: dir }, 'serve', 'development');

  return config?.renderer ?? null;
}
