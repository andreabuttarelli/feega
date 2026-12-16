import { Check, importSite, type Outcome } from './import-site';
import { fileSink, npmBuilder, serveFolder } from './node-ports';
import { PlaywrightSite } from './playwright-site';
import { launchChromium } from './playwright-runtime';

export { Check } from './import-site';
export type { Outcome } from './import-site';

const POLITE_MS = 1500;
const PAGE_LIMIT = 60;

export type RunImport = { url: string; dir: string; cwd: string; check: Check; say: (line: string) => void };

export const homeMigration = (cwd: string) => (ask: { url: string; dir: string }, say: (line: string) => void): Promise<Outcome> => runImport({ ...ask, cwd, check: Check.Run, say });

const pause = () => new Promise<void>((resolve) => setTimeout(resolve, POLITE_MS));

export async function runImport({ url, dir, cwd, check, say }: RunImport): Promise<Outcome> {
  const site = await PlaywrightSite.open(await launchChromium(cwd, say));
  try {
    return await importSite({ url, dir, limit: PAGE_LIMIT, check }, { crawler: site, judge: site, builder: npmBuilder, sink: fileSink, serve: serveFolder, pause, say });
  } finally {
    await site.close();
  }
}
