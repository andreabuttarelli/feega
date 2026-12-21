import { readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { SIGNALS_DIR, ignoreSignals } from '../signals/signal-store';
import { governanceReader } from './config';
import { spendGuard, type Ledger, type SpendGuard } from './spend';

export const USAGE_FILE = join(SIGNALS_DIR, 'governance-usage.json');

const loaded = (path: string): Ledger | undefined => {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as Ledger;
  } catch {
    return undefined;
  }
};

export function storedSpend(root: () => string, now: () => number = Date.now): SpendGuard {
  const governance = governanceReader(root);

  return spendGuard({
    limits: () => governance().limits,
    now,
    load: () => loaded(join(root(), USAGE_FILE)),
    save: (ledger) => void ignoreSignals(root()).then(() => writeFile(join(root(), USAGE_FILE), JSON.stringify(ledger))).catch(() => undefined)
  });
}
