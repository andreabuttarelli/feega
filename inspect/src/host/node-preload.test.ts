import { describe, expect, it } from 'vitest';
import { Framework } from '@feega/dev-run/run-plan';
import { preloadEnv } from './node-preload';

const BRIDGE = '/app/node_modules/.feega-inspect';

describe('preloadEnv', () => {
  it('makes Next load its source loader', () => {
    expect(preloadEnv(Framework.Next, BRIDGE, undefined)).toEqual({ NODE_OPTIONS: `--require ${BRIDGE}/next-preload.cjs` });
  });

  it('makes Expo load the Metro transformer wrapper', () => {
    expect(preloadEnv(Framework.Expo, BRIDGE, undefined)).toEqual({ NODE_OPTIONS: `--require ${BRIDGE}/expo-preload.cjs` });
  });

  it('keeps the options the person already set', () => {
    expect(preloadEnv(Framework.Expo, BRIDGE, '--max-old-space-size=4096')).toEqual({ NODE_OPTIONS: `--max-old-space-size=4096 --require ${BRIDGE}/expo-preload.cjs` });
  });

  it('adds nothing for a framework that stamps another way', () => {
    expect(preloadEnv(Framework.Astro, BRIDGE, '--max-old-space-size=4096')).toEqual({});
  });
});
