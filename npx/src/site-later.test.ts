import { describe, expect, it, vi } from 'vitest';
import { ToHost, type HostMessage } from '../../inspect/src/messages';
import { pageAsked } from './site-later';

const wire = () => {
  let heard: (message: HostMessage) => void = () => undefined;

  return { transport: { send: async () => true, receive: (handle: (message: HostMessage) => void) => void (heard = handle) }, say: (kind: ToHost) => heard({ kind } as HostMessage) };
};

describe('a project opened only for its chats', () => {
  it('asks for its site when the page is first shown, and still hands every message on', async () => {
    const { transport, say } = wire();
    const asked = vi.fn();
    const handled: ToHost[] = [];
    const later = pageAsked(transport);
    later.transport.receive((message) => void handled.push(message.kind));
    void later.page.then(asked);

    say(ToHost.AiList);
    await Promise.resolve();
    expect(asked).not.toHaveBeenCalled();

    say(ToHost.Ready);
    await Promise.resolve();

    expect(asked).toHaveBeenCalledOnce();
    expect(handled).toEqual([ToHost.AiList, ToHost.Ready]);
  });
});
