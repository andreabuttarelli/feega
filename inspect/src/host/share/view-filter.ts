import type { VisitorInfo } from '../../../../packages/share-protocol/src/frame';
import { canEdit, isGuest } from '../../../../packages/share-protocol/src/visitor';
import { CLIENT_ROLE, viewAllowed } from '../content/content-role';
import { Audience } from '../data/data-model';
import { AccountState, HOST_WAIT_NOTICE, ToView, VisitorKind } from '../../messages';
import { ownerMayHear, Place, Standing, standingOf } from './standing';

type View = { kind?: string; [key: string]: unknown };

export type Filtered = { text: string | null; appUrl?: string };

const toVisitorApp = (message: View, origin: string, _visitor?: VisitorInfo): Filtered => ({ text: JSON.stringify({ ...message, url: `${origin}/` }), appUrl: String(message.url) });

const toVisitorServer = (message: View, origin: string, _visitor?: VisitorInfo): Filtered => {
  const info = message.info as Record<string, unknown> | undefined;
  const bare = info && { ...info, url: `${origin}/`, command: '', pid: null, port: 0, lastError: '' };
  return { text: JSON.stringify({ ...message, info: bare }) };
};

const toAuthor = (message: View, _origin: string, visitor: VisitorInfo, _webUrl: string, _host: string | undefined, standing: Standing): Filtered => {
  const by = message.by as { userId?: string } | undefined;
  if (by?.userId !== visitor.userId) {
    return hidden();
  }

  return { text: standing === Standing.Owner ? JSON.stringify(message) : JSON.stringify({ kind: ToView.Status, text: HOST_WAIT_NOTICE }) };
};

const toOthers = (message: View, _origin: string, visitor: VisitorInfo): Filtered => {
  const peers = (message.peers as { userId: string }[]).filter((peer) => peer.userId !== visitor.userId);
  return { text: JSON.stringify({ ...message, peers }) };
};

const PROFILE_PATH = '/app/settings/profile';

const sidOf = (origin: string) => new URL(origin).hostname.split('.')[0];

const forClient = (open: (message: View) => View | null): Filter => (message, _origin, visitor) => {
  if (visitor.role !== CLIENT_ROLE) {
    return hidden();
  }
  const shown = open(message);

  return shown ? { text: JSON.stringify(shown) } : hidden();
};

const isClientView = (view: unknown) => (view as { audience?: unknown }).audience === Audience.Client;

const toClientList = forClient((message) => ({ ...message, views: (message.views as unknown[]).filter(isClientView) }));
const toClientResult = forClient((message) => (isClientView(message.result) ? message : null));
const toEditorFlags: Filter = (message, _origin, visitor) => (canEdit(visitor.role) ? { text: JSON.stringify({ ...message, changes: [] }) } : hidden());

const toClientWritten = forClient((message) => (isClientView(message) ? message : null));

const MEMBER = (visitor: VisitorInfo, webUrl: string, host?: string) => ({ state: AccountState.SignedIn, email: visitor.name, visitor: { role: visitor.role, kind: VisitorKind.Member, url: `${webUrl}${PROFILE_PATH}`, host } });

const GUEST = (visitor: VisitorInfo, webUrl: string, origin: string, host?: string) => ({ state: AccountState.SignedOut, email: visitor.name, visitor: { role: visitor.role, kind: VisitorKind.Guest, url: `${webUrl}/s/${sidOf(origin)}`, host } });

const toSelf = (_message: View, origin: string, visitor: VisitorInfo, webUrl: string, host?: string): Filtered => ({
  text: JSON.stringify({ kind: ToView.Account, ...(isGuest(visitor.userId) ? GUEST(visitor, webUrl, origin, host) : MEMBER(visitor, webUrl, host)) })
});

const hidden = (): Filtered => ({ text: null });

const GUEST_COMMENT_FIELDS = ['id', 'parentId', 'authorName', 'body', 'createdAt', 'resolvedAt'];

const GUEST_ONLY_FIELDS = ['guest', 'rect'];

const NO_PLACE = { selector: '', sourceFile: '', sourceLine: 0, sourceCol: 0 };

const pickFields = (comment: Record<string, unknown>) => {
  const fields = comment.guest === true ? [...GUEST_COMMENT_FIELDS, ...GUEST_ONLY_FIELDS] : GUEST_COMMENT_FIELDS;

  return { ...Object.fromEntries(fields.filter((field) => field in comment).map((field) => [field, comment[field]])), ...NO_PLACE };
};

const toApprovalsFor: Filter = (message, _origin, visitor) => {
  if (!isGuest(visitor.userId)) {
    return { text: JSON.stringify(message) };
  }
  const pages = ((message.pages as Record<string, unknown>[] | undefined) ?? []).map((page) => ({ ...page, changed: [] }));

  return { text: JSON.stringify({ kind: ToView.PageApprovals, pages }) };
};

const toCommentsFor: Filter = (message, _origin, visitor) => {
  if (!isGuest(visitor.userId)) {
    return { text: JSON.stringify(message) };
  }
  const { enabled, guestsOn, refusal } = message as { enabled?: unknown; guestsOn?: unknown; refusal?: { to: string; text: string } };
  const error = refusal?.to === visitor.userId ? refusal.text : undefined;
  const comments = ((message.comments as Record<string, unknown>[] | undefined) ?? []).map(pickFields);

  return { text: JSON.stringify({ kind: ToView.Comments, enabled, comments, guestsOn, ...(error !== undefined && { error }) }) };
};

const toVisitorStop = (message: View): Filtered => {
  const stop = message.stop as Record<string, unknown> | null;
  return { text: JSON.stringify({ ...message, stop: stop && { ...stop, detail: '', output: '', action: null } }) };
};

type Filter = (message: View, origin: string, visitor: VisitorInfo, webUrl: string, host: string | undefined, standing: Standing) => Filtered;

enum Show {
  Everyone = 'everyone',
  Editors = 'editors',
  Nobody = 'nobody'
}

type Treatment = Show | Filter;

export const VIEW_RULES: Record<ToView, Treatment> = {
  [ToView.App]: toVisitorApp,
  [ToView.Apps]: Show.Nobody,
  [ToView.Workspace]: Show.Nobody,
  [ToView.Account]: toSelf,
  [ToView.Server]: toVisitorServer,
  [ToView.BrowserSignIn]: Show.Nobody,
  [ToView.Preview]: toAuthor,
  [ToView.PropsPreview]: toAuthor,
  [ToView.Peers]: toOthers,
  [ToView.DevStopped]: toVisitorStop,
  [ToView.Motion]: Show.Everyone,
  [ToView.Status]: Show.Everyone,
  [ToView.Edited]: Show.Everyone,
  [ToView.Patch]: Show.Everyone,
  [ToView.Design]: Show.Everyone,
  [ToView.Drift]: Show.Everyone,
  [ToView.Ignored]: Show.Everyone,
  [ToView.TextDrift]: Show.Everyone,
  [ToView.Buttons]: Show.Everyone,
  [ToView.Typography]: Show.Everyone,
  [ToView.Pick]: Show.Everyone,
  [ToView.Change]: Show.Everyone,
  [ToView.Phase]: Show.Everyone,
  [ToView.Presence]: Show.Everyone,
  [ToView.IconResults]: Show.Everyone,
  [ToView.IconPreview]: Show.Everyone,
  [ToView.Wiring]: Show.Everyone,
  [ToView.Classes]: Show.Everyone,
  [ToView.Comments]: toCommentsFor,
  [ToView.PageApprovals]: toApprovalsFor,
  [ToView.Flows]: Show.Editors,
  [ToView.FlowsCache]: Show.Editors,
  [ToView.BoardViews]: Show.Editors,
  [ToView.Externals]: Show.Editors,
  [ToView.ExternalOffers]: Show.Editors,
  [ToView.ExternalShot]: Show.Editors,
  [ToView.Routes]: Show.Everyone,
  [ToView.Components]: Show.Everyone,
  [ToView.ComponentExamples]: Show.Everyone,
  [ToView.ComponentPreviews]: Show.Everyone,
  [ToView.UsageProps]: Show.Everyone,
  [ToView.Variants]: Show.Everyone,
  [ToView.MotionProps]: Show.Everyone,
  [ToView.Reload]: Show.Everyone,
  [ToView.AgentPresence]: Show.Everyone,
  [ToView.AgentStep]: Show.Everyone,
  [ToView.AgentPause]: Show.Everyone,
  [ToView.AgentPoint]: Show.Everyone,
  [ToView.ContentState]: Show.Everyone,
  [ToView.ContentSaved]: Show.Everyone,
  [ToView.InvitePrepared]: Show.Nobody,
  [ToView.InviteAccountState]: Show.Nobody,
  [ToView.InviteStep]: Show.Nobody,
  [ToView.InviteDone]: Show.Nobody,
  [ToView.WorkSaved]: Show.Nobody,
  [ToView.Draft]: Show.Nobody,
  [ToView.HandoffFacts]: Show.Nobody,
  [ToView.Publish]: Show.Nobody,
  [ToView.FieldHolds]: Show.Everyone,
  [ToView.ContentProbed]: Show.Editors,
  [ToView.Locales]: Show.Editors,
  [ToView.Translations]: Show.Editors,
  [ToView.Seo]: Show.Editors,
  [ToView.SeoImage]: Show.Editors,
  [ToView.FormMessages]: Show.Editors,
  [ToView.AuditPaths]: Show.Editors,
  [ToView.DesignFindings]: Show.Editors,
  [ToView.Collections]: Show.Editors,
  [ToView.EntryReply]: Show.Editors,
  [ToView.BoardsReply]: Show.Editors,
  [ToView.BoardsChanged]: Show.Editors,
  [ToView.BoardOpen]: Show.Editors,
  [ToView.Library]: Show.Editors,
  [ToView.RevertNeeds]: Show.Editors,
  [ToView.ImageSaved]: Show.Editors,
  [ToView.ProjectImages]: Show.Editors,
  [ToView.PageCreated]: Show.Editors,
  [ToView.PageReady]: Show.Editors,
  [ToView.PageVariants]: Show.Editors,
  [ToView.Proposals]: Show.Editors,
  [ToView.ProposalPicture]: Show.Nobody,
  [ToView.Swipes]: Show.Nobody,
  [ToView.SwipesOutcome]: Show.Nobody,
  [ToView.SwipesChange]: Show.Nobody,
  [ToView.PhoneFileData]: Show.Nobody,
  [ToView.Routines]: Show.Nobody,
  [ToView.Impact]: Show.Editors,
  [ToView.FilesChanged]: Show.Editors,
  [ToView.Teams]: Show.Nobody,
  [ToView.Github]: Show.Nobody,
  [ToView.Carry]: Show.Nobody,
  [ToView.Figma]: Show.Nobody,
  [ToView.Penpot]: Show.Nobody,
  [ToView.ConnectedApps]: Show.Nobody,
  [ToView.Profile]: Show.Nobody,
  [ToView.TeamInvited]: Show.Nobody,
  [ToView.CloudState]: Show.Nobody,
  [ToView.Share]: Show.Nobody,
  [ToView.Pair]: Show.Nobody,
  [ToView.DataList]: toClientList,
  [ToView.DataResult]: toClientResult,
  [ToView.DashboardList]: Show.Nobody,
  [ToView.NavState]: Show.Nobody,
  [ToView.DashboardResult]: Show.Nobody,
  [ToView.ViewEdited]: Show.Nobody,
  [ToView.ViewVersionList]: Show.Nobody,
  [ToView.ViewGone]: Show.Nobody,
  [ToView.ActionPreview]: Show.Nobody,
  [ToView.ActionDone]: Show.Nobody,
  [ToView.DataWritten]: toClientWritten,
  [ToView.Settings]: Show.Nobody,
  [ToView.History]: toEditorFlags,
  [ToView.Designs]: Show.Editors,
  [ToView.Show]: Show.Editors,
  [ToView.FlowMap]: Show.Editors,
  [ToView.Checkpoints]: Show.Editors,
  [ToView.TitleUpdated]: Show.Editors,
  [ToView.CheckpointBack]: Show.Editors,
  [ToView.ChangeUndone]: Show.Editors,
  [ToView.Session]: Show.Nobody,
  [ToView.EditDestination]: Show.Nobody,
  [ToView.EditAsk]: Show.Nobody,
  [ToView.Logs]: Show.Editors,
  [ToView.Git]: Show.Nobody,
  [ToView.GitResult]: Show.Nobody,
  [ToView.GitBranches]: Show.Nobody,
  [ToView.GitBranchResult]: Show.Nobody,
  [ToView.Trees]: Show.Nobody,
  [ToView.TreeResult]: Show.Nobody,
  [ToView.TreeReview]: Show.Nobody,
  [ToView.TreePreview]: Show.Nobody,
  [ToView.TreePeeked]: Show.Nobody,
  [ToView.TreeScoped]: Show.Nobody,
  [ToView.TreeActivity]: Show.Nobody,
  [ToView.GitPr]: Show.Nobody,
  [ToView.Support]: Show.Nobody,
  [ToView.Agents]: Show.Nobody,
  [ToView.Adapters]: Show.Nobody,
  [ToView.Welcome]: Show.Nobody,
  [ToView.CloudWork]: Show.Nobody,
  [ToView.StillThere]: Show.Editors,
  [ToView.StarPrompt]: Show.Nobody,
  [ToView.SkillHint]: Show.Nobody,
  [ToView.TelemetryNotice]: Show.Nobody,
  [ToView.Notices]: Show.Nobody,
  [ToView.SettingsBackups]: Show.Nobody,
  [ToView.Plugin]: Show.Nobody,
  [ToView.Plugins]: Show.Nobody,
  [ToView.PluginDryRun]: Show.Nobody,
  [ToView.ClientPreview]: Show.Nobody,
  [ToView.AiAgents]: Show.Nobody,
  [ToView.AiCredits]: Show.Nobody,
  [ToView.AgentDefs]: Show.Nobody,
  [ToView.AgentsFound]: Show.Nobody,
  [ToView.AgentTools]: Show.Nobody,
  [ToView.Memory]: Show.Nobody,
  [ToView.Located]: Show.Nobody,
  [ToView.Undone]: Show.Nobody,
  [ToView.SkillProposals]: Show.Nobody,
  [ToView.AiState]: Show.Nobody,
  [ToView.Dictation]: Show.Nobody,
  [ToView.VoiceOffer]: Show.Nobody,
  [ToView.Talk]: Show.Nobody,
  [ToView.TalkDone]: Show.Nobody,
  [ToView.VoiceTalk]: Show.Nobody,
  [ToView.VoiceTurn]: Show.Nobody,
  [ToView.Partial]: Show.Nobody,
  [ToView.AiEvent]: Show.Nobody,
  [ToView.AiQueue]: Show.Nobody,
  [ToView.AiUpgrade]: Show.Nobody,
  [ToView.AiPolicy]: Show.Nobody,
  [ToView.FileRefs]: Show.Nobody,
  [ToView.GitRefs]: Show.Nobody,
  [ToView.GitRefCard]: Show.Nobody,
  [ToView.GitRefSee]: Show.Nobody,
  [ToView.FilesFound]: Show.Nobody,
  [ToView.MessageRefused]: Show.Nobody,
  [ToView.ArtifactData]: Show.Nobody,
  [ToView.PreviewFresh]: Show.Nobody,
  [ToView.AiChats]: Show.Nobody,
  [ToView.ImportSessions]: Show.Nobody,
  [ToView.ImportResult]: Show.Nobody,
  [ToView.Approvals]: Show.Nobody,
  [ToView.AiChat]: Show.Nobody,
  [ToView.AiImagePicked]: Show.Nobody,
  [ToView.AiImageData]: Show.Nobody,
  [ToView.AiImageMissing]: Show.Nobody,
  [ToView.FlowsCacheStale]: Show.Nobody,
  [ToView.Visual]: Show.Nobody,
  [ToView.AgentRuns]: Show.Nobody,
  [ToView.Subagents]: Show.Nobody,
  [ToView.Awake]: Show.Nobody,
  [ToView.AgentEntered]: Show.Nobody,
  [ToView.TreeSwitch]: Show.Nobody,
  [ToView.Alert]: Show.Nobody,
  [ToView.AlertClear]: Show.Nobody,
  [ToView.ShowChat]: Show.Nobody,
  [ToView.AgentAsk]: Show.Nobody,
  [ToView.AgentFile]: Show.Nobody,
  [ToView.SwarmAct]: Show.Nobody,
  [ToView.SwarmCmd]: Show.Nobody,
  [ToView.Personas]: Show.Nobody,
  [ToView.Reviews]: Show.Nobody,
  [ToView.RemoteWrite]: Show.Nobody
};

const treated = (treatment: Treatment, text: string, message: View, origin: string, visitor: VisitorInfo, webUrl: string, host: string | undefined, standing: Standing): Filtered => {
  if (typeof treatment === 'function') {
    return treatment(message, origin, visitor, webUrl, host, standing);
  }
  const visible = treatment === Show.Everyone || (treatment === Show.Editors && canEdit(visitor.role));
  return visible ? { text } : hidden();
};

const meantForOthers = (message: View, visitor: VisitorInfo): boolean => typeof message.for === 'string' && message.for !== visitor.userId;

export function viewForVisitor(text: string, origin: string, visitor: VisitorInfo, webUrl: string, host?: string, standing: Standing = standingOf(visitor, Place.Computer)): Filtered {
  try {
    const message = JSON.parse(text) as View;
    if (standing === Standing.Owner && ownerMayHear(message?.kind)) {
      return meantForOthers(message, visitor) ? hidden() : { text };
    }
    if (visitor.role === CLIENT_ROLE && !viewAllowed(message?.kind)) {
      return hidden();
    }
    const treatment = message?.kind !== undefined && Object.hasOwn(VIEW_RULES, message.kind) ? VIEW_RULES[message.kind as ToView] : Show.Nobody;
    return treated(treatment, text, message, origin, visitor, webUrl, host, standing);
  } catch {
    return hidden();
  }
}
