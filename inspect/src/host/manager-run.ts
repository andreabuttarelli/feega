import { resolveBin, type Resolved } from '@feega/dev-run/manager-bin';
import type { ToolPorts } from '@feega/dev-run/tool-path';
import { viaCorepack } from './corepack-bin';

export function launchableOf(argv: string[], env: NodeJS.ProcessEnv, ports: ToolPorts, corepack: boolean): Resolved {
  const via = viaCorepack(argv, corepack);
  const resolved = resolveBin(via.argv, env, ports);

  return 'absent' in resolved ? resolved : { argv: resolved.argv, env: { ...via.env, ...resolved.env } };
}
