import { describe, expect, it } from 'vitest';
import { decodeVisitor, encodeVisitor } from '../../../../packages/share-protocol/src/visitor';
import type { VisitorInfo } from '../../../../packages/share-protocol/src/frame';
import { Approver, ToHost, ToView } from '../../messages';
import { kindAllowed } from '../content/content-role';
import { editGate } from './gate';
import { chatLedger } from './chat-ledger';
import { approverOf, ownerMayHear, ownerMaySay, Place, Standing, standingOf } from './standing';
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

  it('sees Feego, the agents, the welcome and the app choices', () => {
    expect(heard(owner, Place.CloudMachine, welcome)).not.toBeNull();
    expect(heard(owner, Place.CloudMachine, agents)).not.toBeNull();
    expect(heard(owner, Place.CloudMachine, { kind: ToView.Apps, apps: [], current: null })).not.toBeNull();
  });

  it('may talk to Feego, answer the welcome, pick an app and retry the app', () => {
    for (const kind of [ToHost.AiSend, ToHost.AiStart, ToHost.WelcomeStart, ToHost.WelcomeLater, ToHost.WelcomeFinish, ToHost.WelcomeClose, ToHost.PickApp, ToHost.Server]) {
      expect(said(owner, Place.CloudMachine, { kind }), kind).toBe(true);
    }
  });

  it('is the same editor as before on a computer', () => {
    expect(heard(owner, Place.Computer, welcome)).toBeNull();
    expect(heard(owner, Place.Computer, agents)).toBeNull();
    expect(heard(owner, Place.Computer, { kind: ToView.Apps, apps: [], current: null })).toBeNull();
    expect(said(owner, Place.Computer, { kind: ToHost.AiSend })).toBe(false);
    expect(said(owner, Place.Computer, { kind: ToHost.PickApp })).toBe(false);
    expect(said(owner, Place.Computer, { kind: ToHost.Server })).toBe(false);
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
  const ledgerFor = (authors: Record<string, string>, fallbackOwner?: string) => chatLedger({ authorOf: (id) => authors[id], fallbackOwner });

  it('stay with the person who started them', () => {
    const ledger = ledgerFor({ c1: 'ada' });

    expect(ledger.hears('ada', chat('c1'))).not.toBeNull();
    expect(ledger.hears('bo', chat('c1'))).toBeNull();
  });

  it('leave out of the list of someone else the draft and active chat too', () => {
    const ledger = ledgerFor({ c1: 'ada', d1: 'ada' });
    const list = JSON.stringify({ kind: ToView.AiChats, chats: [{ id: 'c1' }, { id: 'shared' }], active: 'c1', draft: { id: 'd1' } });

    expect(JSON.parse(ledger.hears('bo', list)!)).toEqual({ kind: ToView.AiChats, chats: [{ id: 'shared' }], active: null });
    expect(JSON.parse(ledger.hears('ada', list)!)).toMatchObject({ chats: [{ id: 'c1' }, { id: 'shared' }], active: 'c1', draft: { id: 'd1' } });
  });

  it('never show a new chat to another owner when two start at the same moment', () => {
    const ledger = ledgerFor({ c1: 'ada', c2: 'bo' }, 'ada');
    const list = JSON.stringify({ kind: ToView.AiChats, chats: [{ id: 'c1', updatedAt: 1000 }, { id: 'c2', updatedAt: 1000 }, { id: 'old', updatedAt: 10 }], active: 'c2' });

    expect(JSON.parse(ledger.hears('ada', list)!)).toEqual({ kind: ToView.AiChats, chats: [{ id: 'c1', updatedAt: 1000 }, { id: 'old', updatedAt: 10 }], active: null });
    expect(JSON.parse(ledger.hears('bo', list)!)).toEqual({ kind: ToView.AiChats, chats: [{ id: 'c2', updatedAt: 1000 }], active: 'c2' });
  });

  it('reads the author again after a restart of the host', () => {
    const authors: Record<string, string> = { c1: 'ada' };
    expect(ledgerFor(authors).hears('bo', chat('c1'))).toBeNull();
    expect(ledgerFor(authors).hears('ada', chat('c1'))).not.toBeNull();
  });

  it('keeps the chat written by one seen after a handover from the phone', () => {
    const authors: Record<string, string> = { c1: 'bo' };
    const ledger = ledgerFor(authors);

    expect(ledger.hears('ada', chat('c1'))).toBeNull();
    expect(ledger.hears('bo', chat('c1'))).not.toBeNull();
  });

  it('gives a chat with no author to the person who opened the machine, or to every owner when nobody is known', () => {
    const opened = ledgerFor({}, 'ada');
    expect(opened.hears('ada', chat('old'))).not.toBeNull();
    expect(opened.hears('bo', chat('old'))).toBeNull();

    const unknown = ledgerFor({});
    expect(unknown.hears('ada', chat('old'))).not.toBeNull();
    expect(unknown.hears('bo', chat('old'))).not.toBeNull();
  });

  it('never shows a far chat with no known author to anyone', () => {
    const ledger = ledgerFor({}, 'ada');

    expect(ledger.hears('ada', chat('far:h1:c1'))).toBeNull();
    expect(ledger.hears('bo', chat('far:h1:c1'))).toBeNull();
  });

  it('shows proposals, their pictures and their parts to every owner, leaving chat words to the author', () => {
    const ledger = ledgerFor({ c1: 'ada' });
    const proposal = { id: 'p1', chat: 'c1', line: 'Changed hero', ask: 'make it pop', sees: 'The title fits.', brief: { asks: 'Keep?' } };
    const proposalMessage = { kind: ToView.Proposals, proposals: [proposal], overview: { decided: [{ ...proposal, state: 'accepted' }], shape: { p1: { routes: ['/'], files: 1 } } } };
    const heard = (userId: string) => JSON.parse(ledger.hears(userId, JSON.stringify(proposalMessage))!);
    const bo = heard('bo');
    const ada = heard('ada');

    expect(bo.proposals).toEqual([{ id: 'p1', chat: 'c1', line: 'Changed hero', brief: { asks: 'Keep?' } }]);
    expect(bo.overview).toEqual({ decided: [{ id: 'p1', chat: 'c1', line: 'Changed hero', brief: { asks: 'Keep?' }, state: 'accepted' }], shape: { p1: { routes: ['/'], files: 1 } } });
    expect(ada.proposals[0]).toMatchObject({ ask: 'make it pop', sees: 'The title fits.' });
    expect(ledger.hears('bo', JSON.stringify({ kind: ToView.ProposalPicture, id: 'p1', side: 'after', png: 'x' }))).not.toBeNull();
    expect(ledger.hears('bo', JSON.stringify({ kind: ToView.ProposalParts, id: 'p1', parts: { version: 'v', changes: [] } }))).not.toBeNull();
  });

  it('refuses writing another owner chat, and accepts one that names no chat', () => {
    const ledger = ledgerFor({ c1: 'ada' });

    for (const kind of [ToHost.AiSend, ToHost.AiOpen, ToHost.AiSwitch, ToHost.AiCancel, ToHost.AiRename, ToHost.AiDelete, ToHost.AiArchive, ToHost.AiWake, ToHost.AiAnswer]) {
      expect(ledger.mayWrite('bo', { kind, chat: 'c1' }), kind).toBe(false);
      expect(ledger.mayWrite('ada', { kind, chat: 'c1' }), kind).toBe(true);
    }
    expect(ledger.mayWrite('bo', { kind: ToHost.AiSend, chat: 'c2' })).toBe(true);
    expect(ledger.mayWrite('bo', { kind: ToHost.AiStart })).toBe(true);
  });

  it('filters every owner event that carries another chat', () => {
    const ledger = ledgerFor({ c1: 'ada', c2: 'bo' });
    const heard = (userId: string, message: object) => {
      const text = ledger.hears(userId, JSON.stringify(message));

      return text === null ? null : JSON.parse(text);
    };

    expect(heard('bo', { kind: ToView.AiState, chat: 'c1', state: 'ready' })).toBeNull();
    expect(heard('bo', { kind: ToView.AiEvent, chat: 'c1', event: { kind: 'text', text: 'secret' } })).toBeNull();
    expect(heard('bo', { kind: ToView.AiChange, chat: 'c1', epoch: 'e', change: {} })).toBeNull();
    expect(heard('bo', { kind: ToView.AiQueue, chat: 'c1', queue: [] })).toBeNull();
    expect(heard('bo', { kind: ToView.AiUpgrade, chat: 'c1', upgrade: {} })).toBeNull();
    expect(heard('bo', { kind: ToView.AiChats, chats: [{ id: 'c1' }], active: 'c1' })).toEqual({ kind: ToView.AiChats, chats: [], active: null });
    expect(heard('bo', { kind: ToView.AgentRuns, runs: [{ id: 'r1', chat: 'c1', prompt: 'secret' }, { id: 'r2', chat: 'c2', prompt: 'other' }] })).toEqual({ kind: ToView.AgentRuns, runs: [{ id: 'r2', chat: 'c2', prompt: 'other' }] });
    expect(heard('bo', { kind: ToView.Subagents, subagents: [{ id: 's1', chat: 'c1', name: 'helper' }] })).toEqual({ kind: ToView.Subagents, subagents: [] });
    expect(heard('bo', { kind: ToView.Alert, alert: { kind: 'finished', chat: 'c1', text: 'secret' } })).toBeNull();
    expect(heard('bo', { kind: ToView.Approvals, approvals: [{ id: 'a1', chat: 'c1', line: 'secret' }, { id: 'a2', chat: 'c2', line: 'mine' }] })).toEqual({ kind: ToView.Approvals, approvals: [{ id: 'a2', chat: 'c2', line: 'mine' }] });
    expect(heard('bo', { kind: ToView.Swipes, cards: [{ id: 'run:r1', chat: 'c1', title: 'secret' }, { id: 'run:r2', chat: 'c2', title: 'mine' }, { id: 'proposal:p1', title: 'shared' }] })).toEqual({ kind: ToView.Swipes, cards: [{ id: 'run:r2', chat: 'c2', title: 'mine' }, { id: 'proposal:p1', title: 'shared' }] });
    expect(heard('bo', { kind: ToView.SwipesChange, card: { id: 'run:r1', chat: 'c1' } })).toBeNull();
    expect(heard('bo', { kind: ToView.SwipesChange, card: { id: 'proposal:p1' } })).toEqual({ kind: ToView.SwipesChange, card: { id: 'proposal:p1' } });
    expect(heard('bo', { kind: ToView.AiImageData, hash: 'h', mimeType: 'image/png', chat: 'c1', data: 'x' })).toBeNull();
    expect(heard('bo', { kind: ToView.AiImageData, hash: 'h', mimeType: 'image/png', chat: 'c2', data: 'x' })).toMatchObject({ chat: 'c2' });
    expect(heard('bo', { kind: ToView.AiImageMissing, hash: 'h', for: 'ada' })).toBeNull();
    expect(heard('bo', { kind: ToView.AiImagePicked, name: 'a.png', data: 'x', for: 'bo' })).toMatchObject({ for: 'bo' });
    expect(heard('bo', { kind: ToView.CloudWork, for: 'ada', work: null })).toBeNull();
    expect(heard('bo', { kind: ToView.MessageRefused, of: 'ai-send', reason: 'refused' })).toEqual({ kind: ToView.MessageRefused, of: 'ai-send', reason: 'refused' });
  });

  it('remembers the author of a new chat from its first message', () => {
    const ledger = ledgerFor({}, 'ada');
    const first = JSON.stringify({ kind: ToView.AiChat, chat: 'new', author: 'bo', items: [] });

    expect(ledger.hears('bo', first)).not.toBeNull();
    expect(ledger.hears('ada', first)).toBeNull();
    expect(ledger.hears('ada', JSON.stringify({ kind: ToView.AiEvent, chat: 'new', event: { kind: 'text', text: 'secret' } }))).toBeNull();
  });
});

const EDIT_KINDS: string[] = [
  ToHost.SetMotion, ToHost.Edit, ToHost.Font, ToHost.SaveVariable, ToHost.Move, ToHost.Structure, ToHost.AddImage, ToHost.ImageReplace, ToHost.IconSwap, ToHost.IconMarkup, ToHost.IconGet,
  ToHost.Link, ToHost.Attribute, ToHost.Go, ToHost.Undo, ToHost.AgentUndo, ToHost.TurnUndo, ToHost.AgentPause, ToHost.Redo, ToHost.Revert, ToHost.ImageUpload, ToHost.ContentSet, ToHost.ContentSubmit,
  ToHost.ContentMake, ToHost.TranslationWrite, ToHost.SeoWrite, ToHost.SeoUpload, ToHost.FormMessageWrite, ToHost.Entry, ToHost.Boards, ToHost.ContentInsert, ToHost.ContentMedia, ToHost.ContentUpload, ToHost.FeegoFaceSet
];

const VIEWER: VisitorInfo = member('viewer');

const ASKS_FIRST = { [Standing.Owner]: Approver.Self, [Standing.Editor]: Approver.Host, [Standing.Guest]: Approver.Host, [Standing.Viewer]: Approver.Nobody, [Standing.Client]: Approver.Nobody };

const ROLE_PLACES: [string, VisitorInfo, Place, Standing][] = [
  ['an editor in a Cloud machine', member('editor'), Place.CloudMachine, Standing.Owner],
  ['an editor of a computer', member('editor'), Place.Computer, Standing.Editor],
  ['a guest of a computer', guest, Place.Computer, Standing.Guest],
  ['a guest of a Cloud machine', guest, Place.CloudMachine, Standing.Guest],
  ['a viewer of a computer', member('viewer'), Place.Computer, Standing.Viewer],
  ['a viewer in a Cloud machine', member('viewer'), Place.CloudMachine, Standing.Viewer],
  ['a client of a computer', member('client'), Place.Computer, Standing.Client]
];

describe('every edit of the editor, for every role in every place', () => {
  it('lists every message the gate treats as an edit, so a new kind has to be placed here', () => {
    const treatedAsEdit = Object.values(ToHost).filter((kind) => {
      const verdict = editGate().check(VIEWER, { kind }, Standing.Viewer);

      return !verdict.ok && verdict.reason === 'viewers cannot edit';
    });

    expect(treatedAsEdit.sort()).toEqual([...EDIT_KINDS].sort());
  });

  it.each(ROLE_PLACES)('%s: who may edit and who answers the question about a change', (_name, visitor, place, standing) => {
    expect(standingOf(visitor, place)).toBe(standing);
    expect(approverOf(standing)).toBe(ASKS_FIRST[standing]);
    for (const kind of EDIT_KINDS) {
      const allowed = standing === Standing.Client ? kindAllowed(kind) : standing === Standing.Owner || standing === Standing.Editor || standing === Standing.Guest;
      expect(said(visitor, place, { kind }), kind).toBe(allowed);
    }
  });
});

enum OwnerAccess {
  Private = 'private',
  Shared = 'shared'
}

const OWNER_HEARS_TABLE: Record<string, OwnerAccess> = {
  [ToView.CloudWork]: OwnerAccess.Private,
  [ToView.Welcome]: OwnerAccess.Private,
  [ToView.AiAgents]: OwnerAccess.Shared,
  [ToView.AgentDefs]: OwnerAccess.Shared,
  [ToView.AiChats]: OwnerAccess.Private,
  [ToView.AiChat]: OwnerAccess.Private,
  [ToView.AiState]: OwnerAccess.Private,
  [ToView.AiEvent]: OwnerAccess.Private,
  [ToView.AiChange]: OwnerAccess.Private,
  [ToView.AiQueue]: OwnerAccess.Private,
  [ToView.AiUpgrade]: OwnerAccess.Private,
  [ToView.AiPolicy]: OwnerAccess.Shared,
  [ToView.AgentRuns]: OwnerAccess.Private,
  [ToView.Subagents]: OwnerAccess.Private,
  [ToView.MessageRefused]: OwnerAccess.Shared,
  [ToView.Proposals]: OwnerAccess.Private,
  [ToView.Swipes]: OwnerAccess.Private,
  [ToView.SwipesOutcome]: OwnerAccess.Shared,
  [ToView.ProposalPicture]: OwnerAccess.Shared,
  [ToView.AiImageData]: OwnerAccess.Private,
  [ToView.Routines]: OwnerAccess.Shared,
  [ToView.Apps]: OwnerAccess.Shared,
  [ToView.KeysSaved]: OwnerAccess.Shared,
  [ToView.FilesFound]: OwnerAccess.Shared,
  [ToView.BoardsReply]: OwnerAccess.Shared,
  [ToView.ImportSessions]: OwnerAccess.Shared,
  [ToView.ImportResult]: OwnerAccess.Shared,
  [ToView.Checkpoints]: OwnerAccess.Shared,
  [ToView.CheckpointBack]: OwnerAccess.Shared,
  [ToView.Comments]: OwnerAccess.Shared,
  [ToView.PhoneFileData]: OwnerAccess.Shared,
  [ToView.Settings]: OwnerAccess.Shared
};

const OWNER_SAYS_TABLE: Record<string, OwnerAccess> = {
  [ToHost.PreviewRefresh]: OwnerAccess.Shared,
  [ToHost.CloudWork]: OwnerAccess.Shared,
  [ToHost.WelcomeStart]: OwnerAccess.Private,
  [ToHost.WelcomeLater]: OwnerAccess.Shared,
  [ToHost.WelcomeFinish]: OwnerAccess.Shared,
  [ToHost.WelcomeClose]: OwnerAccess.Shared,
  [ToHost.AiStart]: OwnerAccess.Private,
  [ToHost.AiAdopt]: OwnerAccess.Private,
  [ToHost.AiSend]: OwnerAccess.Private,
  [ToHost.AiOpen]: OwnerAccess.Private,
  [ToHost.AiSwitch]: OwnerAccess.Private,
  [ToHost.AiCancel]: OwnerAccess.Private,
  [ToHost.AiList]: OwnerAccess.Shared,
  [ToHost.AiWake]: OwnerAccess.Private,
  [ToHost.AiRename]: OwnerAccess.Private,
  [ToHost.AiDelete]: OwnerAccess.Private,
  [ToHost.AiArchive]: OwnerAccess.Private,
  [ToHost.AiQueueEdit]: OwnerAccess.Private,
  [ToHost.AiQueueRemove]: OwnerAccess.Private,
  [ToHost.AiAnswer]: OwnerAccess.Private,
  [ToHost.AiRetry]: OwnerAccess.Private,
  [ToHost.AiMode]: OwnerAccess.Private,
  [ToHost.AiConfig]: OwnerAccess.Private,
  [ToHost.AiUpgradeSwitch]: OwnerAccess.Private,
  [ToHost.AiImageGet]: OwnerAccess.Private,
  [ToHost.FeegoFaceSet]: OwnerAccess.Private,
  [ToHost.RoutinesList]: OwnerAccess.Shared,
  [ToHost.RoutineEnable]: OwnerAccess.Shared,
  [ToHost.PickApp]: OwnerAccess.Shared,
  [ToHost.Server]: OwnerAccess.Shared,
  [ToHost.SaveKeys]: OwnerAccess.Shared,
  [ToHost.ProposalsList]: OwnerAccess.Shared,
  [ToHost.ProposalAccept]: OwnerAccess.Shared,
  [ToHost.ProposalDiscard]: OwnerAccess.Shared,
  [ToHost.SwipesList]: OwnerAccess.Shared,
  [ToHost.SwipesRun]: OwnerAccess.Private,
  [ToHost.SwipesReply]: OwnerAccess.Private,
  [ToHost.InboxMark]: OwnerAccess.Shared,
  [ToHost.ProposalUndo]: OwnerAccess.Shared,
  [ToHost.ProposalPictures]: OwnerAccess.Shared,
  [ToHost.AgentRunApprove]: OwnerAccess.Private,
  [ToHost.AgentRunReject]: OwnerAccess.Private,
  [ToHost.FilesFind]: OwnerAccess.Shared,
  [ToHost.Boards]: OwnerAccess.Shared,
  [ToHost.ImportList]: OwnerAccess.Shared,
  [ToHost.ImportSession]: OwnerAccess.Private,
  [ToHost.NeverAgainAdd]: OwnerAccess.Shared,
  [ToHost.Checkpoints]: OwnerAccess.Shared,
  [ToHost.CheckpointBack]: OwnerAccess.Shared,
  [ToHost.Comments]: OwnerAccess.Shared,
  [ToHost.CommentAdd]: OwnerAccess.Shared,
  [ToHost.PhoneFile]: OwnerAccess.Private,
  [ToHost.PhoneShow]: OwnerAccess.Private,
  [ToHost.AiPolicy]: OwnerAccess.Shared,
  [ToHost.AgentDefsList]: OwnerAccess.Shared,
  [ToHost.AgentStateSet]: OwnerAccess.Shared,
  [ToHost.Setting]: OwnerAccess.Shared,
  [ToHost.SettingsAsk]: OwnerAccess.Shared
};

describe('every owner kind is marked private or shared', () => {
  it('lists every ToView kind an owner may hear, and nothing else', () => {
    const heardKinds = Object.values(ToView).filter(ownerMayHear).sort();

    expect(Object.keys(OWNER_HEARS_TABLE).sort()).toEqual(heardKinds);
    Object.values(OWNER_HEARS_TABLE).forEach((access) => expect(Object.values(OwnerAccess)).toContain(access));
  });

  it('lists every ToHost kind an owner may say, and nothing else', () => {
    const saidKinds = Object.values(ToHost).filter(ownerMaySay).sort();

    expect(Object.keys(OWNER_SAYS_TABLE).sort()).toEqual(saidKinds);
    Object.values(OWNER_SAYS_TABLE).forEach((access) => expect(Object.values(OwnerAccess)).toContain(access));
  });
});
