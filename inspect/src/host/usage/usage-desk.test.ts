import { describe, expect, it, vi } from 'vitest';
import { ToView, type ViewMessage } from '../../messages';
import { UseGroup } from './credit-use';
import { usageDesk, UsageScope, type UsagePorts } from './usage-desk';

const DAY = { '2027-01-02': { input: 1, output: 2, cachedRead: 3, cachedWrite: 0 } };

const setup = (over: Partial<UsagePorts> = {}) => {
  const sent: ViewMessage[] = [];
  const ports: UsagePorts = {
    post: (message) => void sent.push(message),
    scope: () => UsageScope.Own,
    costs: () => ({ opencode: { since: '2027-01-02', amounts: { USD: 1 }, days: {} } }),
    tokens: () => ({ claude: DAY, feega: DAY }),
    quotas: vi.fn(async () => ({ claude: { quota: { windows: [{ percent: 40 }] }, at: 1 } })),
    use: vi.fn(async (by: UseGroup) => ({ by, periods: [{ start: '2027-01-02', credits: 5 }] })),
    ...over
  };
  const report = () => Object.assign({}, ...sent.flatMap((m) => (m.kind === ToView.Usage ? [m.report] : [])));

  return { open: usageDesk(ports), ports, report };
};

describe('what the usage panel is told when it opens', () => {
  it('sends the cost on this computer, the limits of the agents and the credits used', async () => {
    const { open, report } = setup();

    await open(UseGroup.Week);

    expect(report()).toEqual({
      scope: UsageScope.Own,
      costs: { opencode: { since: '2027-01-02', amounts: { USD: 1 }, days: {} } },
      agents: { claude: { quota: { windows: [{ percent: 40 }] }, at: 1 } },
      tokens: { claude: DAY, feega: DAY },
      use: { by: UseGroup.Week, periods: [{ start: '2027-01-02', credits: 5 }] }
    });
  });

  it('says nothing of own agents where they do not run', async () => {
    const { open, ports, report } = setup({ scope: () => UsageScope.Credits });

    await open(UseGroup.Day);

    expect(ports.quotas).not.toHaveBeenCalled();
    expect(report()).toMatchObject({ scope: UsageScope.Credits, costs: {}, agents: {} });
    expect(report().tokens).toEqual({ feega: DAY });
  });

  it('has no history when the site cannot give it', async () => {
    const { open, report } = setup({ use: async () => Promise.reject(new Error('404')) });

    await open(UseGroup.Day);

    expect(report().use).toBeNull();
  });
});
