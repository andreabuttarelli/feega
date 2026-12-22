import { describe, expect, it, vi } from 'vitest';
import { outboxRoutes } from './outbox-routes';

const body = { chat: 'c1', app: 'gmail', title: 'Answer Maya about teams', to: 'maya@northwind.studio', subject: 'Re', body: 'Hi' };

describe('the outbox route', () => {
  it('hands a complete message to the host', async () => {
    const prepare = vi.fn(async () => ({ outcome: 'prepared', note: 'Ready for you to approve.' }));

    const out = await outboxRoutes({ prepare } as never)['/outbox/prepare'](new URLSearchParams(), body);

    expect(prepare).toHaveBeenCalledWith(body);
    expect(out).toEqual({ outcome: 'prepared', note: 'Ready for you to approve.' });
  });

  it('refuses a call that is missing a part', async () => {
    const prepare = vi.fn();

    const out = (await outboxRoutes({ prepare } as never)['/outbox/prepare'](new URLSearchParams(), { ...body, to: undefined })) as { outcome: string };

    expect(out.outcome).toBe('refused');
    expect(prepare).not.toHaveBeenCalled();
  });

  it('has no route that sends', () => {
    expect(Object.keys(outboxRoutes({ prepare: vi.fn() } as never))).toEqual(['/outbox/prepare']);
  });
});
