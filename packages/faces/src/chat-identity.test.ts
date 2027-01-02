import { describe, expect, it } from 'vitest';
import { identitiesFor, identityOf, nameOf, stampIdentities, type NamedChat } from './chat-identity';
import { lookForChat } from './feego';

const look = { shape: 'circle', color: '#ff5100', face: 'wink' };

describe('the name and face a chat row carries', () => {
  it('reads them without recounting another set of chats', () => {
    const rows = [
      { id: 'a', title: 'Old', createdAt: 1, name: 'Beatrice', face: look },
      { id: 'b', title: 'Other', createdAt: 0, name: 'Carlo' }
    ];

    expect(nameOf(rows, 'a')).toBe('Beatrice');
    expect(identityOf(rows, 'a')).toEqual({ name: 'Beatrice', face: look });
  });

  it('keeps what a subagent row carries', () => {
    const row = { id: 's', parent: 'p', title: 'Helper', createdAt: 2, name: 'Giulia', face: look };

    expect(nameOf([row], 's')).toBe('Giulia');
    expect(identityOf([row], 's')).toEqual({ name: 'Giulia', face: look });
  });

  it('stamps every row once and keeps its face of its own id', () => {
    const rows: NamedChat[] = [
      { id: 'a', title: 'Old', createdAt: 1 },
      { id: 'b', title: 'Newer', createdAt: 2 }
    ];

    expect(stampIdentities(rows)).toBe(true);
    expect(rows.every((row) => row.name && row.face)).toBe(true);
    expect(stampIdentities(rows)).toBe(false);
    expect(identitiesFor(rows).get('a')!.face).toEqual(lookForChat('a'));
  });
});
