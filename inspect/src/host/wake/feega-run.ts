import type { Launch } from '../ai/agent-session';
import { creditsRelay, type GatewayAccess } from '../ai/credits-relay';
import { soldLaunch } from '../ai/sold-launch';

const NO_CREDITS = 'An automatic run needs Feega credits.';

export type FeegaRun = { runId: string; adapter: () => Promise<Launch>; gateway?: () => Promise<GatewayAccess | null>; send?: typeof fetch };

export async function openFeegaRun({ runId, adapter, gateway, send }: FeegaRun): Promise<{ launch: Launch; close: () => void }> {
  if (!gateway || !(await gateway())) {
    throw new Error(NO_CREDITS);
  }
  const launch = await adapter();
  const relay = creditsRelay({ gateway, send });

  relay.mark(runId, runId);

  return { launch: soldLaunch(launch, await relay.lease(runId)), close: relay.close };
}
