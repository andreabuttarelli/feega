import { describe, expect, it } from 'vitest';
import { ToHost, ToView } from '../../messages';
import { EDIT_LOCK_MS, editGate } from './gate';
import type { VisitorInfo } from '../../../../packages/share-protocol/src/frame';
import { Standing } from './standing';
import { viewForVisitor } from './view-filter';

const viewer = { userId: 'v', name: 'Vera', role: 'viewer' as const };
const ada = { userId: 'a', name: 'Ada', role: 'editor' as const };
const bo = { userId: 'b', name: 'Bo', role: 'editor' as const };

const edit = (at: string) => ({ kind: ToHost.Edit, ask: { at, prop: 'color', value: 'red' } });

describe('editGate', () => {
  it('lets viewers read but never change anything', () => {
    const gate = editGate(() => 0);

    for (const message of [{ kind: ToHost.Ready }, { kind: ToHost.Picked, id: 1, pick: null }, { kind: ToHost.Selected, at: null }, { kind: ToHost.Cursor, at: null }, { kind: ToHost.View, at: { route: '/', kind: 'page' } }, { kind: ToHost.Wiring, at: 'a:1:1' }, { kind: ToHost.Comments }]) {
      expect(gate.check(viewer, message)).toEqual({ ok: true });
    }
    for (const message of [edit('a:1:1'), { kind: ToHost.Undo }, { kind: ToHost.Redo }, { kind: ToHost.Revert, id: 1 }, { kind: ToHost.AgentUndo, id: 'a1' }, { kind: ToHost.AgentPause, on: true }, { kind: ToHost.Move, from: 'a:1:1', to: 'a:2:1', place: 'before' }, { kind: ToHost.Structure, op: 'delete', at: 'a:1:1' }, { kind: ToHost.ImageUpload, name: 'x', data: '' }]) {
      expect(gate.check(viewer, message)).toEqual({ ok: false, reason: 'viewers cannot edit' });
    }
  });

  it('says why a viewer and an editor cannot run an agent on the host', () => {
    const gate = editGate();
    const run = { kind: ToHost.AiSend, text: 'go', context: null, images: [] };

    expect(gate.check(viewer, run)).toEqual({ ok: false, reason: 'viewers cannot run agents' });
    expect(gate.check(ada, run)).toEqual({ ok: false, reason: 'only the owner runs agents on this host' });
  });

  it('refuses every swipes decision from anyone but the host', () => {
    const gate = editGate();
    const client = { userId: 'c', name: 'Cleo', role: 'client' as const };
    const guest = { userId: 'guest:abc', name: 'Guest', role: 'editor' as const };
    const kinds = [ToHost.SwipesList, ToHost.SwipesRun, ToHost.SwipesRevert, ToHost.SwipesReply, ToHost.InboxMark, ToHost.SwipesChange, ToHost.SwipesHush];

    for (const kind of kinds) {
      [viewer, ada, guest, client].forEach((visitor) => expect(gate.check(visitor, { kind }).ok, `${kind} by ${visitor.role}`).toBe(false));
    }
  });

  it('lets a signed-in person tell the machine they are working or still there, and no guest', () => {
    const gate = editGate();
    const guest = { userId: 'guest:abc', name: 'Guest', role: 'editor' as const };

    for (const kind of [ToHost.Active, ToHost.Stay]) {
      [viewer, ada].forEach((visitor) => expect(gate.check(visitor, { kind }), `${kind} by ${visitor.role}`).toEqual({ ok: true }));
      expect(gate.check(guest, { kind }).ok).toBe(false);
    }
  });

  it('knows only the kinds it lists, never the names every object has', () => {
    const gate = editGate();

    for (const kind of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf']) {
      expect(gate.check(ada, { kind })).toEqual({ ok: false, reason: 'only the host can do that', quiet: true });
    }
  });

  it('lets viewers open pages, components, design and props panels', () => {
    const gate = editGate();
    const reads = [{ kind: ToHost.Routes }, { kind: ToHost.Components }, { kind: ToHost.DesignRead }, { kind: ToHost.Classes, at: 'a:1:1' }, { kind: ToHost.ReadProps, ask: {} }];

    for (const message of reads) {
      expect(gate.check(viewer, message)).toEqual({ ok: true });
    }
  });

  it('never lets a visitor drive the host machine', () => {
    const gate = editGate(() => 0);

    for (const kind of [ToHost.Open, ToHost.Restart, ToHost.External, ToHost.PenpotRead, ToHost.PenpotApply, ToHost.Prefs, ToHost.Setting, ToHost.Server, ToHost.Diff, ToHost.SourceControl, ToHost.AttachUrl, ToHost.AddPlugin, ToHost.SignIn, ToHost.SignOut, ToHost.Copy, ToHost.CommentResolve, ToHost.ImageChoose, ToHost.Data, ToHost.DataRun, ToHost.DataWrite, ToHost.Dashboards, ToHost.DashboardRun, ToHost.ActionPrepare, ToHost.ActionEnable, ToHost.ActionConfirm, ToHost.FnApprove, ToHost.SecretAllow, ToHost.TableEdit, ToHost.PageShare, ToHost.PageUnshare, ToHost.PageAuto, ToHost.ViewEdit, ToHost.ViewState, ToHost.ViewVersions, ToHost.ViewRevert, ToHost.ViewRemove, ToHost.Nav, ToHost.NavWrite]) {
      expect(gate.check(ada, { kind })).toEqual({ ok: false, reason: 'only the host can do that', quiet: true });
    }
  });

  it('keeps git, agent approvals and host confirmations with the host, even for editors', () => {
    const gate = editGate(() => 0);

    for (const kind of [ToHost.EditDestination, ToHost.EditEnd, ToHost.EditAnswer, ToHost.AgentRunApprove, ToHost.AgentRunReject, ToHost.AgentRunEnter, ToHost.AgentRunLeave]) {
      expect(gate.check(ada, { kind })).toEqual({ ok: false, reason: 'only the host can do that', quiet: true });
    }
  });

  it('lets signed-in viewers and editors add a comment', () => {
    const gate = editGate(() => 0);
    const add = { kind: ToHost.CommentAdd, draft: { body: 'Tighter' } };

    expect(gate.check(viewer, add)).toEqual({ ok: true });
    expect(gate.check(ada, add)).toEqual({ ok: true });
  });

  it('keeps guests read-only on comments', () => {
    const guest = { userId: 'guest:1', name: 'Guest', role: 'viewer' as const, guest: true as const };

    expect(editGate(() => 0).check(guest, { kind: ToHost.CommentAdd, draft: { body: 'x' } })).toEqual({ ok: false, reason: 'guests cannot comment' });
    expect(editGate(() => 0).check(guest, { kind: ToHost.Comments })).toEqual({ ok: true });
  });

  it('refuses a kind it does not know', () => {
    expect(editGate(() => 0).check(ada, { kind: 'rm-rf' })).toEqual({ ok: false, reason: 'only the host can do that', quiet: true });
    expect(editGate(() => 0).check(ada, {})).toEqual({ ok: false, reason: 'only the host can do that', quiet: true });
  });

  it('lets editors edit and read', () => {
    const gate = editGate(() => 0);

    expect(gate.check(ada, edit('a:1:1'))).toEqual({ ok: true });
    expect(gate.check(ada, { kind: ToHost.Undo })).toEqual({ ok: true });
    expect(gate.check(ada, { kind: ToHost.Ready })).toEqual({ ok: true });
  });

  it('locks an element to its editor for 60 seconds', () => {
    let now = 1000;
    const gate = editGate(() => now);

    expect(gate.check(ada, edit('a:1:1'))).toEqual({ ok: true });
    expect(gate.check(bo, edit('a:1:1'))).toEqual({ ok: false, reason: 'Ada is editing this element' });
    expect(gate.check(ada, edit('a:1:1'))).toEqual({ ok: true });
    expect(gate.check(bo, edit('a:9:9'))).toEqual({ ok: true });

    now += EDIT_LOCK_MS - 1;
    expect(gate.check(bo, edit('a:1:1'))).toMatchObject({ ok: false });
    now += 1;
    expect(gate.check(bo, edit('a:1:1'))).toEqual({ ok: true });
  });

  it('extends the lock on every edit by its holder', () => {
    let now = 0;
    const gate = editGate(() => now);
    gate.check(ada, edit('a:1:1'));
    now = EDIT_LOCK_MS - 1;
    gate.check(ada, edit('a:1:1'));
    now = EDIT_LOCK_MS * 1.5;

    expect(gate.check(bo, edit('a:1:1'))).toMatchObject({ ok: false });
  });

  it('locks by the element a move or structure change targets', () => {
    const gate = editGate(() => 0);
    gate.check(ada, { kind: ToHost.Structure, op: 'delete', at: 'a:1:1' });

    expect(gate.check(bo, edit('a:1:1'))).toMatchObject({ ok: false });
    expect(gate.check(bo, { kind: ToHost.Move, from: 'a:1:1', to: 'a:3:1', place: 'before' })).toMatchObject({ ok: false });
  });

  it('locks a file written whole to its editor, so two people never overwrite each other', () => {
    const gate = editGate(() => 0);
    const write = (path: string) => ({ kind: ToHost.Entry, id: 1, ask: { op: 'write', path, text: 'x' } });

    expect(gate.check(ada, write('content/a.md'))).toEqual({ ok: true });
    expect(gate.check(bo, write('content/a.md'))).toEqual({ ok: false, reason: 'Ada is editing this file' });
    expect(gate.check(bo, write('content/b.md'))).toEqual({ ok: true });
    expect(gate.check(bo, { kind: ToHost.Entry, id: 2, ask: { op: 'read', path: 'content/a.md' } })).toEqual({ ok: true });
  });

  it('locks the SEO of a route to the person writing it', () => {
    const gate = editGate(() => 0);
    const seo = (route: string) => ({ kind: ToHost.SeoWrite, route, changes: {}, locale: {} });

    expect(gate.check(ada, seo('/'))).toEqual({ ok: true });
    expect(gate.check(bo, seo('/'))).toEqual({ ok: false, reason: 'Ada is editing this file' });
    expect(gate.check(bo, seo('/about'))).toEqual({ ok: true });
  });

  it('keeps an element and a file apart, so editing a file never blocks one of its elements', () => {
    const gate = editGate(() => 0);

    gate.check(ada, { kind: ToHost.Entry, id: 1, ask: { op: 'write', path: 'a:1:1', text: 'x' } });

    expect(gate.check(bo, edit('a:1:1'))).toEqual({ ok: true });
  });

  it('releases a person locks when they leave', () => {
    const gate = editGate(() => 0);
    gate.check(ada, edit('a:1:1'));

    gate.release('a');

    expect(gate.check(bo, edit('a:1:1'))).toEqual({ ok: true });
  });

  it('confines a client to the content messages', () => {
    const gate = editGate(() => 0);
    const client = { userId: 'c', name: 'Cleo', role: 'client' as const };

    for (const message of [{ kind: ToHost.Ready }, { kind: ToHost.Content }, { kind: ToHost.ContentSet, id: 'hero.title', value: 'x' }, { kind: ToHost.ContentSubmit }]) {
      expect(gate.check(client, message)).toEqual({ ok: true });
    }
    for (const message of [edit('a:1:1'), { kind: ToHost.Routes }, { kind: ToHost.Components }, { kind: ToHost.Selected, at: null }, { kind: ToHost.Comments }, { kind: ToHost.CommentAdd, draft: { body: 'x' } }, { kind: ToHost.Undo }, { kind: ToHost.ContentMake, at: 'a:1:1' }, { kind: ToHost.ContentProbe, id: 1, at: 'a:1:1', instances: 1 }, { kind: ToHost.ContentInsert, at: 'a:1:1', block: 'text', placement: 'after' }, { kind: ToHost.ContentMedia, at: 'a:1:1', attribute: 'src', value: '/a.png' }]) {
      expect(gate.check(client, message).ok).toBe(false);
    }
  });

  it('lets an editor mark a field editable but not a viewer', () => {
    const gate = editGate(() => 0);
    const make = { kind: ToHost.ContentMake, at: 'a:1:1' };

    expect(gate.check(ada, make)).toEqual({ ok: true });
    expect(gate.check(viewer, make)).toEqual({ ok: false, reason: 'viewers cannot edit' });
  });

  it('lets an editor insert blocks and replace media but not a viewer', () => {
    const gate = editGate(() => 0);
    const insert = { kind: ToHost.ContentInsert, at: 'a:1:1', block: 'text', placement: 'after' };
    const media = { kind: ToHost.ContentMedia, at: 'a:2:1', attribute: 'src', value: '/a.png' };

    expect(gate.check(ada, insert)).toEqual({ ok: true });
    expect(gate.check(ada, media)).toEqual({ ok: true });
    expect(gate.check(viewer, insert)).toEqual({ ok: false, reason: 'viewers cannot edit' });
    expect(gate.check(viewer, media)).toEqual({ ok: false, reason: 'viewers cannot edit' });
    expect(gate.check(viewer, { kind: ToHost.ContentProbe, id: 1, at: 'a:1:1', instances: 1 })).toEqual({ ok: true });
  });

  it('refuses a guest and a viewer every checkpoint, undo-one, show and import message', () => {
    const gate = editGate(() => 0);
    const guest = { userId: 'guest:abc', name: 'Guest', role: 'editor' as const };
    const kinds = [ToHost.Checkpoints, ToHost.CheckpointNow, ToHost.CheckpointBack, ToHost.ChangeUndoOne, ToHost.ImportList, ToHost.ImportSession, ToHost.ImportText, 'show', 'show-result'];

    for (const kind of kinds) {
      for (const who of [guest, viewer]) {
        expect(gate.check(who, { kind }).ok, `${kind} for ${who.role}`).toBe(false);
      }
    }
  });

  it('keeps chat pictures to the owner: a guest or editor cannot ask for one', () => {
    const gate = editGate(() => 0);
    const ask = { kind: ToHost.PreviewRefresh, from: 'a', spec: { kind: 'board', target: 'b' } };

    expect(gate.check(ada, ask)).toMatchObject({ ok: false });
    expect(gate.check(viewer, ask)).toMatchObject({ ok: false });
    expect(gate.check({ userId: 'guest-1', name: 'G', role: 'viewer' as const }, ask)).toMatchObject({ ok: false });
  });

  it('refuses ai-adopt from anyone but the owner', () => {
    const gate = editGate();
    const guest = { userId: 'guest:abc', name: 'Guest', role: 'editor' as const };
    const client = { userId: 'c', name: 'Cleo', role: 'client' as const };
    const adopt = { kind: ToHost.AiAdopt, agent: 'opencode', request: 'phone-1', items: [] };

    for (const who of [viewer, ada, guest, client]) {
      expect(gate.check(who, adopt).ok, who.userId).toBe(false);
    }
    expect(gate.check(ada, adopt, Standing.Owner)).toEqual({ ok: true });
  });

  it('keeps connected apps to the owner: nobody in a shared session can list, connect or disconnect them', () => {
    const gate = editGate(() => 0);
    const guest = { userId: 'guest-1', name: 'G', role: 'viewer' as const };
    const asks = [{ kind: ToHost.AppsList, filter: { search: '', category: 'all' } }, { kind: ToHost.AppsConnect, toolkit: 'github' }, { kind: ToHost.AppsDisconnect, toolkit: 'github' }, { kind: ToHost.ConnectApp, toolkit: 'github' }];

    for (const ask of asks) {
      expect(gate.check(ada, ask)).toMatchObject({ ok: false });
      expect(gate.check(guest, ask)).toMatchObject({ ok: false });
    }
  });
});

describe('the routines panel of a Cloud project', () => {
  it.each([ToHost.RoutinesList, ToHost.RoutineEnable])('reaches the machine with %s', (kind) => {
    expect(editGate().check(ada, { kind }, Standing.Owner)).toEqual({ ok: true });
  });

  it('is answered', () => {
    const text = JSON.stringify({ kind: ToView.Routines, routines: [] });

    expect(viewForVisitor(text, 'https://oh.test', ada, 'https://oh.test', undefined, Standing.Owner)).toEqual({ text });
  });
});

describe('the usage of the person who shares', () => {
  const VISITORS: VisitorInfo[] = [viewer, ada, { userId: 'guest:abc', name: 'Guest', role: 'editor' as const }, { userId: 'c', name: 'Cleo', role: 'client' as const }];

  it.each(VISITORS)('is never asked for by a visitor ($role)', (visitor) => {
    expect(editGate(() => 0).check(visitor, { kind: ToHost.UsageOpen }, Standing.Owner).ok).toBe(false);
    expect(editGate(() => 0).check(visitor, { kind: ToHost.UsageOpen }).ok).toBe(false);
  });

  it.each(VISITORS)('is never sent to a visitor ($role)', (visitor) => {
    const message = JSON.stringify({ kind: ToView.Usage, report: { costs: {} } });

    expect(viewForVisitor(message, 'http://127.0.0.1:1', visitor, undefined as never).text).toBeNull();
  });
});
