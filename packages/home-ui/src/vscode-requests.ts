type Reply = { id: number; result: unknown };

export type Poster = { postMessage: (message: unknown) => void };

export type Receiver = { addEventListener: (type: 'message', listener: (event: { data: Reply }) => void) => void };

export function requester(poster: Poster, receiver: Receiver) {
  const waiting = new Map<number, (result: unknown) => void>();
  let last = 0;

  receiver.addEventListener('message', ({ data }) => {
    waiting.get(data.id)?.(data.result);
    waiting.delete(data.id);
  });

  return (route: string, body: unknown = null) =>
    new Promise<unknown>((resolve) => {
      const id = ++last;
      waiting.set(id, resolve);
      poster.postMessage({ id, route, body });
    });
}
