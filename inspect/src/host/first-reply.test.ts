import { createServer, type Server } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { firstReply } from './first-reply';

const servers: Server[] = [];

afterEach(() => servers.splice(0).forEach((server) => server.close()));

async function slowApp(delayMs: number) {
  const seen = { answered: false, cancelled: false };
  const server = createServer((request, response) => {
    request.on('close', () => (seen.cancelled ||= !response.writableEnded));
    setTimeout(() => ((seen.answered = true), response.end('ok')), delayMs);
  });
  servers.push(server);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));

  return { seen, url: `http://127.0.0.1:${(server.address() as { port: number }).port}/` };
}

describe('the first request to a starting app', () => {
  it('gives up waiting after the wait, but never cancels the request, so the app keeps compiling the page', async () => {
    const { seen, url } = await slowApp(300);

    expect(await firstReply(url, 50)).toBeNull();
    await new Promise((done) => setTimeout(done, 450));

    expect(seen).toEqual({ answered: true, cancelled: false });
  });

  it('returns the reply of an app that answers in time', async () => {
    const { url } = await slowApp(0);

    expect(await firstReply(url, 1000)).toMatchObject({ status: 200 });
  });
});
