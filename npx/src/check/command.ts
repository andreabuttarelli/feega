import { writeFile } from 'node:fs/promises';
import { checkSite, type Statuses } from './run';
import type { OpenProbe } from './browser';

type Check = { url: string; routes: string[]; out: string; say: (line: string) => void; open: () => Promise<OpenProbe>; statuses: Statuses };

const total = (counts: number[]): number => counts.reduce((sum, count) => sum + count, 0);

export async function runCheck({ url, routes, out, say, open, statuses }: Check): Promise<number> {
  let browser: OpenProbe | undefined;
  try {
    browser = await open();
    const pages = await checkSite({ base: url, routes, probe: browser.probe, statuses });
    await writeFile(out, `${JSON.stringify(pages, null, 2)}\n`);
    const count = total(pages.map((page) => page.count));
    say(`feega: ${pages.length} ${pages.length === 1 ? 'page' : 'pages'} checked, ${count} ${count === 1 ? 'problem' : 'problems'}, written to ${out}`);

    return 0;
  } catch (error) {
    say(`feega: ${(error as Error).message}`);

    return 1;
  } finally {
    await browser?.close();
  }
}
