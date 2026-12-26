import { createRequire } from 'node:module';

export type NativeJsxTag = { offset: number; line: number; col: number; name: string };

export type FeegaNative = {
  scanProject: (root: string, maxFiles: number) => string[];
  jsxTags: (source: string, filename: string) => NativeJsxTag[];
};

const require = createRequire(import.meta.url);

let cached: FeegaNative | null | undefined;

export function loadNative(): FeegaNative | null {
  if (cached !== undefined) {
    return cached;
  }
  try {
    cached = require('./feega-native.darwin-arm64.node') as FeegaNative;
  } catch {
    cached = null;
  }
  return cached;
}
