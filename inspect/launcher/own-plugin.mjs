import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const PROJECT_PLUGIN = 'feega-source-map';

export function dropProjectPlugin(editorPlugin) {
  return {
    name: 'feega-drop-project-bridge',
    configResolved(config) {
      const duplicates = config.plugins.filter((plugin) => plugin.name === PROJECT_PLUGIN && plugin !== editorPlugin);

      duplicates.forEach((plugin) => config.plugins.splice(config.plugins.indexOf(plugin), 1));
    }
  };
}

export function freshBridge(dir) {
  const hash = createHash('sha256');
  readdirSync(dir).filter((file) => file.endsWith('.js')).sort().forEach((file) => hash.update(file).update(readFileSync(join(dir, file))));

  return { name: `feega-bridge-${hash.digest('hex').slice(0, 12)}` };
}
