import { describe, expect, it, vi } from 'vitest';
import { guardPages } from './page-guard';

const EDITOR = 'http://127.0.0.1:5000';
const PAGE = 'http://127.0.0.1:6000/download/thanks';

function fakeSession() {
  const handlers: Record<string, (...args: any[]) => void> = {};
  const session = {
    on: (name: string, handler: (...args: any[]) => void) => (handlers[name] = handler),
    setPermissionRequestHandler: (handler: (...args: any[]) => void) => (handlers.request = handler),
    setPermissionCheckHandler: (handler: (...args: any[]) => void) => (handlers.check = handler)
  };

  return { session, handlers };
}

const guardWith = (playing: boolean) => {
  const { session, handlers } = fakeSession();
  const guard = guardPages(session as never, { playing: () => playing, editors: () => [EDITOR] });

  return { handlers, guard };
};

describe('a download a page starts', () => {
  it('is cancelled on the canvas', () => {
    const { handlers } = guardWith(false);
    const event = { preventDefault: vi.fn() };

    handlers['will-download'](event, {}, {});

    expect(event.preventDefault).toHaveBeenCalled();
  });

  it('is left alone in Play', () => {
    const { handlers } = guardWith(true);
    const event = { preventDefault: vi.fn() };

    handlers['will-download'](event, {}, {});

    expect(event.preventDefault).not.toHaveBeenCalled();
  });
});

describe('a permission a page asks for', () => {
  it('is refused on the canvas', () => {
    const { handlers } = guardWith(false);
    const done = vi.fn();

    handlers.request({}, 'media', done, { requestingUrl: PAGE });

    expect(done).toHaveBeenCalledWith(false);
  });

  it('is granted to the editor', () => {
    const { handlers } = guardWith(false);
    const done = vi.fn();

    handlers.request({}, 'media', done, { requestingUrl: `${EDITOR}/` });

    expect(done).toHaveBeenCalledWith(true);
  });

  it('is granted in Play', () => {
    const { handlers } = guardWith(true);

    expect(handlers.check({}, 'geolocation', `${PAGE}`, {})).toBe(true);
  });

  it('is refused on the canvas when only checked', () => {
    const { handlers } = guardWith(false);

    expect(handlers.check({}, 'clipboard-sanitized-write', 'http://127.0.0.1:6000', { requestingUrl: PAGE })).toBe(false);
  });
});

describe('a window a page opens', () => {
  it('is denied on the canvas', () => {
    const { guard } = guardWith(false);

    expect(guard.windowOpen({ url: 'https://example.com', frameName: '', referrer: { url: PAGE } })).toEqual({ action: 'deny' });
  });

  it('is allowed in Play', () => {
    const { guard } = guardWith(true);

    expect(guard.windowOpen({ url: 'https://example.com', frameName: '', referrer: { url: PAGE } })).toEqual({ action: 'allow' });
  });
});
