import type { Grade } from '../../../../packages/site-grade/src/types';
import { AuditScope, type DesignAudit } from './design-audit';
import { findingsOf, scoreOf } from './score-findings';

export type Grader = (url: string) => Promise<Grade>;

export const withScore = (audit: DesignAudit, grade: Grader): DesignAudit => ({
  async run(scope, url) {
    const plain = audit.run(scope, url);
    if (scope !== AuditScope.Browser || !url) {
      return plain;
    }

    const [result, graded] = await Promise.all([plain, grade(url).catch(() => null)]);

    return graded ? { ...result, findings: [...result.findings, ...findingsOf(graded)], score: scoreOf(graded) } : result;
  }
});
