import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ALREADY_APPLIED_SHARED_VERSIONS = [
  '0045',
  '0050',
  '0055',
  '0068',
  '0083',
  '0084',
  '0090',
  '0091',
  '0096',
  '0110',
  '0120',
  '0125',
  '0131',
  '0132',
  '0141',
  '0146',
  '0149',
  '0160',
  '0161',
  '0162',
  '0167',
  '0172',
  '0177',
  '0180',
  '0181',
  '0182',
  '0183',
  '0187',
  '0188',
  '0190',
  '0191',
  '0192',
  '0193',
  '0194',
  '0195',
  '0197',
  '0198',
  '0199',
  '0200',
  '0201',
  '0202',
  '0204',
  '0205',
  '0207',
  '0225',
  '0226',
  '20260921230000',
  '20260929230000',
  '20260930120000',
  '20261018120000',
  '20261024110000',
  '20261024120000',
  '20261112200000',
  '20261201120000',
  '20261202120000',
  '20261205160000',
  '20261205180000',
  '20261206150000',
  '20261220190000'
];

const versionOf = (file: string) => file.split('_')[0];

describe('migration versions', () => {
  it('are not shared by a new migration, only by the old ones already applied', () => {
    const seen = new Set<string>();
    const shared = new Set<string>();
    for (const file of readdirSync(join(process.cwd(), 'supabase/migrations')).filter((name) => name.endsWith('.sql'))) {
      const version = versionOf(file);
      if (seen.has(version)) {
        shared.add(version);
      }
      seen.add(version);
    }

    expect([...shared].sort()).toEqual(ALREADY_APPLIED_SHARED_VERSIONS);
  });
});
