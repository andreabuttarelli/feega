import { describe, expect, it } from 'vitest';
import { ServerState, ToHost, ToView } from '../../messages';
import { editGate } from './gate';
import { Standing } from './standing';
import { VIEW_RULES, viewForVisitor } from './view-filter';
import type { VisitorInfo } from '../../../../packages/share-protocol/src/frame';

const ORIGIN = 'https://abcdefghij.sessions.test';
const WEB = 'https://web.test';
const ADA = { userId: 'ada', name: 'Ada', role: 'editor' as const };
const asText = (value: unknown) => JSON.stringify(value);

describe('viewForVisitor', () => {
  it('points the app at the visitor origin and reports the real address', () => {
    const out = viewForVisitor(asText({ kind: ToView.App, url: 'http://127.0.0.1:5173/', route: '/a' }), ORIGIN, ADA, WEB);

    expect(JSON.parse(out.text!)).toEqual({ kind: ToView.App, url: `${ORIGIN}/`, route: '/a' });
    expect(out.appUrl).toBe('http://127.0.0.1:5173/');
  });

  it('tells a visitor who they are, never who the host is', () => {
    const out = viewForVisitor(asText({ kind: ToView.Account, state: 'signed-out', email: 'host@x.com' }), ORIGIN, ADA, WEB);

    expect(JSON.parse(out.text!)).toEqual({ kind: ToView.Account, state: 'signed-in', email: 'Ada', visitor: { role: 'editor', kind: 'member', url: `${WEB}/app/settings/profile` } });
    expect(out.text).not.toContain('host@x.com');
  });

  it('tells a visitor the name of the host, never the email', () => {
    const out = viewForVisitor(asText({ kind: ToView.Account, state: 'signed-in', email: 'host@x.com' }), ORIGIN, ADA, WEB, 'Grace');

    expect(JSON.parse(out.text!).visitor.host).toBe('Grace');
    expect(out.text).not.toContain('host@x.com');
  });

  it('shows a guest as signed out, with the way to sign in to the same session', () => {
    const guest = { userId: 'guest:abc', name: 'Guest', role: 'viewer' as const };
    const out = viewForVisitor(asText({ kind: ToView.Account, state: 'signed-in', email: 'host@x.com' }), ORIGIN, guest, WEB);

    expect(JSON.parse(out.text!)).toEqual({ kind: ToView.Account, state: 'signed-out', email: 'Guest', visitor: { role: 'viewer', kind: 'guest', url: `${WEB}/s/abcdefghij` } });
  });

  it('shows a viewer as a viewer', () => {
    const out = viewForVisitor(asText({ kind: ToView.Account, state: 'signed-in' }), ORIGIN, { ...ADA, role: 'viewer' }, WEB);

    expect(JSON.parse(out.text!).visitor.role).toBe('viewer');
  });

  it('never shows a visitor the GitHub link of the host', () => {
    expect(viewForVisitor(asText({ kind: ToView.Github, menu: { link: 'connected', login: 'host-login' } }), ORIGIN, ADA, WEB).text).toBeNull();
  });

  it('never shows a visitor the Cloud state of the host', () => {
    expect(viewForVisitor(asText({ kind: ToView.CloudState, state: { login: 'host-login', ready: true } }), ORIGIN, ADA, WEB).text).toBeNull();
  });

  it('never tells a visitor which teams the host belongs to', () => {
    expect(viewForVisitor(asText({ kind: ToView.Teams, teams: [{ id: 'o1', name: 'Acme' }] }), ORIGIN, ADA, WEB).text).toBeNull();
  });

  it('does not show a visitor the share controls', () => {
    expect(viewForVisitor(asText({ kind: ToView.Share, state: 'live', url: 'https://x' }), ORIGIN, ADA, WEB).text).toBeNull();
  });

  it('keeps the host machine out of the server status', () => {
    const info = { url: 'http://127.0.0.1:5173/', framework: 'svelte', command: 'npm run dev', pid: 42, port: 5173, attached: false, startedAt: 1, lastError: 'at /Users/me/x.ts', keptMinutes: 0 };

    const out = JSON.parse(viewForVisitor(asText({ kind: ToView.Server, state: ServerState.Running, info }), ORIGIN, ADA, WEB).text!);

    expect(out.state).toBe(ServerState.Running);
    expect(out.info).toEqual({ url: `${ORIGIN}/`, framework: 'svelte', command: '', pid: null, port: 0, attached: false, startedAt: 1, lastError: '', keptMinutes: 0 });
  });

  it('tells the guest whose edit waits that the host has to approve it, and nobody else', () => {
    const held = asText({ kind: ToView.Preview, ask: {}, reason: 'x', files: [{ path: 'src/a.css' }], by: { userId: 'ada', name: 'Ada' } });

    expect(JSON.parse(viewForVisitor(held, ORIGIN, ADA, WEB).text!)).toEqual({ kind: ToView.Status, text: 'Waiting for the host to approve this change' });
    expect(viewForVisitor(held, ORIGIN, { ...ADA, userId: 'bo' }, WEB).text).toBeNull();
  });

  it.each([ToView.Preview, ToView.PropsPreview])('shows a Cloud member the %s question about their own change, and nobody else', (kind) => {
    const held = asText({ kind, ask: {}, reason: 'x', files: [{ path: 'src/a.css' }], by: { userId: 'ada', name: 'Ada', approver: 'self' } });

    expect(JSON.parse(viewForVisitor(held, ORIGIN, ADA, WEB, undefined, Standing.Owner).text!)).toMatchObject({ kind, reason: 'x', files: [{ path: 'src/a.css' }] });
    expect(viewForVisitor(held, ORIGIN, { ...ADA, userId: 'bo' }, WEB, undefined, Standing.Owner).text).toBeNull();
  });

  it('keeps the visitor own pointer and selection out of the peers they see', () => {
    const peers = [{ ...ADA, cursor: { x: 1, y: 1 } }, { userId: 'bo', name: 'Bo', role: 'viewer', selection: 'a:1:1' }];

    const out = JSON.parse(viewForVisitor(asText({ kind: ToView.Peers, peers }), ORIGIN, ADA, WEB).text!);

    expect(out.peers).toEqual([peers[1]]);
  });

  it('passes a kind the visitor needs through untouched', () => {
    const text = asText({ kind: ToView.Status, text: 'hi' });

    expect(viewForVisitor(text, ORIGIN, ADA, WEB)).toEqual({ text });
  });

  it('hides what it cannot read and what it does not know', () => {
    expect(viewForVisitor('not json', ORIGIN, ADA, WEB).text).toBeNull();
    expect(viewForVisitor(asText({ kind: 'brand-new-kind' }), ORIGIN, ADA, WEB).text).toBeNull();
    expect(viewForVisitor(asText({ text: 'no kind' }), ORIGIN, ADA, WEB).text).toBeNull();
  });
});

describe('what a visitor may see, kind by kind', () => {
  const VIEWER = { ...ADA, userId: 'vera', role: 'viewer' as const };
  const PRIVATE_TO_HOST = [ToView.Draft, ToView.CloudWork, ToView.TreeActivity, ToView.Visual, ToView.AgentRuns, ToView.Subagents, ToView.Awake, ToView.AgentEntered, ToView.TreeSwitch, ToView.AiChat, ToView.AiImagePicked, ToView.AiImageData, ToView.AiImageMissing, ToView.FlowsCacheStale, ToView.AiChats, ToView.ImportSessions, ToView.ImportResult, ToView.Approvals, ToView.AiEvent, ToView.AiQueue, ToView.AiUpgrade, ToView.AiState, ToView.Dictation, ToView.VoiceOffer, ToView.AiPolicy, ToView.FileRefs, ToView.GitRefs, ToView.GitRefCard, ToView.GitRefSee, ToView.ArtifactData, ToView.PreviewFresh, ToView.AiAgents, ToView.AiCredits, ToView.AgentDefs, ToView.Alert, ToView.AlertClear, ToView.Apps, ToView.Workspace, ToView.ShowChat, ToView.AgentAsk, ToView.AgentFile, ToView.SwarmAct, ToView.SwarmCmd, ToView.Personas, ToView.Reviews, ToView.RemoteWrite, ToView.Adapters, ToView.Git, ToView.GitResult, ToView.GitBranches, ToView.GitBranchResult, ToView.Trees, ToView.TreeResult, ToView.TreeReview, ToView.TreePreview, ToView.TreePeeked, ToView.TreeScoped, ToView.GitPr, ToView.Session, ToView.EditDestination, ToView.EditAsk, ToView.Settings, ToView.Support, ToView.Agents, ToView.Plugin, ToView.Plugins, ToView.PluginDryRun, ToView.Notices, ToView.Welcome, ToView.StarPrompt, ToView.SkillHint, ToView.TelemetryNotice, ToView.ClientPreview, ToView.Teams, ToView.Github, ToView.Carry, ToView.Figma, ToView.Penpot, ToView.ConnectedApps, ToView.Profile, ToView.TeamInvited, ToView.CloudState, ToView.Share, ToView.Pair, ToView.DataList, ToView.DataResult, ToView.DashboardList, ToView.NavState, ToView.DashboardResult, ToView.ViewEdited, ToView.ViewVersionList, ToView.ViewGone, ToView.ActionPreview, ToView.ActionDone, ToView.DataWritten, ToView.InvitePrepared, ToView.InviteAccountState, ToView.InviteStep, ToView.InviteDone, ToView.HandoffFacts, ToView.WorkSaved, ToView.BrowserSignIn, ToView.Publish, ToView.AgentsFound, ToView.AgentTools, ToView.Memory, ToView.Located, ToView.Undone, ToView.SkillProposals, ToView.Talk, ToView.TalkDone, ToView.VoiceTalk, ToView.VoiceTurn, ToView.Partial, ToView.SettingsBackups, ToView.Routines, ToView.FilesFound, ToView.MessageRefused, ToView.ProposalPicture, ToView.PhoneFileData, ToView.Swipes, ToView.SwipesOutcome, ToView.SwipesChange];
  const EDITORS_ONLY = [ToView.Library, ToView.RevertNeeds, ToView.ImageSaved, ToView.ProjectImages, ToView.PageCreated, ToView.PageReady, ToView.PageVariants, ToView.Proposals, ToView.Impact, ToView.FilesChanged, ToView.Logs, ToView.ContentProbed, ToView.Locales, ToView.Translations, ToView.Seo, ToView.SeoImage, ToView.AuditPaths, ToView.DesignFindings, ToView.Collections, ToView.EntryReply, ToView.BoardsReply, ToView.BoardsChanged, ToView.BoardOpen, ToView.FormMessages, ToView.Flows, ToView.FlowsCache, ToView.BoardViews, ToView.Externals, ToView.ExternalOffers, ToView.ExternalShot, ToView.StillThere, ToView.Checkpoints, ToView.TitleUpdated, ToView.CheckpointBack, ToView.ChangeUndone, ToView.Designs, ToView.Show, ToView.FlowMap];
  const sample = (kind: string) => asText({ kind, peers: [], info: {}, url: 'http://127.0.0.1:1/', stop: { headline: 'h', detail: 'host-secret', output: 'host-secret', action: null } });
  const seenBy = (kind: string, visitor: VisitorInfo) => viewForVisitor(sample(kind), ORIGIN, visitor, WEB).text;

  it('shows every visitor which agents are connected', () => {
    const agents = [{ userId: 'u1', name: 'Claude' }];

    expect(JSON.parse(seenBy(ToView.AgentPresence, VIEWER)!)).toMatchObject({ kind: ToView.AgentPresence });
    expect(viewForVisitor(asText({ kind: ToView.AgentPresence, agents }), ORIGIN, VIEWER, WEB).text).toBe(asText({ kind: ToView.AgentPresence, agents }));
  });

  it('classifies every view kind in one table, and nothing else', () => {
    expect(Object.keys(VIEW_RULES).sort()).toEqual(Object.values(ToView).sort());
  });

  it.each(PRIVATE_TO_HOST)('never sends %s to a visitor, editor or viewer', (kind) => {
    expect(seenBy(kind, ADA)).toBeNull();
    expect(seenBy(kind, VIEWER)).toBeNull();
  });

  describe('the swipes deck stays with the owner', () => {
    const SWIPES = [ToView.Swipes, ToView.SwipesOutcome, ToView.SwipesChange];
    const CLIENT = { userId: 'cli', name: 'Client', role: 'client' as const };
    const GUEST = { userId: 'guest:abc', name: 'Guest', role: 'editor' as const };

    it.each(SWIPES)('never sends %s to an editor, guest, viewer or client', (kind) => {
      [ADA, GUEST, VIEWER, CLIENT].forEach((visitor) => expect(seenBy(kind, visitor), `${kind} to ${visitor.role}`).toBeNull());
    });
  });

  it('sends nothing for a kind without a rule', () => {
    expect(seenBy('kind-without-a-rule', VIEWER)).toBeNull();
  });

  it.each(EDITORS_ONLY)('sends %s to an editor and not to a viewer', (kind) => {
    expect(seenBy(kind, ADA)).not.toBeNull();
    expect(seenBy(kind, VIEWER)).toBeNull();
  });

  describe('what the phone asks for stays with the phone', () => {
    const GUEST = { userId: 'guest:abc', name: 'Guest', role: 'editor' as const };
    const CLIENT = { userId: 'cli', name: 'Client', role: 'client' as const };
    const ASKED: Record<string, object> = {
      [ToView.PhoneFileData]: { kind: ToView.PhoneFileData, rid: 'r1', ok: true, path: 'src/secret-plan.md', shape: 'note', mime: 'text/markdown', text: 'launch plan', line: 1 },
      [ToView.FilesFound]: { kind: ToView.FilesFound, request: 'r1', files: ['src/secret-plan.md'] },
      [ToView.MessageRefused]: { kind: ToView.MessageRefused, of: 'phone-file', reason: 'That file is private.' },
      [ToView.ProposalPicture]: { kind: ToView.ProposalPicture, id: 'p1', side: 'after', png: 'iVBORw0KGgo=' }
    };

    it.each(Object.keys(ASKED))('never reaches an editor, a viewer, a guest or a client with %s', (kind) => {
      for (const visitor of [ADA, VIEWER, GUEST, CLIENT]) {
        expect(viewForVisitor(asText(ASKED[kind]), ORIGIN, visitor, WEB).text, `${kind} to ${visitor.role}`).toBeNull();
      }
    });

    it.each([ToHost.PhoneFile, ToHost.PhoneShow, ToHost.FilesFind])('refuses %s from a visitor who is not the owner', (kind) => {
      for (const visitor of [ADA, VIEWER, GUEST]) {
        expect(editGate().check(visitor, { kind, chat: 'c1', path: 'src/secret-plan.md', rid: 'r1' }).ok, `${kind} from ${visitor.role}`).toBe(false);
      }
    });
  });

  describe('the undo and redo flags', () => {
    const history = asText({ kind: ToView.History, changes: [{ id: 1, summary: 'secret edit' }], canUndo: true, canRedo: false });

    it('reach an editor without the edits behind them', () => {
      const seen = JSON.parse(viewForVisitor(history, ORIGIN, ADA, WEB).text!);

      expect(seen).toEqual({ kind: ToView.History, changes: [], canUndo: true, canRedo: false });
    });

    it('never reach a viewer', () => {
      expect(viewForVisitor(history, ORIGIN, VIEWER, WEB).text).toBeNull();
    });
  });

  it('keeps the dev server output out of the stopped notice', () => {
    expect(seenBy(ToView.DevStopped, VIEWER)).not.toContain('host-secret');
  });

  it('sends everything classified as visible to everybody', () => {
    const listed = new Set<string>([...PRIVATE_TO_HOST, ...EDITORS_ONLY, ToView.History, ToView.Preview, ToView.PropsPreview]);
    const rest = Object.values(ToView).filter((kind) => !listed.has(kind));

    rest.forEach((kind) => expect(seenBy(kind, VIEWER), kind).not.toBeNull());
  });

  it('shows a client only the data views the agency opened to clients', () => {
    const client = { userId: 'c', name: 'Cleo', role: 'client' as const };
    const view = (id: string, audience: string) => ({ id, title: id, audience });
    const list = viewForVisitor(asText({ kind: ToView.DataList, views: [view('a', 'agency'), view('b', 'client')] }), ORIGIN, client, WEB).text;

    expect(JSON.parse(list!).views.map((v: { id: string }) => v.id)).toEqual(['b']);
    expect(viewForVisitor(asText({ kind: ToView.DataResult, result: view('a', 'agency') }), ORIGIN, client, WEB).text).toBeNull();
    expect(viewForVisitor(asText({ kind: ToView.DataResult, result: view('b', 'client') }), ORIGIN, client, WEB).text).not.toBeNull();
    expect(viewForVisitor(asText({ kind: ToView.DataWritten, id: 'a', audience: 'agency' }), ORIGIN, client, WEB).text).toBeNull();
    expect(viewForVisitor(asText({ kind: ToView.DataWritten, id: 'b', audience: 'client' }), ORIGIN, client, WEB).text).not.toBeNull();
  });

  it('keeps the data views from every other visitor', () => {
    const list = asText({ kind: ToView.DataList, views: [] });

    for (const role of ['viewer', 'editor'] as const) {
      expect(viewForVisitor(list, ORIGIN, { userId: 'x', name: 'X', role }, WEB).text, role).toBeNull();
    }
  });

  it('shows a client the page and their fields, nothing about the project', () => {
    const client = { userId: 'c', name: 'Cleo', role: 'client' as const };
    const shown = [ToView.App, ToView.Account, ToView.Server, ToView.Status, ToView.Reload, ToView.Phase, ToView.ContentState, ToView.ContentSaved];
    const sampled = [ToView.DataList, ToView.DataResult, ToView.DataWritten];
    const sample = (kind: ToView) => asText({ kind, url: 'http://127.0.0.1:5173/', state: 'signed-in', info: {} });

    for (const kind of Object.values(ToView)) {
      const seen = viewForVisitor(sample(kind), ORIGIN, client, WEB).text;

      expect(seen !== null || sampled.includes(kind), kind).toBe(shown.includes(kind) || sampled.includes(kind));
    }
  });

  it('sends a guest only the fields of a comment it needs, with no file, no selector and no review', () => {
    const guest: VisitorInfo = { userId: 'guest:1', name: 'Guest', role: 'viewer', guest: true };
    const team = { id: 't1', sessionId: 's', authorId: 'u1', authorName: 'Ada', body: 'Tighter', selector: '.hero h1', sourceFile: 'src/Hero.tsx', sourceLine: 3, sourceCol: 5, parentId: null, createdAt: '2026-12-28T10:00:00Z', resolvedAt: null, resolvedBy: 'u1' };
    const own = { ...team, id: 'g1', authorId: 'guest:1', authorName: 'Ana', guest: true, sourceFile: 'src/Own.tsx', rect: { x: 1, y: 2, width: 3, height: 4 } };
    const message = { kind: ToView.Comments, enabled: true, comments: [team, own], review: { status: 'open', revisions: [{ changes: [{ file: 'src/Hero.tsx', prop: 'color', value: 'red' }] }] }, guestsOn: true };
    const wire = viewForVisitor(asText(message), ORIGIN, guest, WEB).text!;
    const seen = JSON.parse(wire);

    expect(wire).not.toContain('src/Hero.tsx');
    expect(wire).not.toContain('"u1"');
    expect(seen.review).toBeUndefined();
    expect(wire).not.toContain('src/Own.tsx');
    expect(wire).not.toContain('.hero h1');
    expect(seen.comments[0]).toMatchObject({ selector: '', sourceFile: '' });
    expect(seen.comments[1]).toMatchObject({ id: 'g1', authorName: 'Ana', guest: true, rect: { x: 1, y: 2, width: 3, height: 4 } });
  });

  it('leaves a member comment list as it is', () => {
    const message = { kind: ToView.Comments, enabled: true, comments: [{ id: 't1', sourceFile: 'src/Hero.tsx' }], review: { status: 'open', revisions: [] } };

    expect(JSON.parse(viewForVisitor(asText(message), ORIGIN, ADA, WEB).text!)).toEqual(message);
  });

  it('hides the changed file names of an approval from a guest', () => {
    const guest: VisitorInfo = { userId: 'guest:1', name: 'Guest', role: 'viewer', guest: true };
    const message = { kind: ToView.PageApprovals, pages: [{ route: '/', state: 'review', by: 'Ana', at: 'x', changed: ['src/Hero.tsx'] }] };

    expect(viewForVisitor(asText(message), ORIGIN, guest, WEB).text).not.toContain('Hero');
    expect(viewForVisitor(asText(message), ORIGIN, ADA, WEB).text).toContain('Hero');
  });

  it('sends a comment refusal only to the guest it is for, and never the host side error', () => {
    const ana: VisitorInfo = { userId: 'guest:ana', name: 'Guest', role: 'viewer', guest: true };
    const bo: VisitorInfo = { userId: 'guest:bo', name: 'Guest', role: 'viewer', guest: true };
    const message = { kind: ToView.Comments, enabled: true, comments: [], error: 'Cloud is down', refusal: { to: 'guest:ana', text: 'Too fast' } };

    const forAna = viewForVisitor(asText(message), ORIGIN, ana, WEB).text ?? '';
    const forBo = viewForVisitor(asText(message), ORIGIN, bo, WEB).text ?? '';

    expect(forAna).toContain('Too fast');
    expect(forAna).not.toContain('Cloud is down');
    expect(forBo).not.toContain('Too fast');
    expect(forBo).not.toContain('Cloud is down');
  });
});
