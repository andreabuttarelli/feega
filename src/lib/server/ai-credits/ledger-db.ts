import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';
import { ledgerOf, type Ledger, type LedgerRpc } from './ledger';

const USE_PATH = 'src/lib/server/ai-credits/ledger-db.ts';

export const creditLedger = (): Ledger => ledgerOf(createServiceRoleDb(SERVICE_ROLE_USES.find((use) => use.path.startsWith(USE_PATH))!) as unknown as LedgerRpc);
