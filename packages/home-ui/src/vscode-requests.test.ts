import { describe, expect, it, vi } from 'vitest';
import { requester, type Receiver } from './vscode-requests';

const wire = () => {
  let listener: (event: { data: { id: number; result: unknown } }) => void = () => undefined;
  const receiver: Receiver = { addEventListener: (_, fn) => (listener = fn) };
  const poster = { postMessage: vi.fn() };

  return { receiver, poster, answer: (id: number, result: unknown) => listener({ data: { id, result } }) };
};

describe('the webview talks to VS Code by messages', () => {
  it('posts the route and body with an id and resolves with the reply of that id', async () => {
    const { receiver, poster, answer } = wire();
    const ask = requester(poster, receiver);

    const first = ask('open', { dir: '/a' });
    const second = ask('pick');
    answer(2, '/picked');
    answer(1, { ok: true });

    expect(poster.postMessage).toHaveBeenNthCalledWith(1, { id: 1, route: 'open', body: { dir: '/a' } });
    expect(poster.postMessage).toHaveBeenNthCalledWith(2, { id: 2, route: 'pick', body: null });
    expect(await first).toEqual({ ok: true });
    expect(await second).toBe('/picked');
  });
});
