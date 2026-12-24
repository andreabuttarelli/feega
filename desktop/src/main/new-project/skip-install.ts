import { symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ScaffoldPorts } from '../../../../cli/lib/scaffold/scaffold';

export const SKIP_INSTALL_ENV = 'FEEGA_SKIP_INSTALL_FROM';

const PLAIN_VITE_CONFIG = 'export default {};\n';
const PLAIN_DEV_SCRIPT = JSON.stringify({ name: 'fixture', private: true, type: 'module', scripts: { dev: 'vite --host 127.0.0.1' } });

export const skippingInstall =
  (donor: string, ports: (signal?: AbortSignal) => ScaffoldPorts) =>
  (signal?: AbortSignal): ScaffoldPorts => ({
    ...ports(signal),
    install: async (dir) => {
      await symlink(join(donor, 'node_modules'), join(dir, 'node_modules'));
      await writeFile(join(dir, 'vite.config.ts'), PLAIN_VITE_CONFIG);
      await writeFile(join(dir, 'package.json'), PLAIN_DEV_SCRIPT);
    }
  });
