import { describe, expect, it } from 'vitest';
import { decodeVisitor, encodeVisitor } from '../../../../packages/share-protocol/src/visitor';
import type { VisitorInfo } from '../../../../packages/share-protocol/src/frame';
import { ToHost, ToView } from '../../messages';
import { editGate } from './gate';
import { chatLedger } from './chat-ledger';
import { Place, Standing, standingOf } from './standing';
import { viewForVisitor } from './view-filter';

const ORIGIN = 'https://abcdefghij.sessions.test';
const WEB = 'https://web.test';

const member = (role: VisitorInfo['role']): VisitorInfo => ({ userId: 'ada', name: 'Ada', role });
const guest: VisitorInfo = { userId: 'guest:xyz', name: 'Guest', role: 'editor', guest: true };

const ROLES: [string, VisitorInfo][] = [
  ['an editor', member('editor')],
  ['a viewer', member('viewer')],
  ['a client', member('client')],
  ['a guest from a link', guest]
];

const welcome = { kind: ToView.Welcome, welcome: { phase: 'new' } };
const agents = { kind: ToView.AiAgents, agents: [] };
const heard = (visitor: VisitorInfo, place: Place, message: object) => viewForVisitor(JSON.stringify(message), ORIGIN, visitor, WEB, undefined, standingOf(visitor, place)).text;
const said = (visitor: VisitorInfo, place: Place, message: { kind?: string; [field: string]: unknown }) => editGate().check(visitor, message, standingOf(visitor, place)).ok;

describe('who is the owner of an editor', () => {
  it('is an editor of the team in a Cloud machine, where nobody is the host', () => {
    expect(standingOf(member('editor'), Place.CloudMachine)).toBe(Standing.Owner);
  });

  it('is nobody on a computer, where the person at the computer is the host', () => {
    expect(standingOf(member('editor'), Place.Computer)).toBe(Standing.Editor);
  });

  it.each(ROLES.slice(1))('never makes %s the owner of a Cloud machine', (_name, visitor) => {
    expect(standingOf(visitor, Place.CloudMachine)).not.toBe(Standing.Owner);
  });

  it('cannot be forged by what the page sends along with the visitor', () => {
    const forged = decodeVisitor(JSON.stringify({ userId: 'ada', name: 'Ada', role: 'viewer', owner: true, standing: 'owner', place: 'cloud-machine' }))!;

    expect(standingOf(forged, Place.CloudMachine)).toBe(Standing.Viewer);
    expect(encodeVisitor({ ...forged, ...{ owner: true } } as VisitorInfo)).not.toContain('owner');
  });

  it('cannot be reached by a guest who claims to be a member', () => {
    const claimed = decodeVisitor(JSON.stringify({ userId: 'guest:xyz', name: 'Ada', role: 'editor' }))!;

    expect(standingOf(claimed, Place.CloudMachine)).toBe(Standing.Guest);
  });
});

describe('what the owner of a Cloud machine sees and says', () => {
  const owner = member('editor');

  it('sees Feego, the agents and the welcome', () => {
    expect(heard(owner, Place.CloudMachine, welcome)).not.toBeNull();
    expect(heard(owner, Place.CloudMachine, agents)).not.toBeNull();
  });

  it('may talk to Feego and answer the welcome', () => {
    for (const kind of [ToHost.AiSend, ToHost.AiStart, ToHost.WelcomeStart, ToHost.WelcomeLater, ToHost.WelcomeFinish, ToHost.WelcomeClose]) {
      expect(said(owner, Place.CloudMachine, { kind }), kind).toBe(true);
    }
  });

  it('is the same editor as before on a computer', () => {
    expect(heard(owner, Place.Computer, welcome)).toBeNull();
    expect(heard(owner, Place.Computer, agents)).toBeNull();
    expect(said(owner, Place.Computer, { kind: ToHost.AiSend })).toBe(false);
  });
});

describe.each(ROLES.slice(1))('%s in a Cloud machine', (_name, visitor) => {
  it('sees no agent and no welcome', () => {
    expect(heard(visitor, Place.CloudMachine, welcome)).toBeNull();
    expect(heard(visitor, Place.CloudMachine, agents)).toBeNull();
  });

  it('may not run an agent or answer the welcome', () => {
    for (const kind of [ToHost.AiSend, ToHost.AiStart, ToHost.WelcomeStart, ToHost.WelcomeClose]) {
      expect(said(visitor, Place.CloudMachine, { kind }), kind).toBe(false);
    }
  });
});

describe('private chats of the owners of a Cloud machine', () => {
  const chat = (id: string) => JSON.stringify({ kind: ToView.AiChat, chat: id, items: [] });

  it('stay with the person who started them', () => {
    const ledger = chatLedger(() => 0);
    ledger.asked('ada', { kind: ToHost.AiSend });

    expect(ledger.hears('ada', chat('c1'))).not.toBeNull();
    expect(ledger.hears('bo', chat('c1'))).toBeNull();
  });

  it('are left out of the list of someone else', () => {
    const ledger = chatLedger(() => 0);
    ledger.asked('ada', { kind: ToHost.AiStart });
    ledger.hears('ada', chat('c1'));
    const list = JSON.stringify({ kind: ToView.AiChats, chats: [{ id: 'c1' }, { id: 'shared' }], active: 'c1' });

    expect(JSON.parse(ledger.hears('bo', list)!)).toEqual({ kind: ToView.AiChats, chats: [{ id: 'shared' }], active: null });
    expect(JSON.parse(ledger.hears('ada', list)!).chats).toHaveLength(2);
  });

  it('never show a new chat to another owner, not even in the list', () => {
    const ledger = chatLedger(() => 1000);
    ledger.asked('ada', { kind: ToHost.AiSend });
    const list = JSON.stringify({ kind: ToView.AiChats, chats: [{ id: 'new', updatedAt: 1000 }, { id: 'old', updatedAt: 10 }], active: 'new' });

    expect(JSON.parse(ledger.hears('bo', list)!)).toEqual({ kind: ToView.AiChats, chats: [{ id: 'old', updatedAt: 10 }], active: null });
    expect(JSON.parse(ledger.hears('ada', list)!).chats).toHaveLength(2);
  });

  it('leave a chat nobody started to every owner', () => {
    const ledger = chatLedger(() => 0);

    expect(ledger.hears('ada', chat('old'))).not.toBeNull();
    expect(ledger.hears('bo', chat('old'))).not.toBeNull();
  });
});
