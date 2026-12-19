import { afterEach, describe, expect, it, vi } from 'vitest';
import { useCoreSink, type CoreBody } from '$lib/server/core-usage';

const read = vi.hoisted(() => vi.fn());
vi.mock('$lib/server/stripe', () => ({ readStripeWebhook: read }));

const claimed = vi.hoisted(() => new Set<string>());
const effects = vi.hoisted(() => ({ link: vi.fn(), unlink: vi.fn(), syncSeats: vi.fn(), tellOwner: vi.fn() }));
vi.mock('$lib/server/subscription/webhook-effects', () => ({
  webhookDeps: () => ({
    store: {
      claim: async (id: string) => !claimed.has(id) && !!claimed.add(id),
      release: async (id: string) => void claimed.delete(id)
    },
    effects
  })
}));

const { POST } = await import('./+server');

const call = () =>
  POST({ url: new URL('http://x/api/webhooks/stripe'), request: new Request('http://x/api/webhooks/stripe', { method: 'POST', body: '{}', headers: { 'stripe-signature': 's' } }) } as never);

afterEach(() => {
  useCoreSink(null);
  claimed.clear();
  Object.values(effects).forEach((fn) => fn.mockReset());
});

describe('POST /api/webhooks/stripe', () => {
  it('una firma non valida è 400 e non manda niente', async () => {
    read.mockReturnValue(null);

    expect((await call()).status).toBe(400);
  });

  it('una sottoscrizione feega arriva a PostHog sul gruppo dell org, con il piano sul gruppo', async () => {
    const sent: Omit<CoreBody, 'api_key'>[] = [];
    useCoreSink((b) => void sent.push(b));
    read.mockReturnValue({ id: 'evt_1', type: 'customer.subscription.created', data: { object: { metadata: { app: 'feega', org_id: 'o1' }, items: { data: [{ quantity: 1, price: { unit_amount: 2000, currency: 'eur', lookup_key: 'pro' } }] } } } });

    expect((await call()).status).toBe(200);
    expect(sent.map((b) => b.event)).toEqual(['plan_upgraded', '$groupidentify']);
    expect(sent[0].properties).toMatchObject({ amount: 20, currency: 'eur', $groups: { organization: 'o1' } });
    expect(sent[1].properties).toMatchObject({ $group_set: { plan: 'pro' } });
  });

  const subscriptionEvent = (id: string, status = 'active') => ({
    id,
    type: 'customer.subscription.updated',
    data: { object: { id: 'sub_1', status, metadata: { app: 'feega', org_id: 'o1' }, items: { data: [{ quantity: 2, price: { unit_amount: 1500, currency: 'eur', lookup_key: 'pro' } }] } } }
  });

  it('un evento ripetuto da Stripe non rifa niente', async () => {
    read.mockReturnValue(subscriptionEvent('evt_dup'));

    await call();
    const again = await call();

    expect(await again.json()).toEqual({ ok: true, duplicate: true });
    expect(effects.link).toHaveBeenCalledTimes(1);
    expect(effects.syncSeats).toHaveBeenCalledTimes(1);
  });

  it('un errore negli effetti risponde 500 e libera l evento, cosi il retry di Stripe lo rifa', async () => {
    read.mockReturnValue(subscriptionEvent('evt_retry'));
    effects.link.mockRejectedValueOnce(new Error('db down'));

    expect((await call()).status).toBe(500);
    expect((await call()).status).toBe(200);
    expect(effects.link).toHaveBeenCalledTimes(2);
  });

  it('una sottoscrizione cancellata scollega l org senza sincronizzare i posti', async () => {
    read.mockReturnValue(subscriptionEvent('evt_end', 'canceled'));

    await call();

    expect(effects.unlink).toHaveBeenCalledWith('o1', 'sub_1');
    expect(effects.syncSeats).not.toHaveBeenCalled();
  });

  it('il pagamento fallito avvisa il proprietario solo al primo tentativo', async () => {
    const failed = (id: string, attempt: number) => ({ id, type: 'invoice.payment_failed', data: { object: { id: 'in_1', attempt_count: attempt, metadata: { app: 'feega', org_id: 'o1' } } } });

    read.mockReturnValue(failed('evt_f1', 1));
    await call();
    read.mockReturnValue(failed('evt_f2', 2));
    await call();

    expect(effects.tellOwner).toHaveBeenCalledTimes(1);
    expect(effects.tellOwner).toHaveBeenCalledWith('o1', 'payment_failed');
  });

  it('trial_will_end avvisa il proprietario', async () => {
    read.mockReturnValue({ id: 'evt_t', type: 'customer.subscription.trial_will_end', data: { object: { id: 'sub_1', metadata: { app: 'feega', org_id: 'o1' } } } });

    await call();

    expect(effects.tellOwner).toHaveBeenCalledWith('o1', 'trial_ending');
  });

  it('invoice.paid sincronizza i posti dell org', async () => {
    read.mockReturnValue({ id: 'evt_p', type: 'invoice.paid', data: { object: { id: 'in_2', amount_paid: 3000, currency: 'eur', parent: { subscription_details: { metadata: { app: 'feega', org_id: 'o1' } } } } } });

    await call();

    expect(effects.syncSeats).toHaveBeenCalledWith('o1');
  });

  it('un evento di un altro prodotto passa senza effetti', async () => {
    read.mockReturnValue({ id: 'evt_x', type: 'customer.subscription.updated', data: { object: { id: 'sub_9', status: 'active', metadata: {}, items: { data: [] } } } });

    expect((await call()).status).toBe(200);
    expect(effects.link).not.toHaveBeenCalled();
  });
});
