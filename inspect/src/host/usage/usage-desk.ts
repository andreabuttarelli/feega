import { ToView, type ViewMessage } from '../../messages';
import type { AgentCost, DailyTokens } from './cost-ledger';
import type { CreditUse, UseGroup } from './credit-use';
import type { QuotaReading } from './quota-book';

export enum UsageScope {
  Own = 'own',
  Credits = 'credits'
}

export type UsageReport = { scope: UsageScope; costs: Record<string, AgentCost>; agents: Record<string, QuotaReading>; tokens: Record<string, DailyTokens>; use: CreditUse | null };

export type UsagePorts = {
  post: (message: ViewMessage) => unknown;
  scope: () => UsageScope;
  costs: () => Record<string, AgentCost>;
  tokens: () => Record<string, DailyTokens>;
  quotas: () => Promise<Record<string, QuotaReading>>;
  use?: (by: UseGroup) => Promise<CreditUse | null>;
};

export function usageDesk(ports: UsagePorts): (by: UseGroup) => Promise<void> {
  const tell = (report: Partial<UsageReport>) => void ports.post({ kind: ToView.Usage, report });

  const limits = async () => tell({ agents: await ports.quotas() });

  const history = async (by: UseGroup) => {
    const use = await Promise.resolve()
      .then(() => ports.use?.(by) ?? null)
      .catch(() => null);
    tell({ use });
  };

  const creditsOnly = ({ feega }: Record<string, DailyTokens>): Record<string, DailyTokens> => (feega ? { feega } : {});

  return async (by) => {
    const scope = ports.scope();
    if (scope === UsageScope.Credits) {
      tell({ scope, costs: {}, agents: {}, tokens: creditsOnly(ports.tokens()) });
      return history(by);
    }

    tell({ scope, costs: ports.costs(), tokens: ports.tokens() });
    await Promise.all([limits(), history(by)]);
  };
}
