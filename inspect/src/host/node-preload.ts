import { join } from 'node:path';
import { Framework } from '@feega/dev-run/run-plan';

const PRELOADS: Partial<Record<Framework, string>> = {
  [Framework.Next]: 'next-preload.cjs',
  [Framework.Expo]: 'expo-preload.cjs'
};

export function preloadEnv(framework: Framework, bridgeDir: string, nodeOptions: string | undefined): Record<string, string> {
  const file = PRELOADS[framework];

  return file ? { NODE_OPTIONS: `${nodeOptions ?? ''} --require ${join(bridgeDir, file)}`.trim() } : {};
}
