import { join } from 'node:path';
import { VIEWPORT, Screen } from './ports';
import type { Unreachable } from './crawl';
import type { Found } from './routes';
import { SSIM_THRESHOLD, type Verification } from './verify';

export enum Verdict {
  Passed = 'passed',
  Failed = 'failed',
  Unchecked = 'unchecked'
}

export type ImportReport = {
  source: string;
  dir: string;
  found: Found[];
  migrated: string[];
  unreachable: Unreachable[];
  assets: number;
  bytes: number;
  verification: Verification | null;
};

const BYTES_PER_MB = 1024 * 1024;
const SCREEN_WIDTHS = Object.values(Screen).map((screen) => VIEWPORT[screen].width).join(' and ');

const externalOf = (verification: Verification): string[] => verification.network.flatMap((row) => row.audit.external);

const missingOf = (verification: Verification): string[] => verification.network.flatMap((row) => row.audit.missing);

const belowOf = (verification: Verification) => verification.fidelity.filter((row) => row.ssim < SSIM_THRESHOLD);

const FINDINGS_THAT_FAIL: ((verification: Verification) => unknown[])[] = [belowOf, missingOf];

export function verdictOf({ verification }: ImportReport): Verdict {
  if (!verification) {
    return Verdict.Unchecked;
  }

  const failed = FINDINGS_THAT_FAIL.some((findings) => findings(verification).length);

  return failed ? Verdict.Failed : Verdict.Passed;
}

const routeLines = (report: ImportReport): string[] => [
  `routes: ${report.found.length} found, ${report.migrated.length} migrated, ${report.unreachable.length} unreachable`,
  ...report.unreachable.map((route) => `  unreachable: ${route.url} (${route.why})`)
];

function networkLines(verification: Verification): string[] {
  const external = [...new Set(externalOf(verification))];
  const missing = [...new Set(missingOf(verification))];
  const head = external.length ? `network: ${external.length} requests to other hosts` : `network: 0 requests to other hosts at load and scroll, at ${SCREEN_WIDTHS}`;

  return [head, ...external.map((request) => `  external: ${request}`), ...missing.map((request) => `  missing: ${request}`)];
}

function warningLines(verification: Verification): string[] {
  const perHost = new Map<string, number>();
  for (const request of new Set(externalOf(verification))) {
    const host = new URL(request.split(' ')[1]).host;
    perHost.set(host, (perHost.get(host) ?? 0) + 1);
  }

  return [...perHost].map(([host, count]) => `warning: still loads ${count} ${count === 1 ? 'file' : 'files'} from ${host} at runtime`);
}

const fidelityLines = (report: ImportReport, verification: Verification): string[] => [
  `similarity to the original (SSIM, at least ${SSIM_THRESHOLD}):`,
  ...verification.fidelity.map((row) => `  ${row.route} at ${VIEWPORT[row.screen].width}: ${row.ssim} ${join(report.dir, row.compare)}`)
];

function verificationLines(report: ImportReport): string[] {
  if (!report.verification) {
    return ['verification: skipped'];
  }

  return [...networkLines(report.verification), ...warningLines(report.verification), ...fidelityLines(report, report.verification)];
}

const verdictLine = (report: ImportReport): string => {
  const verdict = verdictOf(report);
  if (verdict === Verdict.Failed) {
    return `FAILED: the site is in ${report.dir} but does not match the original. See the lines above.`;
  }

  return verdict === Verdict.Passed ? `OK: ${report.dir}` : `Imported: ${report.dir}`;
};

export const summaryLines = (report: ImportReport): string[] => [
  `imported ${report.source}`,
  ...routeLines(report),
  `assets: ${report.assets} files, ${(report.bytes / BYTES_PER_MB).toFixed(1)} MB, all downloaded`,
  ...verificationLines(report),
  verdictLine(report)
];
