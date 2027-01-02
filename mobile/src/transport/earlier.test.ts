import { describe, expect, it } from 'vitest';
import { HostTransport, type HostLink } from './host';

const linked = () => {
  const sent: any[] = [];
  const handlers = new Set<(message: any) => void>();
  const link: HostLink = { send: (message) => void sent.push(message), listen: (handle) => (handlers.add(handle), () => void handlers.delete(handle)), closed: () => () => undefined };

  return { link, sent, hear: (message: any) => handlers.forEach((handle) => handle(message)) };
};

const said = (text: string) => ({ kind: 'agent', text });
const EARLIER = { kind: 'earlier' };

describe('a chat that comes in parts', () => {
  it('asks only for the part it does not have and keeps what it has', async () => {
    const { link, sent, hear } = linked();
    const transport = new HostTransport(link);
    const first = transport.history('c');
    expect(sent.at(-1).light).toBe(true);
    hear({ kind: 'ai-chat', chat: 'c', request: sent.at(-1).request, epoch: 'e', seq: 1, items: [EARLIER, EARLIER, said('three')] });

    expect((await first).map((item: any) => item.text)).toEqual(['three']);

    const shown: string[][] = [];
    transport.watch('c', (event: any) => event.items && shown.push(event.items.map((item: any) => item.text)));
    transport.older('c');

    expect(sent.at(-1)).toMatchObject({ kind: 'ai-open', chat: 'c', light: true, earlier: 2 });

    hear({ kind: 'ai-chat', chat: 'c', request: sent.at(-1).request, epoch: 'e', seq: 1, items: [said('one'), said('two'), EARLIER] });

    expect(shown.at(-1)).toEqual(['one', 'two', 'three']);
    const before = sent.length;
    transport.older('c');
    expect(sent).toHaveLength(before);
  });
});

describe('older messages asked while an answer streams', () => {
  const opened = async () => {
    const line = linked();
    const transport = new HostTransport(line.link);
    const shown: string[][] = [];
    const first = transport.history('c');
    line.hear({ kind: 'ai-chat', chat: 'c', request: line.sent.at(-1).request, epoch: 'e', seq: 1, items: [EARLIER, said('two')] });
    await first;
    transport.watch('c', (event: any) => event.items && shown.push(event.items.map((item: any) => item.text)));
    transport.older('c');

    return { ...line, shown, request: line.sent.at(-1).request as string };
  };
  const grown = { kind: 'ai-change', chat: 'c', epoch: 'e', change: { seq: 2, at: 2, remove: 0, add: [said('three')] } };

  it('keeps the new words when the older part left before them and arrives after', async () => {
    const { hear, shown, request } = await opened();

    hear(grown);
    hear({ kind: 'ai-chat', chat: 'c', request, epoch: 'e', seq: 1, items: [said('one'), EARLIER] });

    expect(shown.at(-1)).toEqual(['one', 'two', 'three']);
  });

  it('keeps them when the older part already counts them', async () => {
    const { hear, shown, request } = await opened();

    hear({ kind: 'ai-chat', chat: 'c', request, epoch: 'e', seq: 2, items: [said('one'), EARLIER, EARLIER] });
    hear(grown);

    expect(shown.at(-1)).toEqual(['one', 'two', 'three']);
  });
});
