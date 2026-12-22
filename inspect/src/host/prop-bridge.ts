import { readFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { adapterOf } from '../../../packages/source-map/src/mount-adapters';
import type { ApplyAsk } from '../messages';
import type { PropsBridge } from './prop-routes';
import { controlsReply, setProps, type SetDeps } from './prop-set';

type Outcome = { ok: true } | { ok: false; reason: string };

export function propsBridge(root: string, apply: (ask: ApplyAsk) => Promise<Outcome | null>): PropsBridge {
  const deps: SetDeps = {
    controls: async (file) => {
      const code = await readFile(join(root, file), 'utf8').catch(() => null);

      return code === null ? null : adapterOf(file).controls(code, file, basename(file, extname(file)), root);
    },
    apply: async (ask) => (await apply(ask)) ?? { ok: false, reason: 'The write was held back.' }
  };

  return { controls: (file) => controlsReply(deps, file), set: (ask) => setProps(deps, ask) };
}
