import type { Grade } from '../../../../packages/site-grade/src/types';
import { AuditScope, type DesignAudit } from './design-audit';
import { findingsOf, scoreOf } from './score-findings';

export type Graded = { desktop: Grade; mobile: Grade };

export type Grader = (url: string) => Promise<Graded>;

export class NoBrowser extends Error {}

export const NO_BROWSER_NOTICE = 'The design score needs Chrome or Chromium. Install one, or run npx playwright install chromium.';

const noticeOf = (error: unknown): string => (error instanceof NoBrowser ? NO_BROWSER_NOTICE : `The design score could not measure this page: ${(error as Error).message}`);

export const withScore = (audit: DesignAudit, grade: Grader): DesignAudit => ({
  async run(scope, url) {
    const plain = audit.run(scope, url);
    if (scope !== AuditScope.Browser || !url) {
      return plain;
    }

    const graded = grade(url).then(
      (both) => ({ both }),
      (error: unknown) => ({ notice: noticeOf(error) })
    );
    const [result, outcome] = await Promise.all([plain, graded]);

    if ('notice' in outcome) {
      return { ...result, notice: outcome.notice };
    }

    return { ...result, findings: [...result.findings, ...findingsOf(outcome.both.desktop)], score: scoreOf(outcome.both.desktop, outcome.both.mobile) };
  }
});
