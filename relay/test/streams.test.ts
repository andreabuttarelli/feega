import { describe, expect, it } from 'vitest';
import { PAGE_LOADING } from '../../packages/share-protocol/src/loading';
import { Wanted, pendingResponse } from '../src/streams';

describe('a request the host does not answer in time', () => {
  it('answers a page with a loader that reloads itself, so a first compile never leaves "the host did not answer" on the canvas', async () => {
    const { response, pending } = pendingResponse(Wanted.Page);

    pending.timeout();
    const reply = await response;
    const body = await reply.text();

    expect(reply.status).toBe(504);
    expect(reply.headers.get('content-type')).toContain('text/html');
    expect(reply.headers.get('cache-control')).toBe('no-store');
    expect(body).toContain('Loading the page');
    expect(body).toContain(`postMessage('${PAGE_LOADING}'`);
    expect(body).toContain('location.reload');
    expect(body).not.toContain('did not answer');
  });

  it('backs off between reloads, up to a ceiling', async () => {
    const { response, pending } = pendingResponse(Wanted.Page);

    pending.timeout();
    const body = await (await response).text();

    expect(body).toContain('window.name');
    expect(body).toContain('Math.min');
  });

  it('keeps the plain failure for anything that is not a page', async () => {
    const { response, pending } = pendingResponse(Wanted.Other);

    pending.timeout();
    const reply = await response;

    expect(reply.status).toBe(504);
    expect(await reply.text()).toBe('the host did not answer');
  });
});
