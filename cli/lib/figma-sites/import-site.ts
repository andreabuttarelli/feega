import { join } from 'node:path';
import { crawl } from './crawl';
import { completeAssets, mirror } from './mirror';
import type { Builder, Crawler, Judge, Served, Sink } from './ports';
import { WORK_DIR, folderNameOf, projectFiles } from './project';
import { Verdict, summaryLines, verdictOf, type ImportReport } from './report';
import { verify, type Verification } from './verify';

export enum Check {
  Run = 'run',
  Skip = 'skip'
}

export type ImportRequest = { url: string; dir: string; limit: number; check: Check };

export type ImportDeps = {
  crawler: Crawler;
  judge: Judge;
  builder: Builder;
  sink: Sink;
  serve: (dir: string) => Promise<Served>;
  pause: () => Promise<void>;
  say: (line: string) => void;
};

export type Outcome = { verdict: Verdict; lines: string[]; report: ImportReport };

const DIST_DIR = 'dist';
const REPORT_FILE = `${WORK_DIR}/report.json`;

async function verified(request: ImportRequest, deps: ImportDeps, routes: string[]): Promise<Verification> {
  const { builder, serve, say } = deps;
  const origin = new URL(request.url).origin;
  say('installing dependencies');
  await builder.install(request.dir, say);
  say('building the site');
  await builder.build(request.dir, say);

  const served = await serve(join(request.dir, DIST_DIR));
  try {
    return await verify(deps.judge, { origin, base: served.baseUrl, routes, compareDir: `${WORK_DIR}/compare`, answersOriginal: async (path) => Boolean(await deps.crawler.get(`${origin}${path}`)), pause: deps.pause, say });
  } finally {
    await served.close();
  }
}

export async function importSite(request: ImportRequest, deps: ImportDeps): Promise<Outcome> {
  const { crawler, sink, say } = deps;
  if (await sink.occupied(request.dir)) {
    throw new Error(`${request.dir} already has files. Pick another folder.`);
  }

  say(`reading ${request.url}`);
  const crawled = await crawl(crawler, { startUrl: request.url, limit: request.limit, pause: deps.pause, say });
  if (!crawled.docs.length) {
    throw new Error(`No page of ${request.url} could be captured.`);
  }

  say('downloading assets');
  const assets = new Map(crawler.captured());
  await completeAssets(assets, crawled.docs, crawler.get);
  await sink.write(request.dir, { ...mirror(crawled, assets), ...projectFiles(folderNameOf(request.url), request.url) });

  const routes = crawled.docs.map((doc) => doc.route);
  const verification = request.check === Check.Run ? await verified(request, deps, routes) : null;
  const report: ImportReport = {
    source: request.url,
    dir: request.dir,
    found: crawled.found,
    migrated: crawled.docs.map((doc) => doc.url),
    unreachable: crawled.unreachable,
    assets: assets.size,
    bytes: [...assets.values()].reduce((total, asset) => total + asset.body.length, 0),
    verification
  };

  await sink.write(request.dir, { ...verification?.images, [REPORT_FILE]: `${JSON.stringify({ ...report, verification: verification && { fidelity: verification.fidelity, network: verification.network } }, null, 2)}\n` });

  return { verdict: verdictOf(report), lines: summaryLines(report), report };
}
