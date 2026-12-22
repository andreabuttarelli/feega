import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';
import { ledgerOf, type Ledger, type LedgerRpc } from './ledger';
import { planLedgerOf, type PlanLedger } from './plan-ledger';

const USE_PATH = 'src/lib/server/ai-credits/ledger-db.ts';

const rpc = (): LedgerRpc => createServiceRoleDb(SERVICE_ROLE_USES.find((use) => use.path.startsWith(USE_PATH))!) as unknown as LedgerRpc;

export const creditLedger = (): Ledger => ledgerOf(rpc());

export const planLedger = (): PlanLedger => planLedgerOf(rpc());
