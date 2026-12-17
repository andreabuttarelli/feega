import type { DesignAuditResult, DesignFinding } from './design-audit';

export type Caller = { by: string; route: string };

export type Sources = Record<string, string>;

const sourceOf = (finding: DesignFinding, sources: Sources): string | null => (finding.selector && sources[finding.selector]) || (finding.file ? `${finding.file}:${finding.line}` : null);

export function scoreReportOf({ score, findings, notice }: DesignAuditResult, { by, route }: Caller, sources: Sources) {
  return {
    by,
    route,
    overall: score?.score ?? null,
    letter: score?.letter ?? null,
    desktop: score?.desktop ?? null,
    phone: score?.mobile ?? null,
    categories: (score?.categories ?? []).map(({ id, label, score: desktop, mobile, reason }) => ({ id, label, desktop, phone: mobile, reason })),
    findings: findings.map((one) => ({
      rule: one.rule,
      category: one.category,
      name: one.name,
      severity: one.severity,
      selector: one.selector,
      source: sourceOf(one, sources),
      measured: one.measured ?? null,
      why: one.why ?? one.description,
      fix: one.fix ?? null
    })),
    ...(notice ? { notice } : {})
  };
}
