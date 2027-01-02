import type { LedgerRpc } from './ledger';

export enum UsageKind {
  Ai = 'ai',
  Cloud = 'cloud'
}

export type HoldMeta = { projectId: string | null; spentBy?: string | null };

export type PersonUsage = {
  person: string | null;
  project: string | null;
  kind: UsageKind;
  millicredits: number;
};

const MISSING_FN_CODES: readonly string[] = ['42883', 'PGRST202'];

type RawRow = { person?: unknown; project?: unknown; kind?: unknown; millicredits?: unknown };

export async function usageByPerson(db: LedgerRpc, orgId: string, sinceMs: number): Promise<PersonUsage[]> {
  const { data, error } = await db.rpc('org_usage_by_person', {
    _org_id: orgId,
    _since: new Date(sinceMs).toISOString()
  });

  if (error) {
    if (error.code && MISSING_FN_CODES.includes(error.code)) {
      return [];
    }

    throw new Error(`org_usage_by_person: ${error.message}`);
  }

  const rows = (Array.isArray(data) ? data : []) as RawRow[];

  return rows.map((row) => ({
    person: typeof row.person === 'string' ? row.person : null,
    project: typeof row.project === 'string' ? row.project : null,
    kind: row.kind === UsageKind.Cloud ? UsageKind.Cloud : UsageKind.Ai,
    millicredits: Number(row.millicredits) || 0
  }));
}
