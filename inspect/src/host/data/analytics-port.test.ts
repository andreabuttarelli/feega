import { describe, expect, it, vi } from 'vitest';
import { BlockSourceKind, Provider } from './dashboard-spec';
import { analyticsPort } from './analytics-port';

const source = (report: string) => ({ kind: BlockSourceKind.Analytics as const, provider: Provider.Posthog, report, params: { days: '7' } });

describe('analyticsPort', () => {
  it('reads a report named by a Composio tool slug through the team connection', async () => {
    const read = vi.fn(async () => [{ n: 1 }]);

    expect(await analyticsPort({ read })(source('POSTHOG_RUN_QUERY'))).toEqual([{ n: 1 }]);
    expect(read).toHaveBeenCalledWith({ kind: BlockSourceKind.Composio, tool: 'POSTHOG_RUN_QUERY', args: { days: '7' } });
  });

  it('points a report that is not a tool slug to a composio source', async () => {
    await expect(analyticsPort({ read: vi.fn() })(source('events'))).rejects.toThrow('PostHog reports are read with a composio source. Name the tool slug as the report, such as POSTHOG_RUN_QUERY');
  });
});
