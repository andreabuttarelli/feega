import { loadSignals } from '../../../inspect/src/host/signals/signal-store';
import type { Tool } from './tools';

export function signalTools(root: string): Record<string, Tool> {
  return {
    feega_signals_pending: {
      description: 'Signals Feega noticed that no agent has picked up yet: a new commit, a route missing from Flows, an idle editing session, DESIGN.md older than the styles. Each has the agent whose role fits it, the page and a fingerprint. Offer the result of working on one with feega_proposal_create.',
      input: {},
      run: async () => ({ pending: (await loadSignals(root)).pending.map((p) => ({ agent: p.agent, kind: p.signal.kind, route: p.signal.route, fingerprint: p.signal.fingerprint })) })
    }
  };
}
