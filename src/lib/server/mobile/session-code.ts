import { createHash, randomBytes } from 'node:crypto';

export const CODE_TTL_S = 60;

const MS_PER_SECOND = 1000;
const CODE_BYTES = 32;

export type CodeRow = { hash: string; userId: string; orgId: string; target: string; expiresAtMs: number; used?: boolean };

export type CodeStore = {
  put(row: CodeRow): Promise<void>;
  take(hash: string): Promise<CodeRow | null>;
};

type Issue = { userId: string; orgId: string; target: string; nowMs: number };

export const hashOf = (code: string): string => createHash('sha256').update(code).digest('hex');

export async function issueCode(store: CodeStore, { userId, orgId, target, nowMs }: Issue): Promise<string> {
  const code = randomBytes(CODE_BYTES).toString('base64url');
  await store.put({ hash: hashOf(code), userId, orgId, target, expiresAtMs: nowMs + CODE_TTL_S * MS_PER_SECOND });

  return code;
}

export async function redeemCode(store: CodeStore, code: string, nowMs: number): Promise<string | null> {
  const row = await store.take(hashOf(code));

  return row && row.expiresAtMs > nowMs ? row.target : null;
}
