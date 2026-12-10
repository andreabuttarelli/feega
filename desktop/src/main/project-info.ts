import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { frameworkLabelOf } from '../../../inspect/src/host/framework-label';

export function frameworkOf(dir: string): string {
  try {
    return frameworkLabelOf(readFileSync(join(dir, 'package.json'), 'utf8'));
  } catch {
    return frameworkLabelOf('');
  }
}
