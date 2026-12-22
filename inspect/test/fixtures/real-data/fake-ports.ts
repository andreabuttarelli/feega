import type { RemotePorts } from '../../../src/host/data/remote-ports';

const DAY = 86_400_000;
const WEEKS = 10;

type Charge = { id: string; customer: string; amount: number; created: string; status: string };

const NAMES = ['Northwind', 'Acme', 'Globex', 'Initech', 'Umbrella', 'Hooli', 'Stark', 'Wayne'];
const PLANS = ['Studio', 'Studio', 'Team', 'Team', 'Team', 'Agency'];
const PRICES: Record<string, number> = { Studio: 29, Team: 79, Agency: 249 };

export function fakeRemotePorts(now: number): RemotePorts & { calls: { tool: string; args: unknown }[] } {
  const charges: Charge[] = Array.from({ length: WEEKS * 3 }, (_, i) => ({
    id: `ch_${1000 + i}`,
    customer: NAMES[i % NAMES.length],
    amount: [29, 79, 249, 79, 29][i % 5] * (1 + (i % 4 === 0 ? 1 : 0)),
    created: new Date(now - (i * 2.3) * DAY).toISOString(),
    status: 'succeeded'
  }));
  const calls: { tool: string; args: unknown }[] = [];

  return {
    calls,
    http: async () => ({ status: 404, text: '' }),
    composio: async (tool, args) => {
      calls.push({ tool, args });
      if (tool === 'STRIPE_LIST_SUBSCRIPTIONS') {
        return { data: PLANS.map((plan, i) => ({ id: `sub_${i}`, plan, amount: PRICES[plan] })) };
      }
      if (tool === 'STRIPE_LIST_CHARGES') {
        return { data: charges.map((charge) => ({ ...charge })) };
      }
      if (tool === 'STRIPE_CREATE_REFUND') {
        const charge = charges.find((one) => one.id === args.charge);
        if (charge) {
          charge.status = 'refunded';
        }

        return { id: 're_1', charge: args.charge };
      }

      return { ok: true };
    }
  };
}
