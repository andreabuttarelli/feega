import { describe, expect, it, vi } from 'vitest';
import { LinksStatus, requestLinks } from './email-links';

describe('requestLinks', () => {
  it('posts the email and the updates choice to the web app', async () => {
    const fetcher = vi.fn(async () => new Response(null, { status: 204 }));

    const status = await requestLinks({ email: 'dev@example.com', updates: true }, fetcher);

    expect(status).toBe(LinksStatus.Sent);
    expect(fetcher).toHaveBeenCalledWith('https://oh.feega.app/api/v1/download/send-links', expect.objectContaining({ method: 'POST', body: JSON.stringify({ email: 'dev@example.com', updates: true }) }));
  });

  it('reports a refused email', async () => {
    const status = await requestLinks({ email: 'nope', updates: false }, async () => new Response(null, { status: 400 }));

    expect(status).toBe(LinksStatus.Failed);
  });

  it('reports a network failure', async () => {
    const status = await requestLinks({ email: 'dev@example.com', updates: false }, async () => {
      throw new Error('offline');
    });

    expect(status).toBe(LinksStatus.Failed);
  });
});
