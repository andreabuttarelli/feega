export enum AuditScope {
  Source = 'source',
  Browser = 'browser'
}

export enum AuditState {
  Ready = 'ready',
  Missing = 'missing',
  Failed = 'failed'
}

export enum DesignSeverity {
  Warning = 'warning',
  Error = 'error'
}

export type DesignFinding = { rule: string; name: string; description: string; severity: DesignSeverity; category: string; file: string | null; line: number; selector: string | null; snippet: string; measured?: string; why?: string; fix?: string };

export type DesignScore = { score: number; letter: string; desktop: number; mobile: number; categories: { id: string; label: string; score: number; mobile: number; reason: string }[] };

export type DesignAuditResult = { state: AuditState; findings: DesignFinding[]; score?: DesignScore; notice?: string };

export type DesignAudit = { run: (scope: AuditScope, url?: string) => Promise<DesignAuditResult> };
