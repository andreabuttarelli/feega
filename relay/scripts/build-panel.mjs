import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SOURCE = new URL('../../npx/dist/webview', import.meta.url);
const TARGET = new URL('../panel-assets', import.meta.url);

export function buildPanelAssets(source = SOURCE, target = TARGET) {
  const sourcePath = fileURLToPath(source);
  const targetPath = fileURLToPath(target);
  if (!existsSync(sourcePath)) {
    throw new Error(`panel assets missing: ${sourcePath}`);
  }

  rmSync(targetPath, { recursive: true, force: true });
  mkdirSync(targetPath, { recursive: true });
  cpSync(sourcePath, targetPath, {
    recursive: true,
    filter: (path) => !path.endsWith('.map')
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  buildPanelAssets();
}
