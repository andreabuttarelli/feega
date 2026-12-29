import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT_LAYOUTS, styleImportsOf } from './layout-imports.ts';

export { styleImportsOf };

export function layoutStylesOf(root: string): string[] {
  return ROOT_LAYOUTS.filter((file) => existsSync(join(root, file))).flatMap((file) => styleImportsOf(readFileSync(join(root, file), 'utf8'), file));
}
