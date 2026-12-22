import { describe, expect, it } from 'vitest';
import { ConnectionKind } from './connect';
import { pastedLink } from './pasted';

describe('pastedLink', () => {
  it('reads a pairing link', () => {
    expect(pastedLink(' feega://pair?host=10.0.0.2&port=4000&token=t&hk=k&hid=h ')).toMatchObject({ host: '10.0.0.2', port: 4000, hostId: 'h' });
  });

  it('reads the link a relay prints', () => {
    expect(pastedLink('https://abc.relay.dev/__feega/auth?token=x')).toEqual({ kind: ConnectionKind.Link, link: 'https://abc.relay.dev/__feega/auth?token=x', name: 'abc.relay.dev' });
  });

  it('refuses anything else', () => {
    expect(pastedLink('hello')).toBeNull();
    expect(pastedLink('https://example.com')).toBeNull();
  });
});
