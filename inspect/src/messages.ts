import type { Change, Have } from '../../packages/chat-mirror/src';
import type { UsageReport } from './host/usage/usage-desk';
import type { UseGroup } from './host/usage/credit-use';
import type { Panels } from './webview/chat-panels';
import type { FeegoLook } from '../../packages/faces/src';
import type { DiffView } from './host/ai/agent-session';
import type { AppPresence } from './app-presence';
import type { RefCard, RefFact, RefSee } from './git-ref';
import type { CloudAct, CloudWork } from './cloud-work';
import type { TalkEvent } from './talk/timeline';
import type { SessionRow } from './host/import-chat/list';
import type { Origin } from './host/import-chat/plan';
import type { StartProblem } from './host/start-problem';
import type { ImportSource } from './host/import-chat/sources';
import type { Finding } from './host/ask-first/starters';
import type { AgentDef } from './agents/agent-def';
import type { AgentState } from './agents/agent-state';
import type { FoundView } from './agents/agent-import/found';
import type { AgentPoint } from './agents/agent-point';
import type { Seeing, ShowRequest, StepResult } from './agents/show-steps';
import type { Welcome } from './welcome/welcome';
import type { SetupAsk } from './host/welcome-host';
import type { CanvasShotAsk } from './agents/canvas-shot';
import type { SessionView } from './host/git-session/view';
import type { EditConfirm, EditDestination, EditEnding, EditView } from './host/edit-destination/destination';
import type { Entered } from './host/agent-runs/entry';
import type { RunView } from './host/agent-runs/run-view';
import type { CommandView, SubagentView } from './host/ai/subagents';
import type { TreeSwitch } from './host/tree-switch';
import type { ProposedSkill } from './host/ai/skills/skill-proposals';
import type { AgentTools } from './host/ai/agent-tools-types';
import type { QueuedView } from './host/ai/message-queue';
import type { Upgrade } from './host/ai/model-upgrade';
import type { Scope as MemoryScope } from './memory/memory-log';
import type { MemoryView } from './memory/memory-view';
import type { Goal } from './goals/goals';
import type { NeverEntry, NeverWhere } from './never-again/never-again';
import type { BuyerPersona, UnreadablePersona } from './personas/persona';
import type { ReviewNote } from './personas/reviews';
import type { ReviewPatch } from './host/reviews-store';
import type { Cmd as SwarmCmd, CmdReply as SwarmCmdReply } from './swarm/command';
import type { Action as SwarmAction, LivePersona, Result as SwarmResult, Turn } from './swarm/types';
import type { Flow, FlowImage, LoadedFlow, PictureStore, Viewport } from './host/flow-record';
import type { FlowLayout } from './host/flow-layout-file';
import type { CachedSnap } from './host/flows-cache';
import type { ViewEntry } from './host/board-views-cache';
import type { FlowsViewState } from './webview/flows-view-state';
import type { FlowMapData } from './flow-map/types';
import type { ExternalOffer } from './host/external-offers';
import type { ExternalSync } from './host/external-pages';
import type { StartCause } from './host/start-cause';
import type { VariantsView } from './host/page-variants';
import type { Proposal as ProposalRecord } from './host/proposals/proposal';
import type { CardKind, DeckCard, Settled } from '../../packages/swipe-model/src';
import type { ProposalOverview } from './host/proposals/overview';
import type { PictureSide } from './host/proposals/pictures';
import type { PartChoice, ProposalParts } from './host/proposals/parts';
import type { RoutineRow } from './host/routines/rows';
import type { RoutineProblem } from './host/routines/store';
import type { DynamicChoice, SharedChoice } from './host/variant-choice';
import type { Account, ProblemView } from './host/invite/invite-problems';
import type { Prepared, StepReport } from './host/invite/invite-types';
import type { HandoffFacts } from './host/handoff-facts';
import type { AppOffer } from './host/app-offers';
import type { Layout, Project } from './host/workspace-model';
import type { Audience, Cell, DataResult, DataSummary } from './host/data/data-model';
import type { FnOp } from './host/data/fn-spec';
import type { DashboardResult } from './host/data/dashboard-run';
import type { DashboardRow, Version as ViewVersion } from './host/data/dashboard-store';
import type { ViewEdit } from './host/data/view-edit-types';
import type { ControlState } from './host/data/dashboard-controls';
import type { Ignored as NavIgnored, Nav } from './host/nav/nav-spec';
import type { ExternalShot } from './host/external-shot';
import type { MediaAttribute, Placement, Probe } from './host/content/agency-types';
import type { LocaleAsk, LocaleInfo } from './host/content/translations';
import type { Edit as TextEdit } from '@feega/site-text/apply';
import type { FormMessage } from '@feega/site-text/form-messages';
import type { FormatEdit } from '@feega/site-text/i18n-format';
import type { CellWrite, Table as TranslationTable } from '@feega/site-text/i18n-table';
import type { Changes as SeoChanges, Seo } from '@feega/site-text/seo/index';
import type { BlockKind } from './host/content/blocks';
import type { CollectionView, EntryAsk, EntryReply } from '../../packages/md-collections/src/types';
import type { Ask as BoardAsk, Reply as BoardReply } from '../../packages/boards/src/files';
import type { AuditScope, DesignAuditResult } from './host/design-audit/design-audit';
import type { ContentState } from './host/content/content-state';
import type { PublishPolicy } from './host/content/publish-policy';
import type { ShareVisibility } from './host/share-port';
import type { PhoneRow, PhoneState } from './host/phone-port';
import type { GithubMenu } from './host/github-account';
import type { CarryView } from './host/carry-session';
import type { CloudNewerView } from './host/cloud-newer';
import type { Consent } from '../../packages/carry-on/src/consent';
import type { Keep } from '../../packages/carry-on/src/bring-in';
import type { FigmaView, PickEdit } from './host/figma-view';
import type { EnvConsent, PenpotView } from './host/penpot/penpot-view';
import type { Replacement } from './host/design-data/apply';
import type { DesignHandoff, HandoffAsk } from './host/design-data/handoff';
import type { AppFilter, AppsView } from './host/apps-view';
import type { AnswerInput, InviteResult, ProfileView } from './host/onboarding-profile';
import type { Team } from './host/teams';
import type { Collection } from '../../packages/library/src/collections';
import type { SupportItem } from './support';
import type { Notices } from './host/whats-new';
import type { Snapshot as SettingsSnapshot } from './host/settings-safe/snapshot';
import type { PageRoute } from './host/page-route';
import type { ComponentRow } from './host/component-list';
import type { CachedPreview, PreviewVariant } from './host/component-previews';
import type { ComponentExample } from './host/component-examples';
import type { SavedComponents } from './webview/component-props';
import type { Saved as SavedChatWindows } from './webview/chat-windows';
import type { LastSession } from './webview/last-session';
import type { AcpAgent, AcpId } from './host/ai/acp-agents';
import type { CompactSetting, CompactSettings, CompactTarget } from './host/ai/auto-compact';
import type { AgentEvent, ChatUsage, ConfigView, ImageRef, ModeView, Picture } from './host/ai/agent-session';
import type { Attached } from './attachments';
import type { Alert } from './host/ai/agent-alert';
import type { ConnectAction, Item } from './host/ai/transcript';
import type { AgentEntry } from './agent-steps';
import type { ApprovalRow } from './host/governance/approvals';
import type { Policy } from './host/ai/permission-policy';
import type { LiveEditAsk } from '@feega/live-edit/live-ask';
import type { Place } from '@feega/live-edit/move-node';
import type { AddKind, AddPlace } from '@feega/live-edit/add-node';
import type { WrapTag } from '@feega/live-edit/wrap-node';
import type { LoopMove } from '@feega/live-edit/move-loop-item';
import type { Usage } from '@feega/live-edit/move-usage';
import type { Json } from '@feega/live-edit/prop-syntax';
import type { StructureOp } from '@feega/live-edit/structure';
import type { ClassEntry, UseSite } from '@feega/live-edit/class-index';
import type { ClassTarget } from '@feega/live-edit/class-rule';
import type { Scope } from '@feega/live-edit/scoped-rule';
import type { DesignEdit, Kind as DesignKind } from '@feega/live-edit/design-system';
import type { PageTarget } from '@feega/live-edit/page-rule';
import type { TypeRow } from '@feega/live-edit/type-styles';
import type { ButtonReport } from '@feega/live-edit/detached-buttons';
import type { Repeated } from '@feega/live-edit/unlinked-text';
import type { StyleLayer } from '@feega/live-edit/css-layers';
import type { TextVariants } from '@feega/live-edit/text-variant';
import type { ElementState } from '@feega/live-edit/element-state';
import type { EventHandler } from '@feega/live-edit/event-handlers';
import type { GoAsk } from '@feega/live-edit/go-action';
import type { LinkEdit, LinkRead } from '@feega/live-edit/link-edit';
import type { OffsetSide } from '@feega/live-edit/authored-offsets';
import type { Breakpoints } from '@feega/live-edit/breakpoints';
import type { Theme } from '@feega/live-edit/themes';
import type { Scales } from '@feega/live-edit/theme-scales';
import type { CloudComment, CloudRevisions, CommentDraft } from './host/cloud-api';
import type { DiffFile } from './host/diff-preview';
import type { ReportSummary } from './host/report-nudge';
import type { Catalog } from '@feega/plugin-api/external';
import type { Manifest } from '@feega/plugin-api/manifest';
import type { DryRunReport, NoticeLevel, PluginState, Proposal } from '@feega/plugin-api/protocol';
import type { AgentPresent, Point, Present, VisitorRole } from '../../packages/share-protocol/src/frame';
import type { ViewState } from '../../packages/share-protocol/src/view';
import { EDITOR_SOCKET_PATH } from '../../packages/share-protocol/src/visitor';
import type { MotionEdit } from '@feega/live-edit/motion-edit';
import type { FramerMotion, MotionField } from '@feega/live-edit/framer-motion';
import type { VariantAxis } from '@feega/live-edit/variant-axes';
import type { MotionModel } from '@feega/live-edit/motion-model';
import type { PhoneFileReply } from './host/phone/phone-file';
import type { AppShell } from './app-shell';
import type { ReportFacts, SettingKey, SettingValue, Settings } from './settings';
import type { AgentVersion } from './agent-version';

export type DesignsAnswer = { files?: { key: string; name: string; thumbnail: string | null; modified: string | null }[]; detail?: { key: string; name: string; version: string | null; pages: { id: string; name: string; frames: { id: string; name: string }[] }[]; components: { id: string; name: string }[] }; pictures?: Record<string, string | null>; file?: string; error?: string };

export enum IconSource {
  Library = 'library',
  IconMcp = 'iconmcp'
}

export type IconHit = { name: string; label?: string; source: IconSource; svg?: string };

export type Rect = { x: number; y: number; width: number; height: number };

export type Source = { file: string; line: number; col: number; endLine?: number };

export enum MessageOrigin {
  User = 'user',
  Feega = 'feega'
}

export type TaskRow = { label: string; where: string; at: Source | null };

export type TaskCard = { title: string; rows: TaskRow[]; queued: number };

export type Sender = { mids?: string[]; origin?: MessageOrigin; task?: TaskCard; connect?: ConnectAction[]; setup?: true };

export const HOST_WAIT_NOTICE = 'Waiting for the host to approve this change';
export const HOST_WAIT_GAVE_UP = 'The host has not answered. Nothing was saved.';
export const HOST_WAIT_MS = 5000;

export enum Approver {
  Self = 'self',
  Host = 'host',
  Nobody = 'nobody'
}

export type Author = { userId: string; name: string; role?: string; approver?: Approver };

export enum ImpactKind {
  Local = 'local',
  Component = 'component',
  Class = 'class',
  Token = 'token',
  Unknown = 'unknown'
}

export type UsageSite = { file: string; line: number };

export type ClassInfo = Omit<ClassEntry, 'uses'> & { uses: UseSite[]; elements: number; files: number };

export type ClassesView = { at: string; element: ClassInfo[]; inFile: ClassInfo[]; dynamic: boolean };

export type Impact = { kind: ImpactKind.Local } | { kind: ImpactKind.Component; name: string; files: UsageSite[] } | { kind: ImpactKind.Class; name: string; elements: number; files: UsageSite[] } | { kind: ImpactKind.Token; name: string; places: number; files: UsageSite[] } | { kind: ImpactKind.Unknown; reason: string };

export type ReadAsk = { component: string; usage: string; which?: { index: number; count: number } };

export type ApplyAsk = { component: string; usage: string; which?: { index: number; count: number }; set: Record<string, Json>; remove: string[] };

export type ImpactAsk = { at: string } & Partial<EditAsk>;

export enum Gate {
  Ask = 'ask',
  Apply = 'apply'
}

export type Pick = {
  source: Source;
  component: Source | null;
  tag: string;
  rect: Rect;
  styles: Record<string, string>;
  inherited?: Record<string, string>;
  classes: string;
  rem: number;
  viewport: number;
  ownText: boolean;
  inlineText: boolean;
  elements: number;
  name: string;
  parentWidth: number;
  instances: number;
  instanceIndex: number;
  usage: { index: number; count: number };
  classCount: number;
  ancestors: { source: Source; name: string }[];
  inner?: string;
  rendered?: string;
  page?: PageTarget;
  attributes?: { name: string; value: string }[];
  variables?: { name: string; value: string }[];
  markup?: string;
  states?: string[];
};

export enum Move {
  Parent = 'parent',
  Child = 'child',
  Next = 'next',
  Previous = 'previous'
}

export enum Styling {
  Tailwind = 'tailwind',
  Css = 'css'
}

export type EditAsk = LiveEditAsk & { locale?: LocaleAsk; format?: FormatEdit; css?: Record<string, string>; undoCss?: Record<string, string>; scope?: Scope; inner?: string; page?: PageTarget; state?: ElementState; breakpoint?: string; theme?: string; cls?: ClassTarget; selector?: string; route?: string };

export enum ServerState {
  Detecting = 'detecting',
  Installing = 'installing',
  Starting = 'starting',
  Running = 'running',
  Reloading = 'reloading',
  Restarting = 'restarting',
  Stopped = 'stopped'
}

export enum ServerReach {
  Any = 'any',
  LaunchOnly = 'launch-only'
}

export enum Browser {
  Chrome = 'chrome',
  Safari = 'safari',
  Firefox = 'firefox',
  Brave = 'brave',
  Edge = 'edge',
  Arc = 'arc',
  Opera = 'opera',
  Vivaldi = 'vivaldi',
  Chromium = 'chromium'
}

export enum Problem {
  NoCookies = 'no-cookies',
  KeychainRefused = 'keychain-refused',
  NoneForApp = 'none-for-app',
  FullDiskAccess = 'full-disk-access',
  NoApp = 'no-app',
  Failed = 'failed',
  KeychainSlow = 'keychain-slow'
}

export type SignInView = { installed: Browser[]; defaultBrowser: Browser | null; synced: Browser | null; chosen: Browser | null; asked: boolean; problem: Problem | null; tried: { browser: Browser; origin: string } | null; login: boolean; revision: number; busy: Browser | null; bounced: string[]; icons: Partial<Record<Browser, string>> };

export enum ServerAction {
  Start = 'start',
  Restart = 'restart',
  Stop = 'stop',
  ReloadPage = 'reload-page',
  ClearCache = 'clear-cache',
  ReinstallDeps = 'reinstall-deps',
  ShowLogs = 'show-logs',
  ChangeCommand = 'change-command',
  RestartUnderFeega = 'restart-under-feega',
  Cancel = 'cancel',
  ChooseApp = 'choose-app',
  LookAgain = 'look-again'
}

export type ServerInfo ={ url: string; framework: string; command: string; pid: number | null; port: number; attached: boolean; startedAt: number; lastError: string; keptMinutes: number };

export type Wiring = { link: LinkRead | null; events: EventHandler[]; routes: string[]; offsets: OffsetSide[]; layers: StyleLayer[]; variants: TextVariants | null };

export type ColourPick = { css: string; token?: string };

export type FontChoice = { family: string; google: boolean };

export type MissingFont = { family: string; fallback: string; declared: boolean };

export type DesignUse = { file: string; line: number; col: number; text: string; part: string };

export type DesignItem = { id: string; kind: DesignKind; value: string; parts?: Record<string, string>; token?: string; modes?: Record<string, string>; count: number; uses: DesignUse[] };

export type FontFaceInfo = { family: string; weight: string; style: string };

export type Palette = { document: string[]; tokens: { name: string; value: string }[]; fonts: string[]; missing: MissingFont[]; faces?: FontFaceInfo[] };

export type DriftPlace = { file: string; line: number; col: number };

export type DriftOccurrence = DriftPlace & { literal: string; replacement: string; selector?: string };

export type DriftStyle = { token: string; value: string; occurrences: DriftOccurrence[]; excepted: DriftOccurrence[] };

export type DriftView = { styles: DriftStyle[]; excepted: number };

export type TextDriftView = DriftView & { repeated: Repeated[] };

export enum IgnoreOp {
  Add = 'add',
  Restore = 'restore'
}

export type Ignored = { id: string; text: string };

export enum DriftScope {
  Colour = 'colour',
  Text = 'text',
  Scale = 'scale'
}

export enum PluginCall {
  Project = 'project',
  Source = 'source',
  Propose = 'propose',
  Fetch = 'fetch'
}

export type PluginAsk = { call: PluginCall.Project } | { call: PluginCall.Source; at: string } | { call: PluginCall.Propose; proposal: Proposal } | { call: PluginCall.Fetch; url: string };

export type PluginResult = { ok: true; value: unknown } | { ok: false; reason: string };

export type LibraryEntry = { id: string; name: string; description: string; category: string; tags: string[]; tier: string; collection: Collection; page: string; parts: string[] };

export enum Mode {
  Design = 'design',
  Navigate = 'navigate',
  Interact = 'interact'
}

export enum ResolveAs {
  Plain = 'plain',
  DesignRule = 'design-rule'
}

export enum LinkMode {
  Branch = 'branch',
  Live = 'live'
}

export type ReviewLink = { url: string; mode: LinkMode; warning?: string; push?: string };

export type ClientPreview = { id: string; url: string; expiresAt: number };

export enum CloudAction {
  LocalAgent = 'local-agent',
  DownloadPatch = 'download-patch',
  OpenPullRequest = 'open-pull-request',
  SaveToGithub = 'save-to-github',
  ConnectGithub = 'connect-github',
  DisconnectGithub = 'disconnect-github',
  ViewPullRequest = 'view-pull-request',
  RebootVm = 'reboot-vm',
  EnvVars = 'env-vars',
  Projects = 'projects'
}

export enum CloudSignIn {
  SignedIn = 'signed-in',
  SignedOut = 'signed-out',
  Unavailable = 'unavailable'
}

export type CloudState = { signIn: CloudSignIn; login?: string; ready: boolean; refused?: string; pullRequest?: string; draft?: boolean; clientPreview?: boolean; envProject?: string; standalone?: boolean };

export enum OpensIn {
  Host = 'host',
  Webview = 'webview'
}

export type ViewContext = Record<string, string>;

export enum Hold {
  Open = 'open',
  Held = 'held'
}

export enum DeployTarget {
  Staging = 'staging',
  Production = 'production'
}

export type TargetFacts = { target: DeployTarget; ready: boolean; prompt: string; url: string | null; at: number | null; by: string | null; changes: number | null };

export type DeployFailure = { target: DeployTarget; log: string[] };

export enum FileShow {
  Reveal = 'reveal',
  Open = 'open'
}

export enum AiListReason {
  Background = 'background',
  Focus = 'focus',
  Again = 'again'
}

export enum InboxMark {
  Seen = 'seen',
  Later = 'later',
  Now = 'now'
}

export type InboxMarks = { seen: string[]; later: string[] };

export enum ToHost {
  Active = 'active',
  Stay = 'stay',
  CloudWork = 'cloud-work',
  Publish = 'publish',
  PublishInfo = 'publish-info',
  FieldHold = 'field-hold',
  FreePages = 'free-pages',
  AgentPause = 'agent-pause',
  AgentUndo = 'agent-undo',
  AgentRunApprove = 'agent-run-approve',
  AgentRunReject = 'agent-run-reject',
  AgentRunEnter = 'agent-run-enter',
  AgentRunLeave = 'agent-run-leave',
  LogsClear = 'logs-clear',
  MotionScan = 'motion-scan',
  MotionEdit = 'motion-edit',
  MotionAdd = 'motion-add',
  ShareShow = 'share-show',
  PairShow = 'pair-show',
  PairRemove = 'pair-remove',
  PairBrowsersOff = 'pair-browsers-off',
  ClientPreview = 'client-preview',
  ClientPreviewRevoke = 'client-preview-revoke',
  CloudAction = 'cloud-action',
  Ready = 'ready',
  ChatReady = 'chat-ready',
  Edit = 'edit',
  EditMany = 'edit-many',
  DesignRead = 'design-read',
  DesignApply = 'design-apply',
  DriftLink = 'drift-link',
  DriftExcept = 'drift-except',
  DriftRestore = 'drift-restore',
  IgnoreProblems = 'ignore-problems',
  ReportSummary = 'report-summary',
  ButtonExcept = 'button-except',
  FigmaStatus = 'figma-status',
  DesignsFiles = 'designs-files',
  DesignsFile = 'designs-file',
  DesignsPictures = 'designs-pictures',
  FigmaConnect = 'figma-connect',
  FigmaDiff = 'figma-diff',
  FigmaImportPaste = 'figma-import-paste',
  FigmaImportFile = 'figma-import-file',
  FigmaImportPictures = 'figma-import-pictures',
  FigmaApply = 'figma-apply',
  FigmaPick = 'figma-pick',
  PenpotOpen = 'penpot-open',
  PenpotKey = 'penpot-key',
  PenpotRead = 'penpot-read',
  PenpotTokens = 'penpot-tokens',
  PenpotBoard = 'penpot-board',
  DesignHandoff = 'design-handoff',
  DesignFiles = 'design-files',
  DesignAnswer = 'design-answer',
  PenpotApply = 'penpot-apply',
  AppsList = 'apps-list',
  AppsConnect = 'apps-connect',
  AppsDisconnect = 'apps-disconnect',
  Impact = 'impact',
  Undo = 'undo',
  TurnUndo = 'turnUndo',
  ChangeSpot = 'changeSpot',
  Open = 'open',
  Picked = 'picked',
  Restart = 'restart',
  External = 'external',
  Prefs = 'prefs',
  WorkSave = 'work-save',
  DraftSave = 'draft-save',
  Setting = 'setting',
  Move = 'move',
  Structure = 'structure',
  StructureMany = 'structure-many',
  Detach = 'detach',
  AddImage = 'add-image',
  Server = 'server',
  SignInSync = 'sign-in-sync',
  SignInForget = 'sign-in-forget',
  SignInSkip = 'sign-in-skip',
  SignInOpenAccess = 'sign-in-open-access',
  SignInOpenApp = 'sign-in-open-app',
  SignInLogin = 'sign-in-login',
  Redo = 'redo',
  SessionApply = 'session-apply',
  SessionDiscard = 'session-discard',
  SettingsList = 'settings-list',
  SettingsRestore = 'settings-restore',
  SettingsNoticeDismiss = 'settings-notice-dismiss',
  EditDestination = 'edit-destination',
  EditEnd = 'edit-end',
  EditAnswer = 'edit-answer',
  Font = 'font',
  FontReplace = 'font-replace',
  FontLoad = 'font-load',
  SaveVariable = 'save-variable',
  Revert = 'revert',
  RevertThrough = 'revert-through',
  Diff = 'diff',
  SourceControl = 'source-control',
  AttachUrl = 'attach-url',
  AddPlugin = 'add-plugin',
  IconSwap = 'icon-swap',
  IconMarkup = 'icon-markup',
  IconGet = 'icon-get',
  IconSearch = 'icon-search',
  IconPreviews = 'icon-previews',
  SignIn = 'sign-in',
  CancelSignIn = 'cancel-sign-in',
  SignOut = 'sign-out',
  ChooseTeam = 'choose-team',
  ManageTeam = 'manage-team',
  ManageGithub = 'manage-github',
  CarryAnswer = 'carry-answer',
  CarryBring = 'carry-bring',
  CarryLater = 'carry-later',
  CarryUndo = 'carry-undo',
  CarryKeep = 'carry-keep',
  CarryDismiss = 'carry-dismiss',
  CloudNewerDismiss = 'cloud-newer-dismiss',
  ProfileAnswer = 'profile-answer',
  ProfileSkip = 'profile-skip',
  TeamInvite = 'team-invite',
  WelcomeStart = 'welcome-start',
  WelcomeLater = 'welcome-later',
  WelcomeFinish = 'welcome-finish',
  WelcomeClose = 'welcome-close',
  OnboardingStep = 'onboarding-step',
  Support = 'support',
  SkillHintDismiss = 'skill-hint-dismiss',
  SkillHintNever = 'skill-hint-never',
  ImageChoose = 'image-choose',
  ImageUpload = 'image-upload',
  ImagesList = 'images-list',
  ImageReplace = 'image-replace',
  Wiring = 'wiring',
  Classes = 'classes',
  Link = 'link',
  Attribute = 'attribute',
  Retag = 'retag',
  ApplyProps = 'apply-props',
  ReadProps = 'read-props',
  ReadVariants = 'read-variants',
  ReadMotion = 'read-motion',
  SetMotion = 'set-motion',
  Go = 'go',
  Selected = 'selected',
  Context = 'context',
  Copy = 'copy',
  Comments = 'comments',
  FlowsShow = 'flows-show',
  FlowMapShow = 'flow-map-show',
  FlowMapOpened = 'flow-map-opened',
  Checkpoints = 'checkpoints',
  CheckpointNow = 'checkpoint-now',
  CheckpointBack = 'checkpoint-back',
  ChangeUndoOne = 'change-undo-one',
  FlowSave = 'flow-save',
  ExternalShot = 'external-shot',
  FlowsCacheShow = 'flows-cache-show',
  FlowsCacheSave = 'flows-cache-save',
  BoardViewsShow = 'board-views-show',
  BoardViewsSave = 'board-views-save',
  Externals = 'externals',
  ExternalOffersList = 'external-offers-list',
  LayoutSave = 'layout-save',
  CommentAdd = 'comment-add',
  CommentResolve = 'comment-resolve',
  RevisionPublish = 'revision-publish',
  ShareStart = 'share-start',
  ShareStop = 'share-stop',
  ShareKick = 'share-kick',
  ShareRole = 'share-role',
  Content = 'content',
  ContentSet = 'content-set',
  ContentSubmit = 'content-submit',
  ContentSchedule = 'content-schedule',
  ContentDraft = 'content-draft',
  ContentMake = 'content-make',
  InvitePrepare = 'invite-prepare',
  InviteAccount = 'invite-account',
  InviteRun = 'invite-run',
  HandoffFacts = 'handoff-facts',
  ContentUndo = 'content-undo',
  ContentApprove = 'content-approve',
  ContentReject = 'content-reject',
  ContentPolicy = 'content-policy',
  Data = 'data',
  DataRun = 'data-run',
  Dashboards = 'dashboards',
  Nav = 'nav',
  NavWrite = 'nav-write',
  RolesWrite = 'roles-write',
  RolesPublish = 'roles-publish',
  DashboardRun = 'dashboard-run',
  ActionPrepare = 'action-prepare',
  ActionEnable = 'action-enable',
  ActionConfirm = 'action-confirm',
  FnApprove = 'fn-approve',
  SecretAllow = 'secret-allow',
  TableEdit = 'table-edit',
  PageShare = 'page-share',
  PageUnshare = 'page-unshare',
  PageAuto = 'page-auto',
  ViewEdit = 'view-edit',
  ViewState = 'view-state',
  ViewVersions = 'view-versions',
  ViewRevert = 'view-revert',
  ViewRemove = 'view-remove',
  DataWrite = 'data-write',
  ContentProbe = 'content-probe',
  LocaleList = 'locale-list',
  TranslationsList = 'translations-list',
  FormMessages = 'form-messages',
  FormMessageWrite = 'form-message-write',
  TranslationWrite = 'translation-write',
  SeoRead = 'seo-read',
  SeoWrite = 'seo-write',
  SeoUpload = 'seo-upload',
  AuditPaths = 'audit-paths',
  DesignAudit = 'design-audit',
  DesignAuditInstall = 'design-audit-install',
  CollectionsList = 'collections-list',
  Entry = 'entry',
  Boards = 'boards',
  ContentInsert = 'content-insert',
  ContentMedia = 'content-media',
  ContentUpload = 'content-upload',
  LibraryList = 'library-list',
  Routes = 'routes',
  Components = 'components',
  ComponentPreviews = 'component-previews',
  ComponentPreviewSave = 'component-preview-save',
  LibraryInsert = 'library-insert',
  ComponentInsert = 'component-insert',
  FigmaPaste = 'figma-paste',
  NewPage = 'new-page',
  PageVariantsList = 'page-variants-list',
  PageVariantNew = 'page-variant-new',
  PageVariantUse = 'page-variant-use',
  PageVariantApply = 'page-variant-apply',
  PageVariantToPage = 'page-variant-to-page',
  PageVariantDiscard = 'page-variant-discard',
  PageVariantShare = 'page-variant-share',
  ProposalsList = 'proposals-list',
  ProposalAccept = 'proposal-accept',
  ProposalDiscard = 'proposal-discard',
  ProposalFix = 'proposal-fix',
  ProposalUndo = 'proposal-undo',
  ProposalPictures = 'proposal-pictures',
  ProposalParts = 'proposal-parts',
  SwipesList = 'swipes-list',
  SwipesRun = 'swipes-run',
  SwipesRevert = 'swipes-revert',
  SwipesReply = 'swipes-reply',
  InboxMark = 'inbox-mark',
  SwipesChange = 'swipes-change',
  SwipesHush = 'swipes-hush',
  PhoneFile = 'phone-file',
  PhoneShow = 'phone-show',
  RoutinesList = 'routines-list',
  FeegoFaceGet = 'feego-face-get',
  FeegoFaceSet = 'feego-face-set',
  RoutineEnable = 'routine-enable',
  Plugin = 'plugin',
  PluginEnable = 'plugin-enable',
  PluginRemove = 'plugin-remove',
  PluginInstall = 'plugin-install',
  PluginNotice = 'plugin-notice',
  PluginApprove = 'plugin-approve',
  PluginDryRunDone = 'plugin-dry-run-done',
  PreviewReady = 'preview-ready',
  NoSource = 'no-source',
  PreviewStalled = 'preview-stalled',
  PickApp = 'pick-app',
  Tags = 'tags',
  Cursor = 'cursor',
  View = 'view',
  AiList = 'ai-list',
  UsageOpen = 'usage-open',
  AiWake = 'ai-wake',
  ImportList = 'import-list',
  ImportSession = 'import-session',
  ImportText = 'import-text',
  ApprovalsList = 'approvals-list',
  SettingsAsk = 'settings-ask',
  AgentDefsList = 'agent-defs-list',
  AgentDefSave = 'agent-def-save',
  AgentDefRemove = 'agent-def-remove',
  AgentsFoundList = 'agents-found-list',
  AgentImportAdd = 'agent-import-add',
  AgentImportIgnore = 'agent-import-ignore',
  AgentImportRestore = 'agent-import-restore',
  AgentStateSet = 'agent-state-set',
  AgentImportAsked = 'agent-import-asked',
  AgentImportRescan = 'agent-import-rescan',
  AiStart = 'ai-start',
  AiAdopt = 'ai-adopt',
  AiSwitch = 'ai-switch',
  AiSend = 'ai-send',
  Propose = 'propose',
  ConnectApp = 'connect-app',
  Where = 'where',
  Seeing = 'seeing',
  ShowResult = 'show-result',
  AiPickImage = 'ai-pick-image',
  AiImageGet = 'ai-image-get',
  AiCancel = 'ai-cancel',
  AiQueueEdit = 'ai-queue-edit',
  AiQueueRemove = 'ai-queue-remove',
  AiUpgradeSwitch = 'ai-upgrade-switch',
  DictateProbe = 'dictate-probe',
  VoiceAccept = 'voice-accept',
  VoiceDecline = 'voice-decline',
  DictateStart = 'dictate-start',
  DictateStop = 'dictate-stop',
  TalkStart = 'talk-start',
  TalkStop = 'talk-stop',
  TalkCancel = 'talk-cancel',
  VoiceTalk = 'voice-talk',
  AiAnswer = 'ai-answer',
  AiMode = 'ai-mode',
  AiConfig = 'ai-config',
  AiPolicy = 'ai-policy',
  AiHelper = 'ai-helper',
  AiCompact = 'ai-compact',
  SkillDecide = 'skill-decide',
  AgentToolsAsk = 'agent-tools-ask',
  MemoryAsk = 'memory-ask',
  MemorySave = 'memory-save',
  MemoryDecide = 'memory-decide',
  GoalsList = 'goals-list',
  NeverAgainList = 'never-again-list',
  NeverAgainAdd = 'never-again-add',
  NeverAgainRemove = 'never-again-remove',
  AiOpen = 'ai-open',
  OpenFile = 'open-file',
  ArtifactGet = 'artifact-get',
  PreviewRefresh = 'preview-refresh',
  ShowFile = 'show-file',
  SaveFile = 'save-file',
  FileRefs = 'file-refs',
  GitRefs = 'git-refs',
  GitRefCard = 'git-ref-card',
  GitRefSee = 'git-ref-see',
  FilesFind = 'files-find',
  AiRename = 'ai-rename',
  AiDelete = 'ai-delete',
  AiArchive = 'ai-archive',
  AgentAnswer = 'agent-answer',
  VisualShots = 'visual-shots',
  VisualGet = 'visual-get',
  ReviewAsk = 'review-ask',
  AgentFile = 'agent-file',
  SwarmBegin = 'swarm-begin',
  SwarmTurn = 'swarm-turn',
  SwarmFinish = 'swarm-finish',
  SwarmStop = 'swarm-stop',
  SwarmCmdDone = 'swarm-cmd-done',
  PersonaSave = 'persona-save',
  PersonaRemove = 'persona-remove',
  ReviewUpdate = 'review-update',
  ReviewRemove = 'review-remove',
  AiRetry = 'ai-retry',
  AiRelease = 'ai-release',
  Viewing = 'viewing',
  Usage = 'usage',
  GitRefresh = 'git-refresh',
  GitCommit = 'git-commit',
  GitPush = 'git-push',
  GitPull = 'git-pull',
  GitPullPush = 'git-pull-push',
  GitUpdate = 'git-update',
  GitPr = 'git-pr',
  GitResolvePr = 'git-resolve-pr',
  GitIdentity = 'git-identity',
  GitFix = 'git-fix',
  GitOpen = 'git-open',
  GitBranches = 'git-branches',
  GitSwitch = 'git-switch',
  GitBranchNew = 'git-branch-new',
  GitCheckoutCommit = 'git-checkout-commit',
  GitOpenWorktree = 'git-open-worktree',
  Trees = 'trees',
  TreeTask = 'tree-task',
  TreeOpen = 'tree-open',
  TreeReview = 'tree-review',
  TreeMerge = 'tree-merge',
  TreeDiscard = 'tree-discard',
  TreeCompare = 'tree-compare',
  TreeWarm = 'tree-warm',
  TreePeek = 'tree-peek',
  TreeUnpeek = 'tree-unpeek',
  TreeScope = 'tree-scope',
  EmailAnswer = 'email-answer',
  SaveKeys = 'save-keys'
}

export enum WebviewUsage {
  CopyForAgent = 'copy_for_agent',
  FocusOpened = 'focus_opened',
  FocusPropsChanged = 'focus_props_changed',
  FocusVariantsShown = 'focus_variants_shown',
  StateSwitch = 'state_switch',
  BreakpointSwitch = 'breakpoint_switch',
  StarPromptShown = 'star_prompt_shown',
  StarPromptClicked = 'star_prompt_clicked',
  ErrorWebview = 'error_webview'
}

export type WebviewUsageDims = Partial<{ variant: string; mode: string; control: string; prop_count: number; state: string; breakpoint: string; error_class: string; error_hint: string; area: string }>;

export enum GitState {
  Off = 'off',
  NoGit = 'no-git',
  NotRepo = 'not-repo',
  Ready = 'ready'
}

export enum GitScope {
  Feega = 'feega',
  All = 'all'
}

export enum GitAfter {
  Stay = 'stay',
  Push = 'push'
}

export enum GitAction {
  Commit = 'commit',
  Push = 'push',
  Pull = 'pull'
}

export enum GitHost {
  GitHub = 'github',
  Other = 'other'
}

export enum GitFix {
  None = 'none',
  Pull = 'pull',
  PullAndPush = 'pull-and-push',
  Sync = 'sync',
  Agent = 'agent',
  SignIn = 'sign-in',
  Identity = 'identity',
  CopyInit = 'copy-init',
  CopyRemote = 'copy-remote',
  CloudSave = 'cloud-save'
}

export enum PrState {
  None = 'none',
  Clean = 'clean',
  Conflicts = 'conflicts'
}

export type PrView = { state: PrState; number: number | null; url: string | null; base: string | null; files: string[] };

export type GitView = { state: GitState; branch: string | null; upstream: string | null; remote: string | null; ahead: number; behind: number; feega: string[]; others: string[]; message: string; open: boolean; host: GitHost; cloud?: string | null };

export enum BranchOutcome {
  Done = 'done',
  Dirty = 'dirty',
  Failed = 'failed'
}

export type BranchRow = { name: string; current: boolean; at: number };

export type WorktreeRow = { path: string; branch: string | null; current: boolean };

export type CommitRow = { sha: string; short: string; subject: string; author: string; at: number };

export type BranchView = { state: GitState; branch: string | null; detached: string | null; dirty: number; branches: BranchRow[]; worktrees: WorktreeRow[]; commits: CommitRow[]; canOpenWorktree: boolean };

export enum TreeChatState {
  Idle = 'idle',
  Running = 'running'
}

export enum ClosedReason {
  Merged = 'merged',
  Removed = 'removed'
}

export enum MergeMode {
  FastForward = 'fast-forward',
  Commit = 'commit'
}

export enum RunPhase {
  Working = 'working',
  Review = 'review',
  Other = 'other'
}

export type TreeChat = { id: string; title: string; at: number; state: TreeChatState };

export type TreeRow = { path: string | null; branch: string; current: boolean; primary: boolean; running: boolean; pr: { number: number; url: string } | null; run: RunPhase | null; chats: TreeChat[] };

export type ClosedRow = { name: string; reason: ClosedReason };

export type TreesView = { state: GitState; base: string | null; trees: TreeRow[]; closed: ClosedRow[]; gh: boolean; peek: boolean };

export type TreePeeked = { branch: string; path: string | null; reason: string | null };

export type FileStat = { path: string; added: number | null; removed: number | null };

export type TreeReview = { base: string; path: string; branch: string; files: FileStat[]; ahead: number; behind: number; clean: boolean; canFastForward: boolean };

export enum PreviewState {
  Idle = 'idle',
  Starting = 'starting',
  Ready = 'ready',
  Failed = 'failed'
}

export type TreeActivity = { chat: string; path: string; what: string; file: string | null; route: string | null; at: number; done: boolean };

export type TreePreview = { path: string; state: PreviewState; url: string | null; port: number | null; reason: string | null };

export type LaterEdit = { file: string; text: string };

export enum DiffLineKind {
  Context = 'context',
  Added = 'added',
  Removed = 'removed'
}

export type DiffLine = { kind: DiffLineKind; old: number | null; now: number | null; text: string };

export type DiffHunk = { lines: DiffLine[] };

export type FileDiff = { path: string; added: number; removed: number; hunks: DiffHunk[]; truncated?: boolean };

export type Blast = { name: string; places: number; sites: UsageSite[] };

export enum VerdictKind {
  Good = 'good',
  Issue = 'issue',
  Unclear = 'unclear'
}

export type Verdict = { kind: VerdictKind.Good } | { kind: VerdictKind.Issue; reason: string; suggestion?: string } | { kind: VerdictKind.Unclear };

export enum ReviewState {
  Running = 'running',
  Done = 'done',
  Failed = 'failed'
}

export type ReviewRow = { state: ReviewState.Running } | { state: ReviewState.Done; verdict: Verdict } | { state: ReviewState.Failed; reason: string };

export type TextChange = { was: string; now: string };

export type Appearance = { css?: Record<string, string>; text?: string };

export type Look = { at: string; route?: string; state?: ElementState; before: Appearance; after: Appearance };

export type { SettingsSnapshot };

export type CheckpointRow = { ref: string; title: string; line: string; reason: string; at: number; pages: string[]; files: number };

export type ChangeEntryRow = { id: string; title: string; line: string | null; who: string; pages: string[]; files: string[]; at: number; undo: boolean; shotIds: number[] };

export type ChangeRow = { project?: string; id: number; at: string; prop: string; value: string; scope: string; files: string[]; time: number; by?: string; agent?: boolean; summary?: string; diffs?: FileDiff[]; blast?: Blast; shots?: boolean; text?: TextChange; review?: ReviewRow; was?: string; selector?: string; page?: string; viewport?: number };

export type Prefs = { boardsAt?: { open: string | null; views: Record<string, { scale: number; x: number; y: number }> }; proactive?: { day: string; runs?: Record<string, number>; keys: string[] }; size: string; custom: number | null; barClosed: boolean; flowsHintDismissed?: boolean; flowsView?: FlowsViewState; route?: string; barWidth?: number; leftWidth?: number; leftClosed?: boolean; cmsLeftClosed?: boolean; chatWindows?: SavedChatWindows; chatPanels?: Panels; agentPinned?: boolean; agentDock?: string[]; agentUnread?: Record<string, number>; agentWidth?: number; overlayWidth?: number; starPromptDone?: boolean; cmsPreview?: Record<string, boolean>; gitOpen?: boolean; commentsSeenAt?: string; sectionsClosed?: string[]; problemSources?: string[]; problemsHidden?: boolean; editorMode?: string; componentFoldersClosed?: string[]; pageFolders?: string[]; examples?: Record<string, string[]>; chosenExamples?: Record<string, string>; components?: SavedComponents; layers?: Record<string, { hidden: string[]; locked: string[] }>; session?: LastSession; pageMode?: string; singleDevice?: string; singleWidth?: number; pageHeight?: string; pageHeightNoticeDone?: boolean };

export type ChatRow = { compact?: CompactSetting; model?: string; effort?: string; asked?: string[]; id: string; agent: AcpId; slug: string | null; parent?: string | null; title: string; last?: string; updatedAt: number; running: boolean; waiting?: boolean; queued?: number; cwd?: string; free?: true; createdAt?: number; face?: FeegoLook; name?: string; named?: boolean; author?: string; archived?: boolean; place?: string };

export enum AgentAsk {
  Screenshot = 'screenshot',
  Context = 'context',
  Changes = 'changes',
  Read = 'read_file',
  Write = 'write_file',
  Sources = 'design-sources',
  CanvasShot = 'canvas-shot',
  ReplayFlow = 'replay-flow'
}

export type AgentFileAsk = { path: string; content?: string };

export enum AdapterState {
  Installing = 'installing',
  Ready = 'ready',
  Failed = 'failed'
}

export type AiCredits = { balance: number; buyUrl: string; enabled: boolean; monthly?: number; monthlyTotal?: number; renewsAt?: string; plan?: boolean; planUrl?: string; machinesStopAt?: string; edits?: Record<string, number>; popular?: string[]; fresh?: string[] };

export type AdapterRow = { agent: AcpId; label: string; state: AdapterState; reason?: string };

export enum TalkState {
  Idle = 'idle',
  Preparing = 'preparing',
  Recording = 'recording',
  Denied = 'denied',
  Failed = 'failed',
  NotReady = 'not-ready',
  Unheard = 'unheard'
}

export const TALK_NOTICES: Partial<Record<TalkState, string>> = {
  [TalkState.Denied]: 'Microphone blocked. Allow Feega Dictation in System Settings > Privacy & Security > Microphone and Speech Recognition',
  [TalkState.Failed]: 'Talk could not start. The microphone gave no signal',
  [TalkState.NotReady]: 'Voice is not set up yet. Wait for Setting up to finish, then try again',
  [TalkState.Unheard]: 'Could not read your words. Your recording is kept in .feega/talks'
};

export enum VoiceTalkAction {
  StartHold = 'start-hold',
  StartLocked = 'start-locked',
  Lock = 'lock',
  Finish = 'finish',
  Cancel = 'cancel',
  Pause = 'pause',
  Resume = 'resume',
  Warm = 'warm',
  InstallModel = 'install-model'
}

export enum TurnHow {
  New = 'new',
  Joins = 'joins',
  Replaces = 'replaces'
}

export enum VoiceTalkState {
  Off = 'off',
  Preparing = 'preparing',
  Listening = 'listening',
  Paused = 'paused',
  NeedsSetup = 'needs-setup',
  NeedsModel = 'needs-model',
  Denied = 'denied',
  Failed = 'failed'
}

export type VoiceDownload = { what: string; source: string; bytes: number };

export enum DictationState {
  Unavailable = 'unavailable',
  NeedsSetup = 'needs-setup',
  SettingUp = 'setting-up',
  Ready = 'ready',
  Preparing = 'preparing',
  Listening = 'listening',
  Transcribing = 'transcribing',
  Denied = 'denied',
  Failed = 'failed'
}

export enum AiState {
  Idle = 'idle',
  Starting = 'starting',
  Ready = 'ready',
  Busy = 'busy'
}

export enum LogLevel {
  Info = 'info',
  Warn = 'warn',
  Error = 'error'
}

export type LogLine = { id: number; level: LogLevel; text: string };

export enum LogsMode {
  Replace = 'replace',
  Append = 'append'
}

export enum TabRow {
  Shown = 'shown',
  Hidden = 'hidden'
}

export enum ToView {
  WorkSaved = 'work-saved',
  Draft = 'draft',
  StillThere = 'still-there',
  CloudWork = 'cloud-work',
  FieldHolds = 'field-holds',
  Publish = 'publish',
  Motion = 'motion',
  ClientPreview = 'client-preview-answer',
  App = 'app',
  Apps = 'apps',
  Workspace = 'workspace',
  Status = 'status',
  Edited = 'edited',
  Design = 'design',
  Ignored = 'ignored',
  Drift = 'drift',
  TextDrift = 'text-drift',
  ScaleDrift = 'scale-drift',
  Buttons = 'buttons',
  Typography = 'typography',
  Pick = 'pick',
  Change = 'change',
  Server = 'server',
  BrowserSignIn = 'browser-sign-in',
  Presence = 'presence',
  Settings = 'settings',
  History = 'history',
  Session = 'session',
  EditDestination = 'edit-destination',
  EditAsk = 'edit-ask',
  DesignHandoff = 'design-handoff',
  DesignFiles = 'design-files',
  DesignAsk = 'design-ask',
  RevertNeeds = 'revert-needs',
  IconResults = 'icon-results',
  ExternalShot = 'external-shot',
  IconPreview = 'icon-preview',
  Account = 'account',
  Teams = 'teams',
  Github = 'github',
  Carry = 'carry',
  CloudNewer = 'cloud-newer',
  Figma = 'figma',
  Designs = 'designs',
  Penpot = 'penpot',
  ConnectedApps = 'connected-apps',
  Profile = 'profile',
  TeamInvited = 'team-invited',
  Welcome = 'welcome',
  StarPrompt = 'star-prompt',
  Support = 'support',
  Agents = 'agents',
  SkillHint = 'skill-hint',
  TelemetryNotice = 'telemetry-notice',
  ImageSaved = 'image-saved',
  ProjectImages = 'project-images',
  Wiring = 'wiring',
  Classes = 'classes',
  Comments = 'comments',
  Flows = 'flows',
  FlowMap = 'flow-map',
  Checkpoints = 'checkpoints',
  TitleUpdated = 'title-updated',
  CheckpointBack = 'checkpoint-back',
  ChangeUndone = 'change-undone',
  FlowsCache = 'flows-cache',
  FlowsCacheStale = 'flows-cache-stale',
  BoardViews = 'board-views',
  Externals = 'externals',
  ExternalOffers = 'external-offers',
  Share = 'share',
  Pair = 'pair',
  Library = 'library',
  Plugin = 'plugin',
  Plugins = 'plugins',
  PluginDryRun = 'plugin-dry-run',
  Reload = 'reload',
  PageReady = 'page-ready',
  Impact = 'impact',
  Preview = 'preview',
  PropsPreview = 'props-preview',
  UsageProps = 'usage-props',
  Variants = 'variants',
  MotionProps = 'motion-props',
  Peers = 'peers',
  AgentPresence = 'agent-presence',
  CloudState = 'cloud-state',
  AiAgents = 'ai-agents',
  AiCredits = 'ai-credits',
  Usage = 'usage',
  AgentDefs = 'agent-defs',
  AgentsFound = 'agents-found',
  AgentPoint = 'agent-point',
  Show = 'show',
  AgentStep = 'agent-step',
  AgentPause = 'agent-pause',
  AiState = 'ai-state',
  Dictation = 'dictation',
  VoiceOffer = 'voice-offer',
  Talk = 'talk',
  TalkDone = 'talk-done',
  VoiceTalk = 'voice-talk',
  VoiceTurn = 'voice-turn',
  Partial = 'partial',
  AiEvent = 'ai-event',
  AiChange = 'ai-change',
  AiQueue = 'ai-queue',
  AiUpgrade = 'ai-upgrade',
  SkillProposals = 'skill-proposals',
  AgentTools = 'agent-tools',
  Memory = 'memory',
  NeverAgain = 'never-again',
  Goals = 'goals',
  Located = 'located',
  ChangeSpot = 'changeSpot',
  Undone = 'undone',
  Patch = 'patch',
  AiPolicy = 'ai-policy',
  ArtifactData = 'artifact-data',
  FileSaved = 'file-saved',
  PreviewFresh = 'preview-fresh',
  FileRefs = 'file-refs',
  GitRefs = 'git-refs',
  GitRefCard = 'git-ref-card',
  GitRefSee = 'git-ref-see',
  FilesFound = 'files-found',
  MessageRefused = 'message-refused',
  AiChats = 'ai-chats',
  ImportSessions = 'import-sessions',
  ImportResult = 'import-result',
  Approvals = 'approvals',
  AiChat = 'ai-chat',
  AiImagePicked = 'ai-image-picked',
  AiImageData = 'ai-image-data',
  AiImageMissing = 'ai-image-missing',
  Visual = 'visual',
  AgentRuns = 'agent-runs',
  Subagents = 'subagents',
  Awake = 'awake',
  AgentEntered = 'agent-entered',
  TreeSwitch = 'tree-switch',
  Alert = 'alert',
  AlertClear = 'alert-clear',
  ShowChat = 'show-chat',
  AgentAsk = 'agent-ask',
  AgentFile = 'agent-file',
  SwarmAct = 'swarm-act',
  SwarmCmd = 'swarm-cmd',
  Personas = 'personas',
  Reviews = 'reviews',
  RemoteWrite = 'remote-write',
  KeysSaved = 'keys-saved',
  Adapters = 'adapters',
  PageCreated = 'page-created',
  PageVariants = 'page-variants',
  Proposals = 'proposals',
  ProposalPicture = 'proposal-picture',
  ProposalParts = 'proposal-parts',
  Swipes = 'swipes',
  SwipesOutcome = 'swipes-outcome',
  SwipesChange = 'swipes-change-view',
  FeegoFace = 'feego-face',
  PhoneFileData = 'phone-file-data',
  Routines = 'routines',
  Version = 'version',
  Git = 'git',
  GitResult = 'git-result',
  GitBranches = 'git-branches',
  GitBranchResult = 'git-branch-result',
  Trees = 'trees',
  TreeResult = 'tree-result',
  TreeReview = 'tree-review',
  TreePreview = 'tree-preview',
  TreeActivity = 'tree-activity',
  TreePeeked = 'tree-peeked',
  TreeScoped = 'tree-scoped',
  GitPr = 'git-pr',
  ContentState = 'content-state',
  ContentSaved = 'content-saved',
  InvitePrepared = 'invite-prepared',
  InviteAccountState = 'invite-account-state',
  InviteStep = 'invite-step',
  InviteDone = 'invite-done',
  HandoffFacts = 'handoff-facts',
  DataList = 'data-list',
  DataResult = 'data-result',
  DashboardList = 'dashboard-list',
  NavState = 'nav-state',
  DashboardResult = 'dashboard-result',
  ViewEdited = 'view-edited',
  ViewVersionList = 'view-version-list',
  ViewGone = 'view-gone',
  ActionPreview = 'action-preview',
  ActionDone = 'action-done',
  DataWritten = 'data-written',
  ContentProbed = 'content-probed',
  Locales = 'locales',
  Translations = 'translations',
  Seo = 'seo',
  SeoImage = 'seo-image',
  FormMessages = 'form-messages',
  AuditPaths = 'audit-paths',
  DesignFindings = 'design-findings',
  Collections = 'collections',
  EntryReply = 'entry-reply',
  BoardsReply = 'boards-reply',
  BoardsChanged = 'boards-changed',
  BoardOpen = 'board-open',
  Routes = 'routes',
  Components = 'components',
  ComponentExamples = 'componentExamples',
  ComponentPreviews = 'componentPreviews',
  FilesChanged = 'files-changed',
  Notices = 'notices',
  SettingsBackups = 'settings-backups',
  Logs = 'logs'
}

export enum ShareState {
  Idle = 'idle',
  Starting = 'starting',
  Live = 'live'
}

export enum SignInProvider {
  Google = 'google',
  GitHub = 'github',
  Email = 'email'
}

export enum OnboardingStep {
  Welcome = 'welcome',
  Agent = 'agent',
  LocalAgents = 'local_agents',
  Agents = 'agents',
  SignIn = 'sign_in',
  Profile = 'profile',
  Team = 'team',
  LiveShare = 'live_share',
  Relay = 'relay',
  Support = 'support',
  Chat = 'chat'
}

export enum SkillDecision {
  Accept = 'accept',
  Dismiss = 'dismiss'
}

export enum AgentId {
  ClaudeCode = 'claude-code',
  Cursor = 'cursor',
  Codex = 'codex',
  Windsurf = 'windsurf',
  Copilot = 'copilot',
  Gemini = 'gemini'
}

export enum Onboarding {
  Pending = 'pending',
  Seen = 'seen',
  Met = 'met'
}

export enum VisitorKind {
  Member = 'member',
  Guest = 'guest'
}

export enum AccountState {
  SignedOut = 'signed-out',
  Waiting = 'waiting',
  SignedIn = 'signed-in',
  Cancelled = 'cancelled'
}

export type AdoptItem = { role: 'user'; text: string; mid: string; images?: Picture[] } | { role: 'agent'; text: string };

export type HostMessage =
  | { kind: ToHost.Ready }
  | { kind: ToHost.ChatReady }
  | { kind: ToHost.Edit; ask: EditAsk; gate?: Gate }
  | { kind: ToHost.EditMany; asks: EditAsk[]; google: boolean }
  | { kind: ToHost.DesignRead }
  | ({ kind: ToHost.DesignApply } & DesignEdit)
  | { kind: ToHost.DriftLink; scope: DriftScope; token: string; at?: DriftPlace }
  | { kind: ToHost.DriftExcept; scope: DriftScope; token: string; at: DriftPlace }
  | { kind: ToHost.DriftRestore; scope: DriftScope; token: string; at: DriftPlace }
  | { kind: ToHost.IgnoreProblems; op: IgnoreOp; entries: Ignored[] }
  | { kind: ToHost.ReportSummary; summary: ReportSummary }
  | { kind: ToHost.ButtonExcept; at: DriftPlace }
  | { kind: ToHost.FigmaStatus }
  | { kind: ToHost.DesignsFiles; project: string }
  | { kind: ToHost.DesignsFile; file: string }
  | { kind: ToHost.DesignsPictures; file: string; ids: string[] }
  | { kind: ToHost.FigmaConnect }
  | { kind: ToHost.FigmaDiff; file: string; ids?: string[] }
  | { kind: ToHost.FigmaImportPaste; html: string }
  | { kind: ToHost.FigmaImportFile; base64: string }
  | { kind: ToHost.FigmaImportPictures; files: { name: string; base64: string }[] }
  | { kind: ToHost.FigmaApply; keys: string[] }
  | { kind: ToHost.FigmaPick; id: string; edit: PickEdit }
  | { kind: ToHost.PenpotOpen }
  | { kind: ToHost.PenpotKey; instance: string; key: string }
  | { kind: ToHost.PenpotRead; file: string; consent?: EnvConsent }
  | { kind: ToHost.PenpotTokens }
  | ({ kind: ToHost.DesignHandoff } & HandoffAsk)
  | { kind: ToHost.DesignFiles }
  | { kind: ToHost.DesignAnswer; id: number; yes: boolean }
  | { kind: ToHost.PenpotBoard; board: string; at: string | null }
  | { kind: ToHost.PenpotApply; keys: string[] }
  | { kind: ToHost.AppsList; filter: AppFilter }
  | { kind: ToHost.AppsConnect; toolkit: string }
  | { kind: ToHost.AppsDisconnect; toolkit: string; filter: AppFilter }
  | { kind: ToHost.Impact; id: number; ask: ImpactAsk }
  | { kind: ToHost.Undo }
  | { kind: ToHost.TurnUndo; chat: string; id: string }
  | { kind: ToHost.ChangeSpot; diff: DiffView }
  | { kind: ToHost.Active }
  | { kind: ToHost.Stay }
  | { kind: ToHost.CloudWork; act: CloudAct }
  | { kind: ToHost.AgentPause; on: boolean }
  | { kind: ToHost.AgentUndo; id: string }
  | { kind: ToHost.AgentRunApprove; id: string }
  | { kind: ToHost.AgentRunReject; id: string }
  | { kind: ToHost.AgentRunEnter; id: string }
  | { kind: ToHost.AgentRunLeave }
  | { kind: ToHost.Open; at: Source }
  | { kind: ToHost.Picked; id: number; pick: Pick | null }
  | { kind: ToHost.Restart }
  | { kind: ToHost.External; url: string }
  | { kind: ToHost.Prefs; prefs: Prefs }
  | { kind: ToHost.WorkSave; work: object }
  | { kind: ToHost.DraftSave; text: string }
  | { kind: ToHost.Setting; key: SettingKey; value: SettingValue }
  | { kind: ToHost.LogsClear }
  | { kind: ToHost.MotionScan }
  | { kind: ToHost.MotionEdit; edit: MotionEdit }
  | { kind: ToHost.MotionAdd; at: string }
  | { kind: ToHost.Move; from: string; to: string; place: Place; selector?: string; route?: string; viewport?: number }
  | { kind: ToHost.Structure; op: StructureOp; at: string; to?: string; usage?: Usage; loop?: LoopMove; instance?: number; add?: { kind: AddKind; src?: string; place?: AddPlace; markup?: string }; wrap?: WrapTag; selector?: string; route?: string; viewport?: number }
  | { kind: ToHost.StructureMany; op: StructureOp; targets: { at: string; instance?: number }[]; wrap?: WrapTag; selector?: string; route?: string; viewport?: number }
  | { kind: ToHost.Detach; at: string; usage: string; which: { index: number; count: number } }
  | { kind: ToHost.AddImage; at: string; place?: AddPlace }
  | { kind: ToHost.Server; action: ServerAction }
  | { kind: ToHost.SignInSync; browser: Browser }
  | { kind: ToHost.SignInOpenApp; browser: Browser }
  | { kind: ToHost.SignInForget }
  | { kind: ToHost.SignInSkip }
  | { kind: ToHost.SignInOpenAccess }
  | { kind: ToHost.SignInLogin }
  | { kind: ToHost.Redo }
  | { kind: ToHost.SessionApply }
  | { kind: ToHost.SessionDiscard }
  | { kind: ToHost.SettingsList }
  | { kind: ToHost.SettingsRestore; id: string }
  | { kind: ToHost.SettingsNoticeDismiss }
  | { kind: ToHost.EditDestination; destination: EditDestination }
  | { kind: ToHost.EditEnd; ending: EditEnding }
  | { kind: ToHost.EditAnswer; id: number; yes: boolean }
  | { kind: ToHost.Font; ask: EditAsk; google: boolean }
  | { kind: ToHost.FontReplace; from: string; to: string; google: boolean }
  | { kind: ToHost.FontLoad; family: string }
  | { kind: ToHost.SaveVariable; ask: EditAsk; name: string }
  | { kind: ToHost.Revert; id: number | null }
  | { kind: ToHost.RevertThrough; id: number }
  | { kind: ToHost.Diff; id: number }
  | { kind: ToHost.SourceControl }
  | { kind: ToHost.AttachUrl; url: string }
  | { kind: ToHost.AddPlugin }
  | { kind: ToHost.IconSwap; at: string; name: string }
  | { kind: ToHost.IconMarkup; at: string; markup: string; inner?: string }
  | { kind: ToHost.IconGet; at: string; name: string; size: number; stroke: number; inner?: string }
  | { kind: ToHost.IconSearch; id: number; query: string; at: string }
  | { kind: ToHost.IconPreviews; names: string[] }
  | { kind: ToHost.SignIn; provider?: SignInProvider }
  | { kind: ToHost.CancelSignIn }
  | { kind: ToHost.SignOut }
  | { kind: ToHost.ChooseTeam; id: string }
  | { kind: ToHost.ManageTeam }
  | { kind: ToHost.ManageGithub }
  | { kind: ToHost.CarryAnswer; consent: Consent }
  | { kind: ToHost.CarryBring }
  | { kind: ToHost.CarryLater }
  | { kind: ToHost.CarryUndo }
  | { kind: ToHost.CarryKeep; path: string; copy: string; keep: Keep }
  | { kind: ToHost.CarryDismiss }
  | { kind: ToHost.CloudNewerDismiss }
  | ({ kind: ToHost.ProfileAnswer } & AnswerInput)
  | { kind: ToHost.ProfileSkip }
  | { kind: ToHost.TeamInvite; emails: string; role: string }
  | { kind: ToHost.WelcomeStart; ask: SetupAsk }
  | { kind: ToHost.WelcomeLater; ask: SetupAsk }
  | { kind: ToHost.WelcomeFinish }
  | { kind: ToHost.WelcomeClose }
  | { kind: ToHost.OnboardingStep; step: OnboardingStep }
  | { kind: ToHost.Support; item: SupportItem; opensIn?: OpensIn }
  | { kind: ToHost.SkillHintDismiss }
  | { kind: ToHost.SkillHintNever }
  | { kind: ToHost.ImageChoose }
  | { kind: ToHost.ImageUpload; name: string; data: string }
  | { kind: ToHost.ImagesList }
  | { kind: ToHost.ImageReplace; at: string; name?: string; data?: string }
  | { kind: ToHost.Wiring; at: string; instance?: number }
  | { kind: ToHost.Classes; at: string }
  | { kind: ToHost.Link; at: string; edit: LinkEdit; instance?: number }
  | { kind: ToHost.Attribute; at: string; name: string; value: string }
  | { kind: ToHost.Retag; at: string; to: string }
  | { kind: ToHost.ApplyProps; ask: ApplyAsk; gate?: Gate }
  | { kind: ToHost.ReadProps; ask: ReadAsk }
  | { kind: ToHost.ReadVariants; ask: ReadAsk }
  | { kind: ToHost.ReadMotion; at: string }
  | { kind: ToHost.SetMotion; at: string; field: MotionField; value: string }
  | { kind: ToHost.Go; at: string; ask: GoAsk }
  | { kind: ToHost.Selected; at: Source | null }
  | { kind: ToHost.Context; text: string | null }
  | { kind: ToHost.Copy; text: string }
  | { kind: ToHost.Comments }
  | { kind: ToHost.FlowsShow }
  | { kind: ToHost.FlowMapShow }
  | { kind: ToHost.FlowMapOpened; route: string }
  | { kind: ToHost.Checkpoints }
  | { kind: ToHost.CheckpointNow }
  | { kind: ToHost.CheckpointBack; ref: string }
  | { kind: ToHost.ChangeUndoOne; id: string }
  | { kind: ToHost.FlowSave; flow: Flow; images: FlowImage[]; store?: PictureStore }
  | { kind: ToHost.ExternalShot; id: number; url: string; viewport: Viewport }
  | { kind: ToHost.FlowsCacheShow }
  | { kind: ToHost.FlowsCacheSave; entries: CachedSnap[] }
  | { kind: ToHost.BoardViewsShow; board: string }
  | { kind: ToHost.BoardViewsSave; entry: ViewEntry }
  | { kind: ToHost.Externals; urls: string[] }
  | { kind: ToHost.ExternalOffersList }
  | { kind: ToHost.LayoutSave; layout: FlowLayout }
  | { kind: ToHost.CommentAdd; draft: CommentDraft }
  | { kind: ToHost.CommentResolve; id: string; as?: ResolveAs }
  | { kind: ToHost.RevisionPublish; summary: string }
  | { kind: ToHost.ShareStart; name: string; visibility: ShareVisibility }
  | { kind: ToHost.ShareStop }
  | { kind: ToHost.ShareKick; userId: string }
  | { kind: ToHost.ShareRole; userId: string; role: VisitorRole }
  | { kind: ToHost.Content }
  | { kind: ToHost.ContentSet; id: string; value: string }
  | { kind: ToHost.ContentSubmit; note?: string }
  | { kind: ToHost.ContentSchedule; runAt: string }
  | { kind: ToHost.ContentDraft; at: string; was: string; value: string }
  | { kind: ToHost.ContentMake; at: string; label?: string; group?: string }
  | { kind: ToHost.InvitePrepare }
  | { kind: ToHost.HandoffFacts }
  | { kind: ToHost.InviteAccount }
  | { kind: ToHost.InviteRun; emails: string[]; site?: string; uploadKeys: boolean }
  | { kind: ToHost.ContentUndo; commit: string }
  | { kind: ToHost.ContentApprove; branch: string }
  | { kind: ToHost.ContentReject; branch: string }
  | { kind: ToHost.ContentPolicy; policy?: Partial<PublishPolicy>; deploy?: string }
  | { kind: ToHost.Data }
  | { kind: ToHost.DataRun; id: string; limit?: number }
  | { kind: ToHost.Dashboards }
  | { kind: ToHost.Nav }
  | { kind: ToHost.NavWrite; nav: Nav }
  | { kind: ToHost.RolesWrite; block: string }
  | { kind: ToHost.RolesPublish; block: string }
  | { kind: ToHost.DashboardRun; id: string; controls?: ControlState }
  | { kind: ToHost.ActionPrepare; id: string; block: number; rowAction?: number; row?: number; input?: Record<string, string> }
  | { kind: ToHost.ActionEnable; id: string }
  | { kind: ToHost.ActionConfirm; token: string; quiet?: boolean }
  | { kind: ToHost.FnApprove; id: string; key: string }
  | { kind: ToHost.SecretAllow; id: string; key: string }
  | { kind: ToHost.TableEdit; id: string; block: number; op: FnOp; row?: number; changes?: Record<string, Cell> }
  | { kind: ToHost.PageShare; id: string; html: string }
  | { kind: ToHost.PageUnshare; id: string }
  | { kind: ToHost.PageAuto; id: string; on: boolean }
  | { kind: ToHost.ViewEdit; id: string; edit: ViewEdit }
  | { kind: ToHost.ViewState; id: string; key: string; value: unknown }
  | { kind: ToHost.ViewVersions; id: string }
  | { kind: ToHost.ViewRevert; id: string; version: number }
  | { kind: ToHost.ViewRemove; id: string }
  | { kind: ToHost.DataWrite; id: string; key: Cell; column: string; value: Cell; confirmed: boolean }
  | { kind: ToHost.ContentProbe; id: number; at: string; instances: number; locale?: LocaleAsk; rendered?: string }
  | { kind: ToHost.LocaleList; locale: LocaleAsk }
  | { kind: ToHost.TranslationsList; locale: LocaleAsk }
  | { kind: ToHost.FormMessages }
  | { kind: ToHost.FormMessageWrite; edits: TextEdit[] }
  | { kind: ToHost.TranslationWrite; cell: CellWrite; locale: LocaleAsk }
  | { kind: ToHost.SeoRead; route: string; locale: LocaleAsk }
  | { kind: ToHost.SeoWrite; route: string; changes: SeoChanges; locale: LocaleAsk }
  | { kind: ToHost.SeoUpload; name: string; data: string }
  | { kind: ToHost.AuditPaths }
  | { kind: ToHost.DesignAudit; scope: AuditScope; url?: string }
  | { kind: ToHost.DesignAuditInstall }
  | { kind: ToHost.CollectionsList }
  | { kind: ToHost.Entry; id: number; ask: EntryAsk }
  | { kind: ToHost.Boards; id: number; ask: BoardAsk }
  | { kind: ToHost.ContentInsert; at: string; block: BlockKind; placement: Placement }
  | { kind: ToHost.ContentMedia; at: string; attribute: MediaAttribute; value: string }
  | { kind: ToHost.ContentUpload; at: string; name: string; data: string }
  | { kind: ToHost.LibraryList }
  | { kind: ToHost.Routes }
  | { kind: ToHost.Components }
  | { kind: ToHost.ComponentPreviews; files: string[] }
  | { kind: ToHost.ComponentPreviewSave; file: string; png: string; variants?: PreviewVariant[]; label?: string }
  | { kind: ToHost.LibraryInsert; id: string; at: string; place: AddPlace }
  | { kind: ToHost.ComponentInsert; file: string; name: string; at: string; place: AddPlace }
  | { kind: ToHost.FigmaPaste; at: string; html: string }
  | { kind: ToHost.NewPage; route: string; item: string | null }
  | { kind: ToHost.PageVariantsList }
  | { kind: ToHost.PageVariantNew; name: string; route: string }
  | { kind: ToHost.PageVariantUse; id: string | null }
  | { kind: ToHost.PageVariantApply; id: string }
  | { kind: ToHost.PageVariantToPage; id: string; route: string; shared: SharedChoice; dynamic?: DynamicChoice }
  | { kind: ToHost.PageVariantDiscard; id: string }
  | { kind: ToHost.PageVariantShare; id: string; shared: boolean }
  | { kind: ToHost.ProposalsList }
  | { kind: ToHost.ProposalAccept; id: string; choice?: PartChoice }
  | { kind: ToHost.ProposalDiscard; id: string }
  | { kind: ToHost.ProposalFix; id: string }
  | { kind: ToHost.ProposalUndo; id: string }
  | { kind: ToHost.ProposalPictures; id: string }
  | { kind: ToHost.ProposalParts; id: string }
  | { kind: ToHost.SwipesList }
  | { kind: ToHost.SwipesRun; card: DeckCard; decision: Settled; rid: string }
  | { kind: ToHost.SwipesRevert; card: DeckCard; decision: Settled; rid: string }
  | { kind: ToHost.InboxMark; ids: string[]; mark: InboxMark }
  | { kind: ToHost.SwipesReply; card: DeckCard; text: string; rid: string }
  | { kind: ToHost.SwipesChange; card: DeckCard }
  | { kind: ToHost.SwipesHush; agent?: string; cardKind?: CardKind; chat?: string }
  | { kind: ToHost.PhoneFile; chat: string; path: string; line?: number; rid: string }
  | { kind: ToHost.PhoneShow; chat: string; path: string; line?: number }
  | { kind: ToHost.RoutinesList; zone?: string }
  | { kind: ToHost.FeegoFaceGet }
  | { kind: ToHost.FeegoFaceSet; look: FeegoLook; chat?: string }
  | { kind: ToHost.RoutineEnable; id: string; enabled: boolean }
  | { kind: ToHost.Publish; target: DeployTarget }
  | { kind: ToHost.PublishInfo }
  | { kind: ToHost.FieldHold; at: string; hold: Hold }
  | { kind: ToHost.FreePages; turn: number }
  | { kind: ToHost.Plugin; id: number; ask: PluginAsk }
  | { kind: ToHost.PluginEnable; id: string; enabled: boolean }
  | { kind: ToHost.PluginRemove; id: string }
  | { kind: ToHost.PluginInstall; source: string }
  | { kind: ToHost.PluginNotice; plugin: string; level: NoticeLevel | PluginState; text: string }
  | { kind: ToHost.PluginApprove; id: string; hash: string }
  | { kind: ToHost.PluginDryRunDone; request: number; report: DryRunReport }
  | { kind: ToHost.PreviewReady }
  | { kind: ToHost.NoSource }
  | { kind: ToHost.PreviewStalled; cause: StartCause }
  | { kind: ToHost.PickApp; app: string; route?: string }
  | { kind: ToHost.Tags; guessed: boolean }
  | { kind: ToHost.Cursor; at: Point | null }
  | { kind: ToHost.View; at: ViewState }
  | { kind: ToHost.UsageOpen; period: UseGroup }
  | { kind: ToHost.AiList; reason?: AiListReason }
  | { kind: ToHost.AiWake; chat?: string }
  | { kind: ToHost.ImportList }
  | { kind: ToHost.ImportSession; source: ImportSource; id: string; picked: AcpId | null; request?: string }
  | { kind: ToHost.ImportText; text: string; name: string | null; origin: Origin; picked: AcpId | null; request?: string }
  | { kind: ToHost.ApprovalsList }
  | { kind: ToHost.SettingsAsk }
  | { kind: ToHost.AgentDefsList }
  | { kind: ToHost.AgentDefSave; agent: AgentDef }
  | { kind: ToHost.AgentDefRemove; slug: string }
  | { kind: ToHost.AgentsFoundList }
  | { kind: ToHost.AgentImportAdd; refs: string[] }
  | { kind: ToHost.AgentImportIgnore; refs: string[] }
  | { kind: ToHost.AgentImportRestore; refs: string[] }
  | { kind: ToHost.AgentStateSet; slug: string; state: AgentState }
  | { kind: ToHost.AgentImportAsked }
  | { kind: ToHost.AgentImportRescan }
  | { kind: ToHost.AiStart; agent: AcpId; slug?: string; request?: string; project?: string; newChat?: true }
  | { kind: ToHost.AiAdopt; agent: AcpId; request: string; items: AdoptItem[]; chat?: string }
  | { kind: ToHost.AiSwitch; agent: AcpId; chat?: string; slug?: string }
  | { kind: ToHost.Where; where: ViewContext }
  | { kind: ToHost.Seeing; seeing: Seeing }
  | { kind: ToHost.ShowResult; id: string; results: StepResult[] }
  | { kind: ToHost.Propose; agent: string; findings: Finding[]; text: string; task: TaskCard }
  | { kind: ToHost.ConnectApp; toolkit: string }
  | { kind: ToHost.AiSend; text: string; context: string | null; images: Picture[]; files?: Attached[]; chat?: string; run?: AcpId; slug?: string; request?: string; origin?: MessageOrigin; task?: TaskCard; mid?: string }
  | { kind: ToHost.AiPickImage }
  | { kind: ToHost.AiImageGet; image: ImageRef; chat?: string }
  | { kind: ToHost.AiCancel; chat?: string }
  | { kind: ToHost.AiQueueEdit; id: string; text: string; chat?: string }
  | { kind: ToHost.AiQueueRemove; id: string; chat?: string }
  | { kind: ToHost.AiUpgradeSwitch; chat?: string }
  | { kind: ToHost.DictateProbe }
  | { kind: ToHost.VoiceAccept }
  | { kind: ToHost.VoiceDecline }
  | { kind: ToHost.DictateStart }
  | { kind: ToHost.DictateStop }
  | { kind: ToHost.TalkStart }
  | { kind: ToHost.TalkStop; events: TalkEvent[] }
  | { kind: ToHost.TalkCancel }
  | { kind: ToHost.VoiceTalk; action: VoiceTalkAction }
  | { kind: ToHost.Usage; event: WebviewUsage; dims?: WebviewUsageDims }
  | { kind: ToHost.AiAnswer; id: string; optionId: string | null; chat?: string }
  | { kind: ToHost.AiMode; id: string; chat?: string }
  | { kind: ToHost.AiConfig; id: string; value: string; chat?: string }
  | { kind: ToHost.AiPolicy; policy: Policy }
  | { kind: ToHost.AiHelper; provider: string; allowed: boolean }
  | { kind: ToHost.AiCompact; target: CompactTarget; setting: CompactSetting }
  | { kind: ToHost.SkillDecide; name: string; decision: SkillDecision }
  | { kind: ToHost.AgentToolsAsk; agent: string }
  | { kind: ToHost.MemoryAsk; slug: string }
  | { kind: ToHost.MemorySave; slug: string; scope: MemoryScope; text: string; base: string }
  | { kind: ToHost.MemoryDecide; slug: string; id: string; approve: boolean }
  | { kind: ToHost.GoalsList }
  | { kind: ToHost.NeverAgainList }
  | { kind: ToHost.NeverAgainAdd; text: string; where: NeverWhere }
  | { kind: ToHost.NeverAgainRemove; id: string }
  | { kind: ToHost.AiOpen; chat: string; request?: string; have?: Have }
  | { kind: ToHost.OpenFile; file: string; line?: number; endLine?: number }
  | { kind: ToHost.FileRefs; paths: string[] }
  | { kind: ToHost.GitRefs; tokens: string[] }
  | { kind: ToHost.GitRefCard; token: string }
  | { kind: ToHost.GitRefSee; token: string; confirmed: boolean }
  | { kind: ToHost.FilesFind; query: string; request?: string }
  | { kind: ToHost.ArtifactGet; file: string }
  | { kind: ToHost.PreviewRefresh; from: string; spec: { kind: string; target: string; extra?: string } }
  | { kind: ToHost.ShowFile; file: string; how: FileShow }
  | { kind: ToHost.SaveFile; id: string; name: string; data: string; mimeType?: string }
  | { kind: ToHost.AiRename; chat: string; title: string }
  | { kind: ToHost.AiDelete; chat: string }
  | { kind: ToHost.AiArchive; chat: string; archived: boolean }
  | { kind: ToHost.AiRetry; chat?: string }
  | { kind: ToHost.AiRelease; chat: string }
  | { kind: ToHost.Viewing; chats: string[]; focused: boolean }
  | { kind: ToHost.GitRefresh }
  | { kind: ToHost.GitCommit; message: string; scope: GitScope; after: GitAfter }
  | { kind: ToHost.GitPush }
  | { kind: ToHost.ShareShow }
  | { kind: ToHost.PairShow }
  | { kind: ToHost.PairRemove; id: string }
  | { kind: ToHost.PairBrowsersOff }
  | { kind: ToHost.ClientPreview; days: number }
  | { kind: ToHost.ClientPreviewRevoke; id: string }
  | { kind: ToHost.CloudAction; action: CloudAction }
  | { kind: ToHost.GitPull }
  | { kind: ToHost.GitPullPush }
  | { kind: ToHost.GitUpdate }
  | { kind: ToHost.GitPr }
  | { kind: ToHost.GitResolvePr; agent: AcpId }
  | { kind: ToHost.GitIdentity; name: string; email: string }
  | { kind: ToHost.GitFix; agent: AcpId }
  | { kind: ToHost.GitOpen; open: boolean }
  | { kind: ToHost.GitBranches }
  | { kind: ToHost.GitSwitch; name: string }
  | { kind: ToHost.GitBranchNew; name: string }
  | { kind: ToHost.GitCheckoutCommit; sha: string }
  | { kind: ToHost.GitOpenWorktree; path: string }
  | { kind: ToHost.Trees }
  | { kind: ToHost.TreeTask; prompt: string; agent: AcpId }
  | { kind: ToHost.TreeOpen; path: string }
  | { kind: ToHost.TreeReview; base: string; path: string }
  | { kind: ToHost.TreeMerge; base: string; path: string; mode: MergeMode }
  | { kind: ToHost.TreeDiscard; path: string; force: boolean }
  | { kind: ToHost.TreeCompare; paths: string[] }
  | { kind: ToHost.TreeWarm; paths: string[] }
  | { kind: ToHost.TreePeek; branch: string }
  | { kind: ToHost.TreeUnpeek; paths: string[] }
  | { kind: ToHost.TreeScope; file: string; paths: string[] }
  | { kind: ToHost.AgentAnswer; id: number; png: string | null; text: string | null; error?: string }
  | { kind: ToHost.VisualShots; change: number; before: string | null; after: string | null }
  | { kind: ToHost.VisualGet; change: number }
  | { kind: ToHost.ReviewAsk; change: number }
  | { kind: ToHost.AgentFile; id: number; ask: AgentAsk.Read | AgentAsk.Write; file: AgentFileAsk }
  | { kind: ToHost.SwarmBegin; personas: LivePersona[] }
  | { kind: ToHost.SwarmTurn; turn: Turn }
  | { kind: ToHost.SwarmFinish; result: SwarmResult }
  | { kind: ToHost.SwarmStop }
  | { kind: ToHost.SwarmCmdDone; id: number; reply: SwarmCmdReply }
  | { kind: ToHost.PersonaSave; persona: BuyerPersona }
  | { kind: ToHost.PersonaRemove; slug: string }
  | { kind: ToHost.ReviewUpdate; id: string; patch: ReviewPatch }
  | { kind: ToHost.ReviewRemove; id: string }
  | { kind: ToHost.EmailAnswer; email: string | null }
  | { kind: ToHost.SaveKeys; vars: { key: string; value: string }[] };

export type Authored = HostMessage & { by?: Author };

export type ViewMessage =
  | { kind: ToView.WorkSaved }
  | { kind: ToView.Draft; text: string }
  | { kind: ToView.App; startNote?: string; url: string; generation?: number; project: string; styling: Styling; prefs: Prefs | null; route?: string; breakpoints: Breakpoints; themes: Theme[]; scales: Scales | null; tabRow?: TabRow }
  | { kind: ToView.Apps; apps: AppOffer[]; current: string | null }
  | { kind: ToView.Workspace; layout: Layout; projects: Project[]; hosts: Record<string, string>; current: string | null }
  | { kind: ToView.BrowserSignIn; sign: SignInView }
  | { kind: ToView.Server; state: ServerState; reason?: string; problem?: StartProblem; info?: ServerInfo; reach?: ServerReach }
  | { kind: ToView.Logs; lines: LogLine[]; mode: LogsMode }
  | { kind: ToView.Presence; presence: AppPresence; line: string | null }
  | { kind: ToView.Settings; values: Settings; facts: ReportFacts; shell: AppShell }
  | { kind: ToView.RevertNeeds; id: number; count: number; shown: LaterEdit[]; more: number }
  | { kind: ToView.History; changes: ChangeRow[]; canUndo: boolean; canRedo: boolean }
  | { kind: ToView.Session; view: SessionView }
  | { kind: ToView.EditDestination; view: EditView }
  | { kind: ToView.EditAsk; id: number; confirm: EditConfirm }
  | { kind: ToView.Status; text: string }
  | { kind: ToView.Design; items: DesignItem[] }
  | { kind: ToView.Ignored; entries: Ignored[] }
  | ({ kind: ToView.Drift } & DriftView)
  | ({ kind: ToView.TextDrift } & TextDriftView)
  | ({ kind: ToView.ScaleDrift } & DriftView)
  | { kind: ToView.Buttons; report: ButtonReport }
  | { kind: ToView.Typography; rows: TypeRow[] }
  | { kind: ToView.Visual; change: number; before: string | null; after: string | null }
  | { kind: ToView.Edited; ok: boolean; unchanged?: boolean; change?: number; fromHistory?: boolean; reason?: string; written?: string; at?: Source; saved?: Source; note?: string; select?: Source; selectInstance?: number; inject?: Record<string, string> }
  | { kind: ToView.Change; row: string; value: string }
  | { kind: ToView.Pick; id: number; x: number; y: number }
  | { kind: ToView.IconResults; id: number; library: string | null; hits: IconHit[]; error?: string }
  | { kind: ToView.IconPreview; name: string; svg: string | null }
  | { kind: ToView.Account; state: AccountState; email?: string; userId?: string; visitor?: { role: VisitorRole; kind: VisitorKind; url: string; host?: string } }
  | { kind: ToView.Teams; teams: Team[]; manageUrl: string | null }
  | { kind: ToView.Github; menu: GithubMenu }
  | { kind: ToView.Carry; view: CarryView }
  | { kind: ToView.CloudNewer; view: CloudNewerView | null }
  | { kind: ToView.Figma; view: FigmaView }
  | { kind: ToView.Designs; answer: DesignsAnswer }
  | { kind: ToView.Penpot; view: PenpotView }
  | { kind: ToView.DesignHandoff; handoff: DesignHandoff }
  | { kind: ToView.DesignFiles; files: string[] }
  | { kind: ToView.DesignAsk; id: number; replaced: Replacement[] }
  | { kind: ToView.ConnectedApps; view: AppsView }
  | { kind: ToView.Profile; profile: ProfileView | null }
  | { kind: ToView.TeamInvited; results: InviteResult[] }
  | { kind: ToView.Welcome; welcome: Welcome; for?: string }
  | { kind: ToView.StarPrompt; allowed: boolean }
  | { kind: ToView.Support; done: SupportItem[] }
  | { kind: ToView.Agents; found: AgentId[] }
  | { kind: ToView.SkillHint; command: string }
  | { kind: ToView.TelemetryNotice; text: string }
  | { kind: ToView.ImageSaved; url: string }
  | { kind: ToView.ProjectImages; urls: string[]; previews: Record<string, string> }
  | { kind: ToView.Wiring; at: string; instance?: number; wiring: Wiring }
  | { kind: ToView.Classes; view: ClassesView }
  | { kind: ToView.Motion; model: MotionModel }
  | { kind: ToView.Flows; flows: LoadedFlow[]; layout: FlowLayout; swarm: string | null; account: { email: string; password: string } | null }
  | { kind: ToView.FlowMap; map: FlowMapData }
  | { kind: ToView.Checkpoints; checkpoints: CheckpointRow[]; entries: ChangeEntryRow[]; possible: boolean; say: string | null }
  | { kind: ToView.TitleUpdated; id: string; title: string; line: string | null }
  | { kind: ToView.CheckpointBack; ok: boolean; text: string; undo: string | null }
  | { kind: ToView.ChangeUndone; id: string; ok: boolean; text: string }
  | { kind: ToView.FlowsCache; entries: CachedSnap[] }
  | { kind: ToView.FlowsCacheStale; keys: string[] }
  | { kind: ToView.BoardViews; board: string; entries: ViewEntry[] }
  | ({ kind: ToView.Externals } & ExternalSync)
  | { kind: ToView.ExternalOffers; offers: ExternalOffer[] }
  | { kind: ToView.Comments; enabled: boolean; comments: CloudComment[]; review?: CloudRevisions; error?: string }
  | { kind: ToView.FieldHolds; held: string[] }
  | { kind: ToView.Publish; targets: TargetFacts[]; running: DeployTarget | null; failed: DeployFailure | null }
  | { kind: ToView.Pair; state: PhoneState; link?: string; phones: PhoneRow[]; joined?: PhoneRow }
  | { kind: ToView.Share; state: ShareState; available: boolean; name: string; visibility: ShareVisibility; orgSharing: boolean; linkSharing: boolean; teamUrl: string; upgradeUrl: string; url?: string; expiresAt?: string; visitors: Present[]; notice: boolean; error?: string; cloudProject?: string }
  | { kind: ToView.Library; items: LibraryEntry[] }
  | { kind: ToView.ContentState; state: ContentState }
  | { kind: ToView.InvitePrepared; state: Prepared | null; problem?: ProblemView }
  | { kind: ToView.InviteAccountState; account: Account }
  | { kind: ToView.InviteStep; report: StepReport }
  | { kind: ToView.InviteDone; studio: string | null }
  | { kind: ToView.HandoffFacts; facts: HandoffFacts }
  | { kind: ToView.ContentSaved; id: string; ok: boolean; reason?: string; note?: string }
  | { kind: ToView.DataList; views: DataSummary[] }
  | { kind: ToView.DataResult; result: DataResult }
  | { kind: ToView.DashboardList; dashboards: DashboardRow[] }
  | { kind: ToView.NavState; nav: Nav; ignored: NavIgnored[]; problem?: string }
  | { kind: ToView.DashboardResult; result: DashboardResult }
  | { kind: ToView.ViewEdited; id: string; edit: ViewEdit; ok: boolean; problem?: string; removed?: Record<string, unknown> }
  | { kind: ToView.ViewVersionList; id: string; versions: ViewVersion[] }
  | { kind: ToView.ViewGone; id: string }
  | { kind: ToView.ActionPreview; token: string; id: string; block: number; label: string; target: string; payload: unknown; enabled: boolean; muteFn?: string }
  | { kind: ToView.ActionDone; id: string; block: number; ok: boolean; message: string }
  | { kind: ToView.DataWritten; id: string; key: Cell; column: string; ok: boolean; reason?: string; audience: Audience }
  | { kind: ToView.ContentProbed; id: number; probe: Probe }
  | { kind: ToView.ExternalShot; id: number; shot: ExternalShot }
  | { kind: ToView.Locales; info: LocaleInfo | null }
  | { kind: ToView.Translations; table: TranslationTable }
  | { kind: ToView.Seo; route: string; seo: Seo | null }
  | { kind: ToView.SeoImage; src: string }
  | { kind: ToView.FormMessages; items: FormMessage[] }
  | { kind: ToView.AuditPaths; paths: string[] }
  | ({ kind: ToView.DesignFindings; scope: AuditScope; by?: string; route?: string } & DesignAuditResult)
  | { kind: ToView.Collections; collections: CollectionView[] }
  | ({ kind: ToView.EntryReply; id: number } & EntryReply)
  | ({ kind: ToView.BoardsReply; id: number } & BoardReply)
  | { kind: ToView.BoardsChanged }
  | { kind: ToView.BoardOpen; board: string; item: string | null }
  | { kind: ToView.Routes; routes: PageRoute[] }
  | { kind: ToView.Components; components: ComponentRow[] }
  | { kind: ToView.ComponentExamples; file: string; name: string; examples: ComponentExample[] }
  | { kind: ToView.ComponentPreviews; previews: CachedPreview[] }
  | { kind: ToView.FilesChanged; files: string[] }
  | { kind: ToView.Notices; notices: Notices; updateHow: string | null }
  | { kind: ToView.SettingsBackups; snapshots: SettingsSnapshot[]; unsafe: boolean }
  | { kind: ToView.Plugin; id: number; result: PluginResult }
  | { kind: ToView.ClientPreview; preview?: ClientPreview; error?: string; notices?: string[] }
  | { kind: ToView.Plugins; catalog: Catalog; canInstall: boolean }
  | { kind: ToView.PluginDryRun; request: number; manifest: Manifest; code: string }
  | { kind: ToView.Reload }
  | { kind: ToView.PageReady; route: string }
  | { kind: ToView.PageCreated; route: string }
  | { kind: ToView.PageVariants; view: VariantsView; refused?: string }
  | { kind: ToView.Proposals; proposals: ProposalRecord[]; refused?: string; overview?: ProposalOverview }
  | { kind: ToView.ProposalPicture; id: string; side: PictureSide; png?: string; reason?: string }
  | { kind: ToView.ProposalParts; id: string; parts?: ProposalParts; reason?: string }
  | { kind: ToView.Swipes; cards: DeckCard[]; marks?: InboxMarks }
  | { kind: ToView.SwipesOutcome; rid: string; ok: boolean; reason?: string }
  | { kind: ToView.SwipesChange; card: DeckCard }
  | { kind: ToView.FeegoFace; look: FeegoLook }
  | ({ kind: ToView.PhoneFileData } & PhoneFileReply)
  | { kind: ToView.Routines; routines: RoutineRow[]; problems?: RoutineProblem[]; note?: string }
  | { kind: ToView.Impact; id: number; impact: Impact }
  | { kind: ToView.Preview; ask: EditAsk; reason: string; files: DiffFile[]; by?: Author }
  | { kind: ToView.UsageProps; component: string; values: Record<string, Json>; dynamic: string[]; spread: boolean }
  | { kind: ToView.Variants; usage: string; axes: VariantAxis[]; editAt: Source | null; values: Record<string, string>; dynamic: string[]; spread: boolean }
  | { kind: ToView.MotionProps; at: string; framer: FramerMotion | null }
  | { kind: ToView.PropsPreview; ask: ApplyAsk; reason: string; files: DiffFile[]; by?: Author }
  | { kind: ToView.Peers; peers: Present[] }
  | { kind: ToView.AgentPresence; agents: AgentPresent[] }
  | { kind: ToView.CloudState; state: CloudState }
  | { kind: ToView.AiAgents; agents: AcpAgent[]; compact?: CompactSettings }
  | { kind: ToView.AiCredits; credits: AiCredits | null }
  | { kind: ToView.Usage; report: Partial<UsageReport> }
  | { kind: ToView.AgentDefs; agents: AgentDef[] }
  | { kind: ToView.AgentsFound; found: FoundView[]; ignored: FoundView[]; asked: boolean }
  | { kind: ToView.AgentPoint; point: AgentPoint }
  | { kind: ToView.Show; request: ShowRequest }
  | { kind: ToView.AgentStep; entry: AgentEntry }
  | { kind: ToView.CloudWork; act: CloudAct; work: CloudWork | null; for?: string }
  | { kind: ToView.StillThere; seconds: number | null; because?: 'idle' | 'cap' }
  | { kind: ToView.AgentPause; paused: boolean }
  | { kind: ToView.Talk; state: TalkState; detail?: string }
  | { kind: ToView.TalkDone; id: string; text: string }
  | { kind: ToView.VoiceTalk; state: VoiceTalkState; level?: number; text?: string; notice?: string }
  | { kind: ToView.VoiceTurn; text: string; how: TurnHow }
  | { kind: ToView.Partial; text: string }
  | { kind: ToView.VoiceOffer; downloads: VoiceDownload[] }
  | { kind: ToView.Dictation; state: DictationState; text?: string; final?: boolean; level?: number; notice?: string; percent?: number }
  | { kind: ToView.AiState; state: AiState; agent?: AcpId; chat?: string; images?: boolean }
  | { kind: ToView.AiEvent; event: AgentEvent; chat?: string; agent?: AcpId; local?: true }
  | { kind: ToView.AiChange; chat: string; epoch: string; change: Change<Item> }
  | { kind: ToView.AiQueue; queue: QueuedView[]; chat?: string }
  | { kind: ToView.AiUpgrade; upgrade: Upgrade; chat?: string }
  | { kind: ToView.AiPolicy; policy: Policy }
  | { kind: ToView.FileRefs; resolved: Record<string, string | null> }
  | { kind: ToView.GitRefs; found: Record<string, RefFact | null> }
  | { kind: ToView.GitRefCard; token: string; card: RefCard | null }
  | { kind: ToView.GitRefSee; see: RefSee }
  | { kind: ToView.FilesFound; request: string | null; files: string[] }
  | { kind: ToView.MessageRefused; of: string; reason: string; chat?: string; cid?: string }
  | { kind: ToView.PreviewFresh; from: string; path: string | null }
  | { kind: ToView.ArtifactData; file: string; artifact: { mimeType: string; data: string } | null }
  | { kind: ToView.FileSaved; id: string; ok: boolean; file?: string; cancelled?: boolean; reason?: string }
  | { kind: ToView.SkillProposals; skills: ProposedSkill[] }
  | { kind: ToView.AgentTools; tools: AgentTools }
  | { kind: ToView.Memory; memory: MemoryView }
  | { kind: ToView.NeverAgain; entries: NeverEntry[] }
  | { kind: ToView.Goals; goals: Goal[] }
  | { kind: ToView.Located; route?: string; viewport?: number; selector?: string }
  | { kind: ToView.ChangeSpot; file: string; line: number | null }
  | { kind: ToView.Patch; at: string; css?: Record<string, string>; text?: string; state?: ElementState; route?: string }
  | { kind: ToView.Undone; redo: boolean; label: string; project?: string; route?: string; viewport?: number; selector?: string }
  | { kind: ToView.AiImagePicked; name: string; data: string; for?: string }
  | ({ kind: ToView.AiImageData; data: string; chat?: string } & ImageRef)
  | { kind: ToView.AiImageMissing; hash: string; for?: string }
  | { kind: ToView.AgentRuns; runs: RunView[] }
  | { kind: ToView.Subagents; subagents: SubagentView[]; commands?: CommandView[] }
  | { kind: ToView.Awake; machine: string | null }
  | { kind: ToView.AgentEntered; entered: Entered | null }
  | { kind: ToView.TreeSwitch; state: TreeSwitch }
  | { kind: ToView.AiChats; chats: ChatRow[]; active: string | null; draft?: ChatRow }
  | { kind: ToView.ImportSessions; rows: SessionRow[] }
  | { kind: ToView.ImportResult; error: string | null }
  | { kind: ToView.Approvals; approvals: ApprovalRow[] }
  | { kind: ToView.Alert; alert: Alert }
  | { kind: ToView.AlertClear; chat: string }
  | { kind: ToView.ShowChat; chat: string; ask?: string }
  | { kind: ToView.AgentAsk; id: number; ask: AgentAsk; selection: boolean; file?: AgentFileAsk; selectors?: string[]; canvas?: CanvasShotAsk; flow?: string }
  | { kind: ToView.AgentFile; id: number; text: string | null; error: string | null }
  | { kind: ToView.SwarmAct; persona: string; action: SwarmAction }
  | { kind: ToView.SwarmCmd; id: number; cmd: SwarmCmd }
  | { kind: ToView.Personas; personas: BuyerPersona[]; unreadable: UnreadablePersona[] }
  | { kind: ToView.Reviews; notes: ReviewNote[] }
  | { kind: ToView.RemoteWrite; path: string; agent: string }
  | { kind: ToView.KeysSaved; ok: boolean; reason?: string }
  | { kind: ToView.Adapters; rows: AdapterRow[] }
  | { kind: ToView.Version; version: AgentVersion | null }
  | { kind: ToView.Git; view: GitView }
  | { kind: ToView.GitResult; action: GitAction; ok: boolean; text: string; fix: GitFix }
  | { kind: ToView.GitBranches; view: BranchView }
  | { kind: ToView.GitBranchResult; outcome: BranchOutcome; text: string }
  | { kind: ToView.Trees; view: TreesView }
  | { kind: ToView.TreeResult; outcome: BranchOutcome; text: string; path?: string }
  | { kind: ToView.TreeReview; review: TreeReview }
  | { kind: ToView.TreePreview; previews: TreePreview[] }
  | { kind: ToView.TreeActivity; activity: TreeActivity }
  | { kind: ToView.TreePeeked; peeked: TreePeeked }
  | { kind: ToView.TreeScoped; file: string; scopes: Record<string, string[]> }
  | { kind: ToView.GitPr; view: PrView }
  | { kind: ToView.AiChat; chat: string | null; request?: string; agent?: AcpId; author?: string; state: AiState; items: Item[]; modes: ModeView[]; mode: string | null; configs: ConfigView[]; images?: boolean; usage?: ChatUsage | null; queue?: QueuedView[]; upgrade?: Upgrade; refused?: string; epoch?: string; seq?: number; changes?: Change<Item>[]; elsewhere?: true };

export const INSPECT = 'feega:inspect';
export const INSPECT_RESULT = 'feega:inspect:result';
export const PREVIEW = 'feega:preview';
export const PREVIEW_CLEAR = 'feega:preview:clear';
export const PREVIEW_CLEAR_ALL = 'feega:preview:clear-all';
export const PREVIEW_SETTLE = 'feega:preview:settle';
export const PREVIEW_SETTLED = 'feega:preview:settled';
export const LOCATION = 'feega:location';
export const OPEN_EXTERNAL = 'feega:open-external';
export const EXTERNAL_LINK = 'feega:external-link';
export const LINKS = 'feega:links';
export const CHECK = 'feega:check';
export const CHECKED = 'feega:checked';
export const CHECK_LINKS = 'feega:check-links';
export const LINKS_CHECKED = 'feega:links-checked';
export const RECORD = 'feega:record';
export const STEP = 'feega:step';
export const STEP_QUIET = 'feega:step:quiet';
export const REPLAY = 'feega:replay';
export const REPLAYED = 'feega:replayed';
export const OPEN_PATH = 'feega:open-path';
export const PATH_OPENED = 'feega:path-opened';
export const HOLD_RELEASE = 'feega:hold-release';
export const LOGIN = 'feega:login';
export const LOGGED_IN = 'feega:logged-in';
export const KEY = 'feega:key';
export const BRIDGE_READY = 'feega:source-map:ready';
export const MODE = 'feega:mode';
export const HIDE = 'feega:hide';
export const CAPTURE = 'feega:capture';
export const CAPTURED = 'feega:captured';
export const PALETTE = 'feega:palette';
export const PALETTE_RESULT = 'feega:palette:result';
export const HEAD = 'feega:head';
export const HEAD_RESULT = 'feega:head:result';
export const TREE = 'feega:tree';
export const TREE_RESULT = 'feega:tree:result';
export const TREE_PATCH = 'feega:tree:patch';

export type Seen = { display: string; visibility: string; width: number; height: number; ariaHidden: boolean; text: string; src?: string };
export enum RowState {
  Loading = 'loading',
  Failed = 'failed'
}

export type LayerNode = { seen?: Seen; state?: RowState; note?: string; name: string; tag: string; display: string; direction: string; position: string; source: Source | null; guessed?: boolean; component: boolean; count: number; instance: number; children: LayerNode[]; renameId?: string; retryId?: string };
export const SCROLL = 'feega:scroll';
export const SCROLLED = 'feega:scrolled';
export const SCROLL_SYNC = 'feega:scroll-sync';
export const SCROLL_TO = 'feega:scroll-to';
export const SCROLL_AT = 'feega:scroll-at';
export const SCROLL_KEY = 'feega:scroll-key';
export const INPUT = 'feega:input';
export const INPUT_ON = 'feega:input:on';
export const INPUT_EVENT = 'feega:input:event';
export const REVEAL = 'feega:reveal';
export const FOCUS = 'feega:focus';
export const FOCUSED = 'feega:focused';
export const FOCUS_CANVAS = 'feega:focus-canvas';
export const FOCUS_ZOOM = 'feega:focus-zoom';
export const FOCUS_ZOOMED = 'feega:focus-zoomed';
export const MOUNT_STATUS = 'feega:mount:status';
export const MOUNT_PROPS = 'feega:mount:props';
export const TEXT_EDIT = 'feega:text:edit';
export const SET_COOKIE = 'feega:cookie:set';
export const PAGE_STATE = 'feega:page-state';
export const BRANCHES = 'feega:branches';
export const BRANCHED = 'feega:branched';
export const TEXT_DONE = 'feega:text:done';
export const TEXT_CANCEL = 'feega:text:cancel';
export const TEXT_RESTORE = 'feega:text:restore';
export const TEXT_END = 'feega:text:end';
export const TEXT_SLASH = 'feega:text:slash';
export const TEXT_REMOVE = 'feega:text:remove';
export const TRACK = 'feega:track';
export const TRACKED = 'feega:tracked';
export const MARK = 'feega:mark';
export const LEAVE = 'feega:leave';
export const FORCE = 'feega:force';
export const FREEZE = 'feega:freeze';
export const THAW = 'feega:thaw';
export const HOLD = 'feega:page-hold';
export const ROOM = 'feega:room';
export const REST = 'feega:rest';
export const NAVIGATE = 'feega:navigate';
export const NAVIGATED = 'feega:navigated';
export const PREFETCH = 'feega:prefetch';
export const PAINTED = 'feega:painted';
export const PAGE_HEIGHT = 'feega:height';
export const HEIGHT_ASK = 'feega:height-ask';
export const THEME = 'feega:theme';
export const TOKEN = 'feega:token';
export const TOKEN_SETTLE = 'feega:token:settle';
export const MOTION_READ = 'feega:motion:read';
export const MOTION_STATE = 'feega:motion:state';
export const MOTION_SEEK = 'feega:motion:seek';
export const MOTION_PLAY = 'feega:motion:play';
export const MOTION_REPLAY = 'feega:motion:replay';
export const MOTION_CATCH = 'feega:motion:catch';
export const MOTION_HOVER = 'feega:motion:hover';
export const MOTION_EASE = 'feega:motion:ease';

export type LiveStop = { offset: number; props: Record<string, string> };

export type LiveAnimation = { id: string; source: string | null; classes: string; kind: 'animation' | 'transition'; name: string; duration: number; delay: number; iterations: number; easing: string; stops: LiveStop[] };

export type MotionState = { animations: LiveAnimation[]; time: number; playing: boolean };

export enum Slot {
  Selected = 'selected',
  Hovered = 'hovered'
}

export const SOCKET_PATH = EDITOR_SOCKET_PATH;

export const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\]):\d+$/;
