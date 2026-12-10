import type { HomeRow } from '../../../../packages/home-ui/src/host';
import { frameworkLabelOf } from '../framework-label';
import { recentsOf } from './recents';
import { homeRowsOf, type KnownProject } from './rows';
import { scanProjects, type ScanFs } from './scan';
import type { ScanRules } from './scan-table';

export type RowSourceDeps = {
  home: string;
  settingsText: () => Promise<string | null>;
  fs: ScanFs;
  now: () => number;
  rules: ScanRules;
  scanned: (bucket: string) => void;
};

const BUCKETS: [limit: number, label: string][] = [
  [0, '0'],
  [5, '1-5'],
  [20, '6-20']
];
const MANY = '21+';

export const countBucket = (count: number) => BUCKETS.find(([limit]) => count <= limit)?.[1] ?? MANY;

async function existing(dirs: { dir: string; at: number }[], fs: ScanFs): Promise<KnownProject[]> {
  const known = await Promise.all(dirs.map(async ({ dir, at }) => ({ dir, at, manifest: await fs.manifest(dir) })));

  return known.flatMap(({ dir, at, manifest }) => (manifest === null ? [] : [{ dir, at, framework: frameworkLabelOf(manifest) }]));
}

export const homeRowSource = ({ home, settingsText, fs, now, rules, scanned }: RowSourceDeps) => async (): Promise<HomeRow[]> => {
  const recents = await existing(recentsOf(await settingsText()), fs);
  const found = await scanProjects(home, fs, now, rules);
  scanned(countBucket(found.length));

  return homeRowsOf(recents, found);
};
