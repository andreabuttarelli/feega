import { spoilTurns, turnsImported, turnsRewrote, type HostWrite } from './ai/turn-changes';
import { clearPlansIfOff, filePlanOwnerStore, hasProgram, systemRun } from './ai/plan-login';
import { spotOf } from './change-spot';
import { readRolesCache, rolesCacheFile, writeRolesBlock, writeRolesCache } from './design-roles-file';
import { PhoneState, type PhoneView } from './phone-port';
import { publish, publishInfo } from './deploy/publish';
import { heldOf, holdField } from './content/field-locks';
import { flowsHost } from './flows-host';
import { flowMapHost } from './flow-map-host';
import { checkpointHost } from './checkpoints/checkpoint-host';
import { Reason as CheckpointReason } from './checkpoints/snapshot';
import { TITLE_CLOSING, turnTitles } from './checkpoints/turn-title';
import { langOf } from './checkpoints/language';
import { loadFlows } from './flow-files';
import { browserTargets, externalShot } from './external-shot';
import { bundledLauncher } from './bundled-launcher';
import { draftOf, withDraft, workOf } from '../webview/home/work-memory';
import { replayVia } from './flow-agent';
import { Place as OpPlace } from '@feega/plugin-api/protocol';
import { redactorOf } from './redact';
import { randomUUID } from 'node:crypto';
import { hostname } from 'node:os';
import { existsSync } from 'node:fs';
import { access, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import type { CanvasShotAsk, CanvasShotReply } from '../agents/canvas-shot';
import { presentSteps } from './local-bridge/present';
import { previewDirOf, savePreview } from './preview-store';
import { stepOf, type PreviewSpec } from '../agents/preview';
import { basename, dirname, isAbsolute, join, posix, relative, resolve } from 'node:path';
import { Framework, appsIn } from '@feega/dev-run/run-plan';
import { FetchOutcome, GIT_MISSING, gitPanel, type GitRun } from './git-panel';
import { SwitchPhase, switching } from './tree-switch';
import { prConflicts } from './pr-conflicts';
import { remoteWatch } from './remote-watch';
import { branchHost } from './branches/branch-host';
import { branchVersion } from './branches/branch-version';
import { branchFolder, branchVisit, canon } from './branches/branch-visit';
import { gitBranches } from './branches/git-branches';
import { agencyContent } from './content/agency-content';
import { formMessagesIn } from './content/form-messages';
import { localeInfo, translationTable } from './content/translations';
import { seoRead } from './content/seo';
import { auditedPaths } from '../audit';
import { collectionsHost } from './collections/collections-host';
import { answer as answerBoards } from '../../../packages/boards/src/files';
import { BOARDS_DIR } from '../../../packages/boards/src/model';
import { fromBoardItem } from './item-edit';
import { boardsOf, pagesFacts, rootPageOf } from './figma-facts';

const BOARD_SETTLE_MS = 1200;
const HOME_PROBE_GRACE_MS = 300;
import { WRITING_OPS } from '../../../packages/md-collections/src/types';
import { MediaAttribute } from './content/agency-types';
import { contentHost } from './content/content-host';
import { teamMode } from './content/team-mode';
import { dataHost } from './data/data-host';
import { mcpPort } from './data/mcp-port';
import { connectSdk } from './data/mcp-sdk';
import { realRemoteHttp } from './data/real-http';
import { storedGate } from './data/stored-gate';
import { storedFnGate, type FnEntries } from './data/fn-gate';
import { loadMcp } from './ai/mcp/mcp-sources';
import { navHost } from './nav/nav-host';
import { audienceOf } from './content/content-role';
import { realPg } from './data/pg-port';
import { storedSecretGate, type SecretEntries } from './data/secret-gate';
import { realHttp } from './data/source-http';
import { fetchPublic } from './net/public-fetch';
import { AddKind, type AddPlace } from '@feega/live-edit/add-node';
import { inside, liveAtOf, reader } from '@feega/live-edit/live-ask';
import { boardSources } from './board-sources';
import { UNTRACKED_ELEMENT } from '@feega/live-edit/refusal';
import { MATCHED_BY_TEXT } from './guess-refusal';
import { contained, realInside } from './share/contained-files';
import { readProps } from '@feega/live-edit/read-props';
import { readVariants } from '@feega/live-edit/read-variants';
import { LiveProp } from '@feega/live-edit/live-fields';
import { StructureOp } from '@feega/live-edit/structure';
import type { SupportItem } from '../support';
import { starPromptAllowed } from './star-prompt';
import { EDITOR_NOTICE, NoticeSurface, noticeOnce } from './telemetry-notice';
import { ShowSource, type Seeing, type StepResult, type Who } from '../agents/show-steps';

const SHOW_ANSWER_MS = 12000;
import { AiState, AccountState, Browser, AgentAsk, Approver, BranchOutcome, FileShow, OpensIn, Gate, ImpactKind, LogsMode, OnboardingStep, PreviewState, ServerAction, SignInProvider, ServerState, Styling, ToHost, ToView, VoiceTalkAction, WebviewUsage, MessageOrigin, type Author, type Authored, type Sender, type TaskCard, type Blast, type ChangeRow, type TextChange, type Look, type FileDiff, type Impact, type EditAsk, type ApplyAsk, type ImpactAsk, type ReadAsk, type HostMessage, type Pick, type Prefs, type ViewMessage, type ViewContext } from '../messages';
import { AgentEventKind } from './ai/agent-session';
import { LayoutChoice, SettingKey, StylingChoice } from '../settings';
import { SignInEnd, signIn } from './sign-in';
import { findFiles } from './find-files';
import { cameFromPhone, phoneScopeLimit } from './phone/phone-scope';
import type { AppFilter } from './apps-view';
import { addPlugin } from './add-plugin';
import { currentIcon } from './icon-current';
import { mcpIcon, searchIcons } from './icon-search';
import { previewQueue } from './icon-previews';
import { appOfSource, firstStampedFile, urlOf } from './attach-url';
import { serverInfo } from './server-info';
import { logBuffer, LogStream } from './dev-log';
import { AppPresence } from '../app-presence';
import { appArrival } from './app-arrival';
import { folderServer } from './folder-server';
import { bringBoards, isPlainFolder } from './plain-folder';
import { startRouteOf, statusOf, type StartRoute } from './start-route';
import { Attach, LAUNCHER_DIR, Launch, StartCause, attachDev, factsOf, listening, servesFiles, startDev, startDevNow, type Refused, type Running } from './dev-server';
import { treesHost } from './parallel/trees-host';
import { gitRefs } from './git-refs/git-refs';
import { previews } from './parallel/previews';
import { portAllocator } from './parallel/ports';
import { bindable, fileOrigins, originPorts } from './preview-origin';
import { PageBridge, useOriginPorts } from './dev-proxy';
import { pageVariants, variantsSupported } from './page-variants';
import { listVariants } from '../../../packages/source-map/src/variants-store';
import { proposalInbox } from './proposals/inbox';
import type { PartChoice } from './proposals/parts';
import { PROPOSALS_DIR, listProposals } from './proposals/proposal-store';
import { SIGNALS_DIR } from './signals/signal-store';
import { ghHost } from './agent-runs/gh-host';
import { gitEditTrees } from './edit-destination/git-edit-trees';
import { reviewNote } from './proposals/review-note';
import { watchUnder } from './variants-watch';
import { isSavedPicture } from '../../../packages/boards/src/saved-picture';
import { Reason } from './settings-safe/settings-backup';
import { settingsGuard, type SettingsGuard } from './settings-safe/settings-guard';
import { settingsUntracked } from './settings-safe/settings-tracking';
import { runnerOf } from './git-runner';
import { scan } from './signals/scan';
import { chatProposals } from './proposals/chat-route';
import { overviewOf } from './proposals/overview';
import { fileBook } from './ask-first/book';
import type { InboxPost, InboxReply } from './local-bridge/inbox-routes';
import { inboxMarks } from './swipes/inbox-marks';
import { NOTES_DIR, noteStore } from './swipes/notes';
import { gmailDelivery, outbox as outboxOf, App as OutboxApp } from './swipes/outbox';
import { swipesSession } from './swipes/session';
import { Decision, type DeckCard } from '../../../packages/swipe-model/src';
import { faceStore } from './faces/face-store';
import { lookForChat, nameOf as chatName, parseFeego } from '../../../packages/faces/src';
import { sourceStamp } from './source-stamp';
import { versioned } from './versioned';
import { factsMemo, projectFacts } from './signals/signal-facts';
import { auditRecorded, recordAnalytics, replayRecorded } from './signals/record-sources';
import { routineHost } from './routines/host';
import { rowOf } from './routines/rows';
import { eventNamesOf } from './routines/trigger-words';
import { ROUTINES_DIR } from './routines/store';
import { approveWake, wakePorts } from './wake/wake-host';
import { askHost } from './ask-first/ask-host';
import { fixesOffer, panelSend } from './ask-first/panel';
import { externalOffers } from './external-offers';
import { externalPages } from './external-pages';
import { externalFront } from './external-front';
import { variantPreviews } from './variant-proxy';
import type { DynamicChoice, SharedChoice } from './variant-choice';
import { RestartWatch, Signal, Step } from './restart-watch';
import { refusedReason, shownFor, watchServer } from './server-watch';
import { problemIn, type StartProblem } from './start-problem';
import { siteNode } from './own-node';
import { revival } from './revival';
import { commentsHost } from './comments';
import { appendDesignRule } from './design-rule';
import { agentLog } from './share/agent-log';
import { hostAnswers } from './share/host-answers';
import { onOauthReady } from './oauth-return';
import { searchProject } from './share/project-search';
import { Access, protectedPath } from '../../../packages/share-protocol/src/file-path';
import { AskKind, Asker } from '../../../packages/share-protocol/src/ask';
import { appStateOf } from './share/page-answers';
import { SignedIn, shareSession } from './share/share-session';
import { shareActionOf } from './share/p2p/transport';
import { copyImage, listImages, previewImage, previewsOf } from './image-copy';
import { propsBridge } from './prop-bridge';
import { viewOf } from './design-view';
import { driftHost } from './drift-host';
import { designCheck } from './design-check';
import { driftExceptions } from './design-config';
import { ignoredProblems } from './ignored-config';
import { sessions, type Saved } from './git-session/sessions';
import { agentEntry } from './agent-runs/entry';
import { detachedHost } from './agent-runs/detached/host';
import { KeepRunning, keepRunningOf } from './agent-runs/detached/keep-running';
import { fileStorage, hasPairedPhone, phoneBookPath } from './phone/device-book';
import { desktopProjects } from './phone/elsewhere';
import { desktopSelected } from './home/recents';
import { CLOUD_FREE_NOTE, FREE_NOTE, freeFolder, makeFreeFolder } from './ai/free-folder';
import { otherProjects } from './ai/other-projects';
import { machineNameOf } from './awake/machine-name';
import { systemKeeper } from './awake/system-keeper';
import { TurnSource, turnSources } from './awake/turn-sources';
import { fileRunStore, savedProjects } from './agent-runs/run-store';
import { RunStatus, type RunView } from './agent-runs/run-view';
import { agentEdit } from './edit-destination/agent-edit';
import { removeStaleTemps } from './stale-temps';
import { editDestination, type Saved as SavedDestination } from './edit-destination/controller';
import { userAsk } from './edit-destination/user-ask';
import { DEFAULT_DESTINATION, EditOutcome, type EditReply, isDestination } from './edit-destination/destination';
import { appliedText } from './git-session/view';
import { Direction, nextOf, noteOf, type Reach } from './history-order';
import { lookOf, patchOf } from './look';
import { Commit, fileEdits, type Change, type Snapshot, type Written } from './file-edits';
import { editQueue } from './edit-queue';
import { classOf, classesAt, classIndex, knownNames, plainUses } from './classes';
import { classImpactOf, holdReason, impactOf } from './impact';
import { usageIndex } from './usages';
import { fsWatch } from './file-watch';
import { diffOf } from './diff-preview';
import { reviewOf } from './change-diff';
import { captureRegistry, diskShotStore } from './visual/capture-registry';
import { reviewHost } from './visual/review-host';
import { blastOf, tokenImpactOf } from './blast';
import { keptServers, type KeptServers } from './kept-servers';
import { detectWorkspace } from './workspace';
import { Layout, type Workspace } from './workspace-model';
import { forget, remember, type Memo } from './orphans';
import { ProjectChoice, Stored, type Platform } from './platform';
import { stylingOf } from './styling';
import { shellOf } from '../app-shell';
import { textStyleOf } from './text-style';
import { breakpointsOf } from './breakpoints';
import { scalesOf } from './scales';
import { themesOf } from './themes';
import { MCP_COMMAND } from '../webview/onboarding-slides';
import { projectMetaOf } from './project-meta';
import { nodeProjectPorts } from './project-ports';
import { EditKind, UsageKind, usageSession, type EditDetails } from './usage';
import { runContextOf } from './run-context';
import { acpAgents, billingOf, AcpId } from './ai/acp-agents';
import { helperAllowed } from './ai/helper-choice';
import { allows, Reach as AgentReach } from '../agents/agent-state';
import { codexListed } from './ai/listed-models';
import { aiUsage } from './ai/ai-usage';
import type { TurnEntry } from './ai/turn-log';
import { viewBlock } from './ai/view-block';
import { breakpointOf, editCategoryOf, fileExtOf, identifierOf, linesOf, propCategoryOf, stateOf, targetOf, webviewDimsOf } from './usage-dims';
import { editKindOf, editsElement } from './edit-kind';
import { editJournal } from './edit-journal';
import { editIdOf, editNameOf, untracked, type Tracked } from '../edit-receipts';
import { selectionSync } from './selection-sync';
import { filesIn, wiringOf } from './wiring';
import { INCLUDED_IN_CLOUD, entriesOf, insertAskOf } from './library';
import { newPage, type ProParts } from './new-page';
import { PRICING_URL, ProRefusal, SEE_PRICING, SIGN_IN, SIGN_IN_FOR_PRO, proItemFor } from './pro-insert';
import { pluginCalls } from './plugin-calls';
import { dryRunLink, pluginsSession } from './plugins-session';
import { dependenciesOf, offerInstall } from './install-offer';
import { revertPlan } from './revert-plan';
import { Recovery, devCommandOf, friendlyReason, recoveryOf } from './first-run';
import { appSwitch, plannedRoot } from './app-root';
import type { Attached } from '../attachments';
import type { Picture } from './ai/agent-session';
import { NO_APP_NOTE } from './ai/no-app-note';
import { phoneTip } from './ai/phone-tip';
import { artifactFile, referencedFile } from './artifact-files';
import { phoneFile, showable } from './phone/phone-file';
import { namedInChat } from './phone/phone-named';
import { shrinkPicture } from './phone/phone-shrink';
import { projectFile } from './file-refs';
import { appOffers } from './app-offers';
import { runStatus } from './ai/login-billing';
import { fileProbes } from './ai/helper-models';
import { InstallPolicy, installPolicyOf } from './install-policy';
import { agentWarm } from './agent-runs/warm';
import type { TreeSwitch } from './tree-switch';
import { HintSurface, SKILL_COMMAND, hintDue, installedAfterHint } from './skill-hint';
import { install } from './dev-server';
import { terminalLine } from '../source-missing';
import { SUPPORT_ITEMS } from '../support';
import { adapters, npmBundledCli, npmVersions, primeOwnClis, runNpm } from './ai/adapters';
import { smokeTest } from './ai/adapter-smoke';
import { aiChat, StartKind, type ChatRecord, type RoleStart } from './ai/ai-chat';
import { costStore } from './usage/cost-ledger';
import { usageDesk, UsageScope } from './usage/usage-desk';
import { NO_COMPACT, type CompactSettings } from './ai/auto-compact';
import { Where, whereOf } from './ai/project-dir';
import { importHost } from './import-chat/import-host';
import { talkHost } from './talk/talk-host';
import { modelOffer } from './dictation/model-offer';
import { ModelState } from './dictation/dictation-events';
import { macInstallModel, macModel } from './dictation/dictation-macos';
import { voiceEngine } from './dictation/voice-engine';
import { recordingExtOf } from './dictation/voice-machine';
import { converse } from './dictation/converse';
import { removeAgent, saveAgent, seedTeam, setAgentState, withTeam } from './agent-files';
import { QUICK_ASK_SLUG, rolePrompt, type Team } from '../agents/agent-def';
import { agentImportHost, NO_STATE, type ImportState } from './agent-import/host';
import { watchAgentSources } from './agent-import/watching';
import { teamRoster } from '../agents/team-roster';
import { imageStore } from './ai/image-store';
import { placeFiles, removeAttachments } from './ai/attachment-files';
import { chatAttachmentsDir, verifiedFile } from './chat-folder';
import { saveAskOf } from './save-file';
import { alerts } from './ai/agent-alert';
import { reportNudge, type NudgeRecord } from './report-nudge';
import { ActionClass } from './governance/action-class';
import { CAUTION, PRESETS, Policy, policyOf } from './ai/permission-policy';
import { governanceReader, rulesFor } from './governance/config';
import { storedSpend } from './governance/spend-store';
import { openAcpAgent } from './ai/acp-session';
import { FIRST_REQUEST_FILE, designPrefsFor, dropFirstRequest, readFirstRequest, writeFirstRequest } from './first-request';
import { briefFor } from './ai/skills/skill-index';
import { skillInbox } from './ai/skills/skill-inbox';
import { agentTools } from './ai/agent-tools';
import { loadMcpOf } from './ai/mcp/mcp-sources';
import { briefOf, projectRootOf, rootsOf } from './ai/workspace-brief';
import { runRouter } from './agent-runs/run-router';
import { applyDelta } from './agent-runs/apply-delta';
import { planMcp } from './ai/mcp/mcp-plan';
import { editorMcp } from './ai/editor-mcp';
import { memoryFor } from './memory/memory-files';
import { chatFacts } from './memory/chat-facts';
import { chatFilesOf } from './chats/chat-files';
import { desktopGroupLink } from './chats/group-link';
import { memoryHost } from './memory/memory-host';
import { neverAgainStore } from './never-again/never-again-store';
import { goalsStore } from './goals/goals-store';
import { standingFor } from './goals/standing';
import { askStale } from './goals/goal-proposal';
import { notifyHost } from './notify/notify-host';
import { newlyReady, phonePush, phonePushEnabled, viewingBoard } from './push/phone-push';
import { PushKind } from '../../../packages/share-protocol/src/push';
import { agentRuns, type Applied, type Authorship } from './agent-runs/runs';
import { keptLocal, missingNote, unsavedBase } from './agent-runs/unsaved-base';
import type { Delta, Worktrees } from './agent-runs/worktrees';
import { viewAsker } from './view-ask';
import { mailbox } from '../swarm/mailbox';
import { personasHost } from './personas-host';
import { swarmCommands } from './swarm-commands';
import { machineEnv, type AgentEnv } from './agents';
import { listRoutes, listRoutesFast, listedFiles } from './project-routes';
import { pageOfFile } from './page-route';
import { pageRenderer, realRender } from './render-page';
import { proposalPictures } from './proposals/pictures';
import { Viewport } from '../../../packages/share-protocol/src/ask';
import { generatorPages, routeRuntime } from './route-runtime';
import { listComponents, scanComponents } from './component-list';
import { componentPreviews, diskPreviewStore } from './component-previews';
import { projectLive } from './project-live';
import { execGit } from './review-link';
import { deviceNameOf, factsOf as projectFactsOf, projectsSync } from './projects-sync';
import { carrySession } from './carry-session';
import { cloudNewerHost, HostKind } from './cloud-newer';
import { githubHost } from './github-account';
import { figmaHost, type ComponentsDeps, type ReviewDeps } from './figma-import';
import { designsHost } from './designs-host';
import type { Replacement } from './design-data/apply';
import { designImport, penFiles } from './design-data/host';
import { Change as ImportChange } from './design-data/change';
import { handoffOf } from './design-data/handoff';
import { readPenpot } from './penpot/read-file';
import { waitForPage } from './route-answers';
import { httpPagePorts } from './http-page-ports';
import { imageDownload } from './figma-download';
import { figmaProject } from './figma-project';
import { Styling as FigmaStyling } from '@feega/figma-components/emit-style';
import { LINKS_FILE, parseLinks } from '@feega/figma-components/links';
import { fileAccessKeys } from './penpot/access-keys';
import { fileTrustedHosts } from './penpot/hosts';
import { penpotCredentials } from './penpot/credentials';
import { projectVars } from './data/env-file';
import { saveKeys } from './data/save-keys';
import { HostPlace, penpotHost } from './penpot/penpot-import';
import { penpotFile } from './penpot/client';
import { CLOUD_SANDBOX_HOST, HOST_ENV } from '../sources';
import { DesignTool } from './design-tool';
import { appsHost } from './apps-host';
import { profileHost } from './onboarding-profile';
import { welcomeHost, type SavedWelcome } from './welcome-host';
import { Phase as WelcomePhase } from '../welcome/welcome';
import { projectClues } from './welcome-clues';
import { knownOf } from './welcome-known';
import { inventoryOf } from './welcome-inventory';
import { teamOf, usesAgents } from './team-choice';
import { dataFacts } from './data/data-agent-host';
import { memoryProfileStore } from './profile-store';
import { profileChoices } from './profile-usage';
import { teamsHost } from './teams-host';
import { CLOUD_BASE } from './cloud-api';
import { accountToken } from './account';
import { diskFiles } from './invite/disk-files';
import { gitFacts } from './invite/git-facts';
import { inviteHost } from './invite/invite-host';
import { handoffFacts } from './handoff-facts';
import { homedir } from 'node:os';
import { feegaHome } from './feega-home';
import { stateDirFor } from './state-dir';
import { personOnboardingStore, welcomeClaim } from './onboarding';
import { aiNoteOf } from './cloud-ai-note';
import { machineCredential } from './machine-credential';
import { browserIcons } from './chrome-session/browser-icons';
import { appDirsOf } from './chrome-session/browsers';
import { runTool } from './chrome-session/keychain';
import { defaultBrowser } from './chrome-session/default-browser';
import { appOf as browserAppOf } from './chrome-session/sign-in-browser';
import { keychainPassword } from './chrome-session/keychain';
import { signIn as browserSignInOf, type Choice } from './chrome-session/sign-in';
import { secretKeys } from './chrome-session/secret-keys';
import { answerEmail, noticesFor } from './whats-new';
import { sessionLoop } from './agent-loop/session-loop';
import { AuditScope } from './design-audit/design-audit';
import { impeccableAudit, installImpeccable } from './design-audit/impeccable';
import { pageGrader } from './design-audit/page-grade';
import { withScore } from './design-audit/score-audit';
import { scoreHost } from './design-audit/score-host';
import { heldPages } from './page-holds';
import { WhereField } from '../webview/editor-mode';

const ADAPTER_DIR = 'feega-adapters';
const CHAT_IMAGES_DIR = 'chat-images';
const VISUAL_DIR = '.feega/visual';
const DICTATION_DIR = 'feega-dictation';
const MEMORY_ASK_MS = 5 * 60_000;
const MEMORY_ID_CHARS = 8;
const CHAT_IMAGES_MAX_BYTES = 200 * 1024 * 1024;
const PICK_TIMEOUT_MS = 3000;
const DATE_CHARS = 10;
const CHAT_GONE = 'The chat of this request was deleted. You can dismiss it.';
const NOT_YOURS = 'This request belongs to the chat of someone else.';
const CONTENT_AUTHOR = 'Feega client';
const CONTENT_EMAIL = 'content@feega.app';
const SHARE_ATTEMPTS = 4;
const SHARE_RETRY_MS = 5000;
const SYNC_SELECTION_DELAY_MS = 200;
const SWARM_WAIT_MS = 20000;
const REMOTE_AGENT = 'Claude (remote)';
const AGENT_PROP = 'agent';
const RUN_ID_CHARS = 8;
const INVITE_AGENT = 'Feega invite';
const VIEW_CONTEXT_MS = 4000;
const SOURCES_MS = 6000;
const REPLAY_FLOW_MS = 300000;
const HOME_ROUTE = '/';
const CANVAS_SHOT_MS = 30000;
const NO_PANEL = 'The Feega panel did not answer. Open the Feega panel and wait for the page to load.';

const FILE_ASKS = { [AgentAsk.Read]: AskKind.ReadFile, [AgentAsk.Write]: AskKind.WriteFile };
enum Install {
  Ask = 'ask',
  Yes = 'yes'
}

const CACHE_DIRS = ['.svelte-kit', 'node_modules/.vite', '.next', '.nuxt', '.astro'];
const ERROR_LINES = 6;
const MINUTE_MS = 60_000;
const PARKED_MS = 12 * 60 * MINUTE_MS;
const ERROR = /error|failed|cannot|exception/i;

const START_LINES = 80;
const tailOf = (kept: string, line: string, lines = ERROR_LINES) => [...kept.split('\n'), ...line.trim().split('\n')].filter(Boolean).slice(-lines).join('\n');
const COMPILE_TIMEOUT_MS = 5000;
const WARM_COMPILE_TIMEOUT_MS = 60_000;
const TREE_SERVER_DOWN = 'The app of this worktree did not start.';
const PREVIEW_PORT_FIRST = 5400;
const PREVIEW_ORIGINS_FILE = '.feega-preview-origins.json';
const PREVIEW_PORT_COUNT = 100;
const WATCHER_SEES_WRITE_MS = 400;

enum History {
  Restore,
  Fresh
}

enum ImportedBy {
  Person,
  Feego
}

enum Turns {
  Spoil,
  Keep
}

enum Replay {
  Fresh,
  History
}

const STRUCTURE_TARGETS: Partial<Record<EditKind, string>> = {
  [EditKind.Structure]: 'markup',
  [EditKind.Template]: 'library_insert'
};

const WEBVIEW_USAGE: Record<WebviewUsage, UsageKind> = {
  [WebviewUsage.CopyForAgent]: UsageKind.CopyForAgent,
  [WebviewUsage.FocusOpened]: UsageKind.FocusOpened,
  [WebviewUsage.FocusPropsChanged]: UsageKind.FocusPropsChanged,
  [WebviewUsage.FocusVariantsShown]: UsageKind.FocusVariantsShown,
  [WebviewUsage.StateSwitch]: UsageKind.StateSwitch,
  [WebviewUsage.BreakpointSwitch]: UsageKind.BreakpointSwitch,
  [WebviewUsage.StarPromptShown]: UsageKind.StarPromptShown,
  [WebviewUsage.StarPromptClicked]: UsageKind.StarPromptClicked,
  [WebviewUsage.ErrorWebview]: UsageKind.ErrorWebview
};

const IMPACT_CLASS: Partial<Record<ImpactKind, string>> = {
  [ImpactKind.Local]: 'local',
  [ImpactKind.Component]: 'shared',
  [ImpactKind.Class]: 'class',
  [ImpactKind.Token]: 'token'
};

const ONBOARDING_MCP_CHOICE = 'mcp';

const IDLE_AGENT_MS = 10 * 60 * 1000;

export type Session = ReturnType<typeof inspectSession>;

const guessedRefusal = (server: Running | null): string | null => {
  if (server?.attached) {
    return UNTRACKED_ELEMENT;
  }

  return server?.plan.framework === Framework.Generic ? MATCHED_BY_TEXT : null;
};

const EDIT_ID_CHARS = 4;
const FEEGA_FILES = '.feega/';
const NO_APP_YET = 'there is no app in this folder yet.';
const APP_BEING_MADE = 'pages show up here when the app runs.';
const SETTING_UP = [WelcomePhase.New, WelcomePhase.Working];

enum Asking {
  Aloud = 'aloud',
  Quiet = 'quiet'
}

const NO_RUNS = 'Agent worktrees are not available in this editor.';
const MONOREPO_WORKTREE = 'A monorepo is one checkout: edit the other project inside your own worktree.';

const destinationOf = (value: unknown) => (isDestination(value) ? value : DEFAULT_DESTINATION);

export const appOf = (platform: Platform, workspace: string, root: string) => (root === workspace ? (platform.stored<string>(Stored.App) ?? null) : relative(workspace, root));

const FULL_DISK_ACCESS_PANE = 'x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles';

export const memoOf = (platform: Platform): Memo => ({ get: (key) => platform.stored(key as Stored), update: (key, value) => platform.store(key as Stored, value).then(() => undefined) });

enum Recovered {
  Yes = 'yes',
  No = 'no'
}

enum SignedVia {
  Page = 'sign_in_page',
  Browser = 'browser_sync'
}

const START_FAILURES: Record<StartCause, UsageKind> = {
  [StartCause.NoPackage]: UsageKind.NoProject,
  [StartCause.NoScript]: UsageKind.FrameworkUnsupported,
  [StartCause.MissingPackages]: UsageKind.DevServerFailed,
  [StartCause.InstallFailed]: UsageKind.DevServerFailed,
  [StartCause.InstallCancelled]: UsageKind.DevServerFailed,
  [StartCause.InstallSkipped]: UsageKind.DevServerFailed,
  [StartCause.MissingDeps]: UsageKind.DevServerFailed,
  [StartCause.PortInUse]: UsageKind.DevServerFailed,
  [StartCause.MissingModule]: UsageKind.DevServerFailed,
  [StartCause.Syntax]: UsageKind.DevServerFailed,
  [StartCause.NeedsEnv]: UsageKind.DevServerFailed,
  [StartCause.BuildFailed]: UsageKind.DevServerFailed,
  [StartCause.ChildExited]: UsageKind.DevServerFailed,
  [StartCause.Exited]: UsageKind.DevServerFailed,
  [StartCause.Timeout]: UsageKind.DevServerFailed,
  [StartCause.Unreachable]: UsageKind.DevServerFailed,
  [StartCause.AttachDeclined]: UsageKind.DevServerFailed,
  [StartCause.NotWeb]: UsageKind.FrameworkUnsupported,
  [StartCause.ChooseApp]: UsageKind.DevServerFailed,
  [StartCause.PageNotLoaded]: UsageKind.DevServerFailed,
  [StartCause.NoBridge]: UsageKind.DevServerFailed
};

export function inspectSession(platform: Platform, project: string, startApp: string | null = null, startRoute?: string, kept: KeptServers<Running> | null = null) {
  let workspace = project;
  let running: Running | null = null;
  let folder: Running | null = null;
  let arrival: ReturnType<typeof appArrival> | null = null;
  let presence = AppPresence.Down;
  let tagsGuessed = false;
  let app = startApp;
  const rootOf = () => (app === null ? workspace : join(workspace, app));
  let root = rootOf();
  const guardAt = (dir: string): Promise<SettingsGuard | null> => (platform.backupHome ? settingsGuard({ root: dir, home: platform.backupHome }).catch(() => null) : Promise.resolve(null));
  let settingsNow = guardAt(root);
  const guarded = async <T>(reason: Reason, run: () => Promise<T> | T): Promise<T> => {
    const guard = await settingsNow;

    return guard ? guard.before(reason, run) : run();
  };
  const safeTrees = (trees: Worktrees): Worktrees => ({ ...trees, remove: (checkout) => guarded(Reason.Worktree, () => trees.remove(checkout)) });
  let starts = 0;
  let cancel: AbortController | null = null;
  let signing: AbortController | null = null;
  const pids = memoOf(platform);
  let route = startRoute;
  let lastError = '';
  let lastOutput = '';
  let startOutput = '';
  const logs = logBuffer();
  let startedAt = 0;
  let nextPick = 0;
  const picks = new Map<number, (pick: Pick | null) => void>();
  const stylingChoice = () => platform.settings()[SettingKey.Styling] as StylingChoice;
  const pageCompiled = async () => {
    if (!running) {
      return;
    }
    await new Promise((done) => setTimeout(done, WATCHER_SEES_WRITE_MS));
    await fetch(new URL(route ?? '/', running.upstream), { signal: AbortSignal.timeout(COMPILE_TIMEOUT_MS) }).catch(() => undefined);
  };
  const slotOf = () => (workspace === project ? Stored.Session : Stored.EditSession);
  const bookAt = (dir: string) => {
    if (!platform.sessionRepo) {
      return undefined;
    }

    const slot = slotOf();
    const kept = platform.stored<{ root: string; saved: Saved }>(slot);

    return sessions({
      repo: platform.sessionRepo(dir),
      warn: (text) => void platform.warn(text),
      save: (saved) => platform.store(slot, { root: dir, saved }),
      restored: kept?.root === dir ? kept.saved : undefined
    });
  };
  let book = bookAt(root);
  const journal = editJournal(platform.editJournalFile);
  const keptHistory = (dir: string) => {
    const kept = platform.stored<Snapshot>(Stored.History);

    return kept && (kept.root === undefined || kept.root === dir) ? kept : undefined;
  };
  const editsAt = (dir: string, history: History) => fileEdits(dir, stylingChoice, history === History.Restore ? keptHistory(dir) : undefined, pageCompiled, () => pageVariantsNow?.active() ?? null, book, journal.begin, (name) => plainUses(classes, name));
  let pageVariantsNow: ReturnType<typeof pageVariants>;
  const histories = new Map<string, { app: string | null; edits: ReturnType<typeof editsAt> }>();
  const historyHere = (history: History) => {
    const kept = histories.get(root);
    if (kept && history === History.Restore) {
      return kept.edits;
    }
    const made = editsAt(root, history);
    histories.set(root, { app, edits: made });

    return made;
  };
  let edits = historyHere(History.Restore);
  const queue = editQueue();
  const governance = governanceReader(() => root);
  const currentPolicy = () => policyOf(platform.stored(Stored.AiPolicy), platform.settings()[SettingKey.AiPermissions]);
  const agentAlerts = alerts({
    port: platform.alerts,
    settings: () => platform.settings(),
    opened: (chat) => (ai.open(chat), post({ kind: ToView.ShowChat, chat }))
  });
  const nudgeReport = platform.report
    ? reportNudge({
        store: { load: () => platform.stored<NudgeRecord>(Stored.ReportNudge), save: (record) => platform.store(Stored.ReportNudge, record) },
        port: platform.report,
        enabled: () => platform.settings()[SettingKey.Notifications] === true && platform.settings()[SettingKey.NotifyReport] === true,
        now: () => new Date(),
        root: project
      })
    : () => undefined;
  const team = teamOf({ saved: platform.stored<Team>(Stored.Team), known: () => usesAgents(root, platform.stored(Stored.AiChats)) });
  let signedIn = false;
  let feegaModelsOn = false;
  let stopping = false;
  let sharedNow: () => boolean = () => false;
  const isCloudHost = process.env[HOST_ENV] === CLOUD_SANDBOX_HOST;
  if (isCloudHost) {
    void clearPlansIfOff({
      isCloud: isCloudHost,
      owner: filePlanOwnerStore(),
      run: systemRun,
      hasCommand: hasProgram
    });
  }
  const agentEnv = (): AgentEnv => {
    const env = (platform.ai?.env ?? (() => machineEnv()))();

    return { ...env, feega: env.onlyFeega === true || (signedIn && feegaModelsOn) };
  };
  const firstProvider = (): string | null => acpAgents(agentEnv()).find((agent) => agent.installed)?.id ?? null;
  const sendAgentDefs = async () => post({ kind: ToView.AgentDefs, agents: await withTeam(root, firstProvider(), team) });
  const importStates = () => platform.stored<Record<string, ImportState>>(Stored.AgentImports) ?? {};
  const agentImporting = agentImportHost({
    root: () => root,
    home: homedir(),
    installed: () => acpAgents(agentEnv()).filter((agent) => agent.installed).map((agent) => agent.id),
    fallback: () => firstProvider() ?? AcpId.Claude,
    state: { load: () => importStates()[root] ?? NO_STATE, save: (state) => platform.store(Stored.AgentImports, { ...importStates(), [root]: state }) },
    post: (message) => post(message),
    sendDefs: sendAgentDefs
  });
  let agentSourcesWatching = watchAgentSources(root, homedir(), () => void agentImporting.changed());
  const roleOf = async (slug: string | undefined): Promise<RoleStart | null> => {
    const agents = await withTeam(root, firstProvider(), team);
    const agent = slug ? agents.find((each) => each.slug === slug) : undefined;

    return agent ? { slug: agent.slug, name: agent.name, prompt: rolePrompt(agent, agents, seeingNow !== null), team: teamRoster(agents, agent.slug) } : null;
  };

  const worktreesAt = (project: string): Worktrees => {
    const at = () => platform.agentWorktrees!(project);

    return { add: (id, base) => at().add(id, base), delta: (checkout, summary) => at().delta(checkout, summary), ignored: (checkout) => at().ignored(checkout), remove: (checkout) => guarded(Reason.Worktree, () => at().remove(checkout)), held: (checkout) => at().held(checkout), leftovers: () => at().leftovers() };
  };
  const tipAt = async (project: string): Promise<string | null> => (project === root ? ((await book?.tip()) ?? null) : ((await execGit(['rev-parse', 'HEAD'], project).catch(() => '')).trim() || null));
  const parked = keptServers<Running>();
  const served = new Map<string, Promise<Running | null>>();
  const refusals = new Map<string, string>();
  const warm = agentWarm<Running>({ start: (dir) => warmServer(dir), stop: (server) => server.stop() });
  platform.backupHome && useOriginPorts(originPorts({ book: fileOrigins(join(platform.backupHome, PREVIEW_ORIGINS_FILE)), free: bindable, log: (line) => platform.log(line) }));
  const previewPorts = portAllocator({ first: PREVIEW_PORT_FIRST, count: PREVIEW_PORT_COUNT, free: async (port) => !(await listening(port)) });
  const treePreviews = previews({
    ports: previewPorts,
    post: (list) => void post({ kind: ToView.TreePreview, previews: list }),
    start: async (dir) => {
      const stop = () => void warm.release(dir);
      if (dir === workspace && running) {
        return { url: running.url, stop };
      }

      const server = await warm.ensure(dir);

      return server ? { url: server.url, stop } : { reason: refusals.get(dir) ?? TREE_SERVER_DOWN };
    }
  });
  const warmable = (runs: RunView[]) => runs.flatMap((run) => {
    const found = runsNow?.enterable(run.id);

    return found ? [{ dir: found.dir, working: run.status === RunStatus.Working }] : [];
  });
  const showWarm = (runs: { dir: string; working: boolean }[]) => runs.filter((run) => run.working).forEach((run) => void treePreviews.ensure(run.dir));
  const detached = platform.runsDir ? detachedHost(platform.launcher, platform.runsDir, () => platform.settings()[SettingKey.KeepAwake] !== false) : undefined;
  const keepRunning = () => keepRunningOf(platform.settings()[SettingKey.KeepRunning]);
  const outlivesEditor = (view: RunView) => detached !== undefined && keepRunning() === KeepRunning.Always && (view.status === RunStatus.Working || view.status === RunStatus.Review);
  const runsNow = platform.agentWorktrees
    ? runRouter({
        current: () => root,
        saved: () => (platform.runsDir ? savedProjects(platform.runsDir) : []),
        post: (runs) => void (post({ kind: ToView.AgentRuns, runs }), awakeBy(TurnSource.Runs, runs.map((run) => ({ id: run.id, running: run.status === RunStatus.Working, waiting: false }))), warm.listed(warmable(runs)), showWarm(warmable(runs)), entry.listed(runs.map((run) => ({ id: run.id, working: run.status === RunStatus.Working })))),
        make: (project, publish) =>
          agentRuns({
            alive: (chat) => detached?.survey().live.some((meta) => meta.chat === chat) ?? false,
            worktrees: worktreesAt(project),
            store: platform.runsDir ? fileRunStore(platform.runsDir, project) : undefined,
            host: ghHost(project),
            branch: async () => (await gitEditTrees(project).probe()).branch,
            base: async () => ((await tipAt(project)) ? unsavedBase(project) : null),
            folderFor: platform.git && platform.peeks ? (branch) => branchFolder(platform.git!(project), branch, platform.peeks!(project).checkoutOf) : undefined,
            working: (folder, path) => readFile(join(folder ?? project, path)).catch(() => null),
            apply: (folder, changes, by) =>
              guarded(Reason.Apply, async () => {
                const target = folder ?? project;

                return (await canon(target)) === (await canon(root)) ? agentApplied(changes, by) : applyDelta(target, changes);
              }),
            post: publish,
            newId: () => randomUUID().slice(0, EDIT_ID_CHARS)
          })
      })
    : undefined;
  void runsNow?.sweep();
  void removeStaleTemps(root);
  const previewReady = (dir: string | undefined) => treePreviews.list().some((preview) => preview.path === dir && preview.state === PreviewState.Ready);
  const quietSwitch = (state: TreeSwitch) => state.phase === SwitchPhase.Moving && state.run !== null && previewReady(runsNow?.enterable(state.run)?.dir);
  const entry = agentEntry({
    find: (id) => runsNow?.enterable(id) ?? null,
    where: () => workspace,
    useRoot: useTree,
    post: (entered) => void post({ kind: ToView.AgentEntered, entered }),
    moving: (state: TreeSwitch) => void (quietSwitch(state) || post({ kind: ToView.TreeSwitch, state }))
  });
  const destination = platform.editWorktrees && platform.editTrees
    ? editDestination({
        trees: platform.editTrees(project),
        worktrees: safeTrees(platform.editWorktrees(project)),
        stored: {
          load: () => {
            const kept = platform.stored<{ project: string; saved: SavedDestination }>(Stored.EditDestination);

            return kept?.project === project ? kept.saved : undefined;
          },
          save: (saved) => platform.store(Stored.EditDestination, { project, saved })
        },
        fallback: () => destinationOf(platform.settings()[SettingKey.EditDestination]),
        pending: async () => (await book?.view())?.changes ?? 0,
        settle: async () => void (await book?.apply()),
        useRoot: useTree,
        confirm: (question, yes) => platform.confirm(question, yes),
        notify: (text) => void platform.notify(text),
        open: (url) => void platform.openExternal(url),
        post: (view) => void post({ kind: ToView.EditDestination, view }),
        newId: () => randomUUID().slice(0, RUN_ID_CHARS)
      })
    : undefined;

  const userHome = platform.ai?.home ?? homedir();

  let knownRoots: string[] = [workspace, root];
  const projectRoots = async (): Promise<string[]> => {
    const roots = rootsOf(await workspaceNow(), workspace, root);
    knownRoots = roots;

    return roots;
  };
  const serverUrlOf = async (path: string): Promise<string | null> => (path === app ? (running?.url ?? null) : ((await Promise.race([served.get(path) ?? null, null]))?.url ?? null));

  const inFreeSpace = isCloudHost && process.env.FEEGA_FREE_SPACE === '1';
  const isFree = (folder: string | undefined): boolean => inFreeSpace || folder === freeFolder(userHome);

  const otherProjectsNow = otherProjects({
    recents: () => desktopProjects(),
    current: (chat) => (chat !== undefined && isFree(ai.rows().find((row) => row.id === chat)?.cwd) ? [] : knownRoots),
    permit: (chat, title) => ai.permit(chat, title),
    shared: () => sharedNow(),
    selected: () => desktopSelected(process.platform, process.env, homedir())
  });

  async function worktreeFor(chat: string, wanted: string): Promise<{ dir: string; branch: string; project?: string } | { error: string }> {
    const found = await workspaceNow();
    const target = projectRootOf(found, workspace, wanted);
    if (target) {
      if (!runsNow) {
        return { error: NO_RUNS };
      }
      if (found?.layout === Layout.Monorepo) {
        return { error: MONOREPO_WORKTREE };
      }
      const checkout = await runsNow.extend(chat, target);

      return checkout ? { dir: checkout.dir, branch: checkout.branch, project: basename(target) } : { error: NO_RUNS };
    }

    const entered = await otherProjectsNow.enter(chat, wanted);
    if ('error' in entered) {
      return entered;
    }
    if (!existsSync(join(entered.root, '.git'))) {
      return { error: `${entered.name} has no version history, so it can only be read.` };
    }
    if (!runsNow) {
      return { error: NO_RUNS };
    }
    const checkout = await runsNow.extend(chat, entered.root);

    return checkout ? { dir: checkout.dir, branch: checkout.branch, project: entered.name } : { error: NO_RUNS };
  }

  const skillsAsked = skillInbox({ root: () => root, show: (skills) => void post({ kind: ToView.SkillProposals, skills }), fail: (text) => void platform.notify(text) });

  const chatsOnDisk = chatFilesOf(() => project, platform.keeper, () => (app ? join(project, app) : null));
  const viewing = viewingBoard(Date.now);
  const phone = phonePush({
    deliver: platform.notifyPhone ?? platform.teams?.pushPhone ?? null,
    enabled: () => phonePushEnabled(process.env, platform.settings()[SettingKey.NotifyPhone] === true),
    looking: (chat) => viewing.looking(chat) || (platform.alerts?.looking?.() === true && ai.activeChat() === chat),
    after: (ms, run) => void setTimeout(run, ms).unref(),
    now: Date.now
  });
  const checkpointsOn = () => platform.settings()[SettingKey.Layout] === LayoutChoice.Chat;
  const titlesOfTurns = turnTitles();
  const recentWords: string[] = [];
  const neverAgain = neverAgainStore(() => root);
  const neverAgainShown = async () => post({ kind: ToView.NeverAgain, entries: await neverAgain.load() });
  const goals = goalsStore(() => root);
  const goalsShown = async () => post({ kind: ToView.Goals, goals: await goals.load() });
  const costs = costStore();
  const groupsOfDesk = desktopGroupLink(platform.keeper, process.env, platform.groupAway);
  const ai = aiChat({
    ...(groupsOfDesk && { group: { link: groupsOfDesk, project: () => project } }),
    ...(platform.keeper && { keeper: platform.keeper }),
    confirmChange: (paths) => replaceAsks.ask(paths.map((path) => ({ title: basename(path), detail: path, change: ImportChange.Again }))),
    idleMs: IDLE_AGENT_MS,
    gateway: async () => {
      const token = await accountToken(platform.account);
      const url = platform.teams?.gatewayUrl;

      return token && url ? { url, token } : null;
    },
    credits: async () => {
      const credits = await (platform.teams?.credits?.() ?? Promise.resolve(null)).catch(() => null);
      feegaModelsOn = credits?.enabled === true;

      return credits;
    },
    alerts: agentAlerts,
    phone,
    hide: { feed: (chat, text, now) => (checkpointsOn() ? titlesOfTurns.feed(chat, text, now) : text), end: (chat, now) => (checkpointsOn() ? titlesOfTurns.end(chat, now) : { rest: '' }) },
    root: () => root,
    env: agentEnv,
    open: keptLocal(platform.ai?.open ?? ((launch, deps) => (detached && keepRunning() === KeepRunning.Always && !deps.probe ? detached.open : openAcpAgent)(launch, deps)), (chat) => runsNow?.list().find((run) => run.chat === chat)?.branch ?? null),
    detached,
    listed: platform.ai ? undefined : (agent) => (agent === AcpId.Codex ? codexListed() : null),
    confirm: (question, yes) => platform.confirm(question, yes),
    view: () => (viewNow ? viewBlock(viewNow) : null),
    where: (dir) => [`project: ${dir}`, running ? `dev server: ${running.url}` : null].filter(Boolean).join('\n'),
    adapters: platform.ai?.adapters ?? adapters({ dir: platform.adapterDir ?? join(tmpdir(), ADAPTER_DIR), node: { command: process.execPath, env: { ELECTRON_RUN_AS_NODE: '1' } }, npm: runNpm, smoke: smokeTest, published: npmVersions, bundledCli: npmBundledCli, updates: () => platform.settings()[SettingKey.AutoUpdateAgents] !== false }),
    post: (message) => (message.kind === ToView.AiEvent && aiStats?.heard(message.event), message.kind === ToView.AiChats && awakeBy(TurnSource.Chats, message.chats.map(({ id, running, waiting }) => ({ id, running, waiting: waiting === true }))), platform.send(message)),
    store: { load: () => platform.stored<ChatRecord[]>(Stored.AiChats) ?? [], save: (records) => void platform.store(Stored.AiChats, records).catch((error) => platform.log(`Feega: chats not saved: ${error}`)) },
    attachments: (dir, chat, files) => placeFiles({ root: dir, chat, files }),
    removeAttachments: (dir, chat) => removeAttachments(dir, chat),
    images: imageStore({ dir: platform.chatImagesDir ?? join(stateDirFor(root), CHAT_IMAGES_DIR), maxBytes: CHAT_IMAGES_MAX_BYTES }),
    now: Date.now,
    newId: randomUUID,
    created: (chats, liveCount) => usage?.track(UsageKind.AiChatCreated, { chat_count: chats, live_count: liveCount }),
    configured: (category, value) => aiStats?.configured(category, value),
    projects: projectRoots,
    free: isFree,
    workspace: async (dir) => {
      if (isFree(dir)) {
        return inFreeSpace ? CLOUD_FREE_NOTE : FREE_NOTE;
      }

      const [brief, tip] = await Promise.all([
        workspaceNow().then((found) => briefOf(found, { folder: workspace, app, dir, urlOf: serverUrlOf })),
        phoneTip({ localPaired: () => hasPairedPhone(fileStorage(phoneBookPath())), phone: platform.phone, cloudDevices: platform.teams?.mobileDevices })
      ]);

      return [brief, folder ? NO_APP_NOTE : null, checkpointsOn() ? TITLE_CLOSING : null, tip].filter(Boolean).join('\n\n');
    },
    reviewSkills: () => void skillsAsked.refresh(),
    memory: (slug) => memoryFor(root, slug),
    standing: standingFor(() => root),
    showing: () => seeingNow !== null,
    archive: chatsOnDisk,
    skills: async (agent, project) => briefFor(agent, userHome, [project, ...(await projectRoots()).filter((each) => each !== project)]),
    mcp: async (chat, agent, onlyFeega) => {
      const workdir = runsNow?.dirOf(chat) ?? null;
      const roots = await projectRoots();
      const loaded = await loadMcpOf(userHome, roots);

      return [editorMcp(platform.launcher, workdir ?? root, chat, roots), ...(onlyFeega ? [] : planMcp(agent, loaded.entries, loaded.approvals))];
    },
    runs: runsNow && { ...runsNow, missing: (dir) => missingNote(project, dir) },
    agents: () => withTeam(root, firstProvider(), team),
    settingUp: (slug) => slug === QUICK_ASK_SLUG && platform.stored<SavedWelcome>(Stored.Welcome)?.phase === WelcomePhase.Working,
    spend: storedSpend(() => root),
    approvalExpiryMs: () => governance().approvals.expiryMs,
    policy: {
      get: currentPolicy,
      stance: (agent) => rulesFor(governance(), PRESETS[currentPolicy()], agent, CAUTION[currentPolicy()]),
      set: (policy) => void platform.store(Stored.AiPolicy, policy),
      runnerAuto: () => platform.stored(Stored.AiPolicy) === undefined && void platform.store(Stored.AiPolicy, Policy.Auto)
    },
    loginStatus: runStatus,
    models: platform.backupHome ? fileProbes(platform.backupHome) : undefined,
    helpers: {
      get: () => platform.stored<Record<string, boolean>>(Stored.HelperProviders) ?? {},
      set: (provider, allowed) => void platform.store(Stored.HelperProviders, { ...(platform.stored<Record<string, boolean>>(Stored.HelperProviders) ?? {}), [provider]: allowed })
    },
    costs,
    limitsHeard: (agents) => post({ kind: ToView.Usage, report: { agents } }),
    turns: { load: () => platform.stored<TurnEntry[]>(Stored.TurnLog) ?? [], save: (turns) => void platform.store(Stored.TurnLog, turns).catch((error) => platform.log(`Feega: turn record not saved: ${error}`)) },
    compact: { get: () => platform.stored<CompactSettings>(Stored.AutoCompact) ?? NO_COMPACT, set: (settings) => void platform.store(Stored.AutoCompact, settings) },
    write: agentWrote,
    roles: () => readRolesCache(rolesCacheFile(root)),
    review: async () => reviewNote(await listProposals(root), sessionStart, toldDecisions, (runsNow?.list() ?? []).filter((run) => run.status === RunStatus.Review)),
    propose: { write: (chat, agent, path, content, at) => chatProposalsNow.write(chat, agent, path, content, at).finally(() => void proposalsShown()), settle: (chat) => chatProposalsNow.settle(chat), begin: (chat) => chatProposalsNow.begin(chat), resume: (chat, id, at) => chatProposalsNow.resume(chat, id, at), read: (chat, path) => chatProposalsNow.read(chat, path), explain: (id, findings, why, at) => chatProposalsNow.explain(id, findings, why, at).finally(() => void proposalsShown()) },
    check: designCheck,
    record: async (path, before, after, agent) => {
      const out = await edits.agentRecord(path, before, after, agent);
      if (!out.ok) {
        throw new Error(out.reason);
      }
      agentEdited(out);
      await postHistory();
    }
  });
  const showUsage = usageDesk({
    post: (message) => post(message),
    scope: () => (agentEnv().onlyFeega ? UsageScope.Credits : UsageScope.Own),
    costs: () => costs.totals(),
    tokens: () => costs.tokens(),
    quotas: () => ai.quotas(),
    use: async (by) => {
      const periods = await platform.teams?.creditUse?.(by);

      return periods ? { by, periods } : null;
    }
  });
  const prepareAgents = () => {
    if (platform.adapterDir) {
      void ai.prepare();
    }
  };
  void (platform.ai?.adapters ? Promise.resolve() : primeOwnClis()).then(prepareAgents);
  void ai.reattach();
  const chatImport = importHost({ home: () => userHome, cwd: () => root, installed: () => acpAgents((platform.ai?.env ?? (() => machineEnv()))()).filter((agent) => agent.installed).map((agent) => agent.id), start: (chat, author) => ai.importChat(chat, author), post: (message) => post(message) });
  const agentMemory = memoryHost({ root: () => root, chat: (id) => chatFacts(ai.transcripts, id), confirm: (question, yes) => platform.confirm(question, yes), now: Date.now, newId: () => randomUUID().slice(0, MEMORY_ID_CHARS), waitMs: MEMORY_ASK_MS, taintAsks: () => CAUTION[currentPolicy()].taintAsks.includes(ActionClass.Memory), changed: (slug) => void (slug && agentMemory.view(slug).then((memory) => post({ kind: ToView.Memory, memory }))) });
  const agentNotify = notifyHost({ chat: (id) => chatFacts(ai.transcripts, id), agentOf: ai.nameOf, project: () => basename(root), confirm: (question, yes) => platform.confirm(question, yes), deliver: platform.notifyUser ?? null, now: Date.now });
  const asks = askHost({
    root: () => root,
    say: async (agent, text) => (await ai.offerChat(agent, text)) ?? false,
    quiet: () => (welcomePhase !== null && SETTING_UP.includes(welcomePhase)) || !ai.written(),
    notify: async (agent, text) => void (await platform.notifyUser?.({ text, agent: (await withTeam(root, firstProvider(), team)).find((each) => each.slug === agent)?.name ?? agent, project: basename(root), chat: ai.chatIdOf(agent) ?? '' })),
    usage: (agent) => ai.usageOf(agent),
    run: {
      task: async (agent, text, by) => void (await ai.task(agent, text, by.connect ?? [], by.task)),
      wake: (request) => approveWake({ root, launcher: platform.launcher, env: process.env }, request).then(() => undefined),
      routine: (id, event) => routinesNow.approved(id, event).then(() => undefined)
    }
  });
  const proposalsHeard = () => void asks.deliver().catch(() => undefined);
  const approvals = new Map<string, Map<string, Author>>();
  let author: Author | undefined;
  const usagesOf = (dir: string) => usageIndex(dir, { watch: platform.watchFiles ?? fsWatch });
  let usages = usagesOf(root);
  const CLASS_FACTS_FILE = 'class-facts.json';
  const classesOf = (dir: string) => classIndex(dir, { watch: platform.watchFiles ?? fsWatch, factsFile: platform.flowsCacheDir ? join(dirname(platform.flowsCacheDir), CLASS_FACTS_FILE) : undefined });
  let classes = classesOf(root);
  let lastServer: ViewMessage | null = null;
  const referenced = new Set<string>();
  const attachedTo = (chat: string): string => chatAttachmentsDir(ai.projectOf(chat), chat);
  let repeated: string | null = null;
  let pageReady = false;
  const unheard: ViewMessage[] = [];

  const named = (message: ViewMessage): ViewMessage => {
    if (message.kind !== ToView.Edited || message.ok || repeated === null) {
      return message;
    }
    const refused = { ...message, reason: message.reason?.includes(repeated) ? message.reason : `"${repeated}" was not saved before Feega restarted: ${message.reason ?? ''}` };
    pageReady || unheard.push(refused);

    return refused;
  };

  const post = async (said: ViewMessage): Promise<void> => {
    const message = named(said);
    lastServer = message.kind === ToView.Server ? message : lastServer;
    await platform.send(message);
  };
  const showServer = () => (running || !lastServer ? undefined : post(lastServer));
  const awake = systemKeeper({
    holder: platform.awakeHolder,
    settings: () => ({ keepAwake: platform.settings()[SettingKey.KeepAwake] !== false, reachable: platform.settings()[SettingKey.StayReachable] === true }),
    phonePaired: () => hasPairedPhone(fileStorage(phoneBookPath())),
    changed: (hold) => void post({ kind: ToView.Awake, machine: hold === null ? null : machineNameOf(process.platform) }),
    failed: (why) => void platform.notify(why)
  });
  const awakeBy = turnSources(awake);
  const viewAsks = viewAsker(post);
  const { port: dictationPort, speechLocale, bloodReady, setup: voiceSetupNow, recordingPath, captureOf, warmOf, transcribe, stream, voice } = voiceEngine({ dir: platform.dictationDir ?? join(tmpdir(), DICTATION_DIR), app: platform.dictationApp, post });
  const conversation = converse({ ready: voiceSetupNow.ready, recordingPath, spawn: captureOf, warm: warmOf, model: dictationPort.platform === 'darwin' ? async () => ({ state: (await bloodReady()) ? ModelState.Ready : await macModel(dictationPort, speechLocale)(), offer: modelOffer(speechLocale) }) : undefined, installModel: dictationPort.platform === 'darwin' ? macInstallModel(dictationPort, speechLocale) : undefined, after: (run, ms) => { const timer = setTimeout(run, ms); return () => clearTimeout(timer); }, transcribe, stream, remove: (path) => rm(path, { force: true }), post, clock: () => Date.now(), every: (run, ms) => { const timer = setInterval(run, ms); return () => clearInterval(timer); } });
  const talk = talkHost({ root: () => root, audioFile: `audio.${recordingExtOf(dictationPort.platform)}`, clock: () => new Date(), spawn: captureOf, transcribe, stream, files: { ensure: (dir) => mkdir(dir, { recursive: true }), write: (path, text) => writeFile(path, text), remove: (path) => rm(path, { recursive: true, force: true }) }, post });
  const personasNow = personasHost({ root: () => root, post });
  let personasWatching = personasNow.watch();
  const swarmCmds = swarmCommands({ send: (id, cmd) => void post({ kind: ToView.SwarmCmd, id, cmd }), waitMs: SWARM_WAIT_MS });
  const swarmBox = mailbox({ send: (persona, action) => void post({ kind: ToView.SwarmAct, persona, action }), waitMs: SWARM_WAIT_MS });
  let editKind = EditKind.Other;
  const usage = platform.usage ? usageSession({ ...platform.usage, context: () => runContextOf(process.env), project: () => projectMetaOf(nodeProjectPorts(workspace, execGit), running?.plan.framework ?? null), facts: () => ({ framework: running?.plan.framework ?? null, signedIn }) }) : null;
  const aiStats = usage ? aiUsage(usage) : null;
  const aiWrites = new Set<number>();
  let aiAgent: string | undefined;
  let projectSeen = false;
  const projects = projectsSync({
    api: platform.projects,
    signedIn: async () => Boolean(await platform.account.read()),
    facts: () => projectFactsOf(execGit, workspace, running?.plan.framework ?? null),
    device: deviceNameOf(hostname()),
    onSeen: (id) => void cloudNewer.check(id)
  });
  const cloudNewer = cloudNewerHost({
    api: platform.projects,
    projectId: () => projects.projectId(),
    host: isCloudHost ? HostKind.Cloud : HostKind.Local,
    dismissed: { read: () => platform.stored(Stored.CloudNewer) ?? {}, keep: (all) => void platform.store(Stored.CloudNewer, all) },
    post: (view) => void post({ kind: ToView.CloudNewer, view })
  });
  const carry = carrySession({ api: platform.carry, enabled: () => platform.settings()[SettingKey.CarryOn] === true, launcher: platform.launcher, workspace: () => workspace, projectId: () => projects.projectId(), git: execGit, post: (view) => void post({ kind: ToView.Carry, view }) });
  const teams = teamsHost({ api: platform.teams, signedIn: async () => Boolean(await platform.account.read()), shown: (list) => post({ kind: ToView.Teams, teams: list, manageUrl: platform.teams?.teamUrl ?? null }), openExternal: platform.openExternal, reseen: projects.reseen });
  const profile = profileHost({ api: platform.teams, signedIn: async () => Boolean(await platform.account.read()), store: platform.profile ?? memoryProfileStore(), now: Date.now, shown: (view) => post({ kind: ToView.Profile, profile: view }), invited: (results) => post({ kind: ToView.TeamInvited, results }), onanswered: (answers) => profileChoices(answers).forEach((choice) => usage?.track(UsageKind.OnboardingStep, { step: OnboardingStep.Profile, outcome: 'completed', choice })), onskipped: () => usage?.track(UsageKind.OnboardingStep, { step: OnboardingStep.Profile, outcome: 'skipped' }) });
  const github = githubHost({ api: platform.teams, signedIn: async () => Boolean(await platform.account.read()), shown: (menu) => post({ kind: ToView.Github, menu }), openExternal: platform.openExternal });
  let lastImpact: string | undefined;
  let welcomePhase: WelcomePhase | null = null;
  usage?.begin();

  const shellAt = async (dir: string) => shellOf(await readFile(join(dir, 'package.json'), 'utf8').catch(() => ''), await readdir(dir).catch(() => []));

  async function postSettings() {
    const framework = running?.plan.framework ?? 'unknown';
    const styling = await stylingOf(root, stylingChoice());
    if (!projectSeen && framework !== 'unknown') {
      projectSeen = true;
      usage?.track(UsageKind.ProjectDetected, { styling: styling === Styling.Tailwind ? 'tailwind' : 'plain_css' });
    }
    awake.poke();
    await post({ kind: ToView.Settings, values: platform.settings(), facts: { version: platform.version, framework, styling }, shell: await shellAt(join(root, running?.plan.appDir ?? '')) });
  }

  async function postSession() {
    const view = await book?.view();
    if (view) {
      await post({ kind: ToView.Session, view });
    }
  }

  async function applySession(): Promise<EditReply> {
    const out = await book?.apply();
    out && (await platform.notify(out.ok ? appliedText(out) : `Could not apply: ${out.reason}`));
    await gitChanges.refresh();
    await postSession();

    return !out ? { outcome: EditOutcome.Failed, text: 'There is no session.' } : out.ok ? { outcome: EditOutcome.Done, text: appliedText(out) } : { outcome: EditOutcome.Failed, text: out.reason };
  }

  const settingsNoticeSeen = () => platform.stored<boolean>(Stored.SettingsNotice) === true;

  async function showSettings() {
    const guard = await settingsNow;
    const unsafe = guard !== null && !settingsNoticeSeen() && (await settingsUntracked(root));
    await post({ kind: ToView.SettingsBackups, snapshots: guard ? await guard.list() : [], unsafe });
  }

  async function restoreSettings(id: string) {
    const guard = await settingsNow;
    await guard?.restore(id);
    await platform.notify('Feega settings restored.');
    await showSettings();
  }

  async function dismissSettingsNotice() {
    await platform.store(Stored.SettingsNotice, true);
    await showSettings();
  }

  async function discardSession() {
    reverted();
    await edited(await guarded(Reason.Discard, () => edits.discardSession()), null, Replay.History);
  }

  let blastNext: Blast | null = null;
  let lastRows: ChangeRow[] = [];
  type Ledger = { authors: Map<number, string>; reviews: Map<number, { summary: string; diffs: FileDiff[] }>; blasts: Map<number, Blast>; texts: Map<number, TextChange>; looks: Map<number, Look>; shots: ReturnType<typeof captureRegistry>; shotsLoaded: Promise<unknown>; reviewing: ReturnType<typeof reviewHost> };
  const ledgers = new Map<string, Ledger>();

  function ledgerAt(dir: string): Ledger {
    const shots = captureRegistry({ store: diskShotStore(join(dir, VISUAL_DIR)) });

    return {
      authors: new Map<number, string>(),
      reviews: new Map<number, { summary: string; diffs: FileDiff[] }>(),
      blasts: new Map<number, Blast>(),
      texts: new Map<number, TextChange>(),
      looks: new Map<number, Look>(),
      shots,
      shotsLoaded: shots.load(),
      reviewing: reviewHost({
        row: (id) => lastRows.find((row) => row.id === id),
        shot: async (id) => (await ledger.shotsLoaded, shots.get(id)),
        ask: async (prompt, images) => ai.send(prompt, null, images),
        changed: () => void postHistory()
      })
    };
  }

  const ledgerHere = (history: History) => {
    const kept = ledgers.get(root);
    if (kept && history === History.Restore) {
      return kept;
    }
    const made = ledgerAt(root);
    ledgers.set(root, made);

    return made;
  };
  let ledger = ledgerHere(History.Restore);

  function reviewed(change: Change): { summary: string; diffs: FileDiff[]; blast?: Blast } {
    if (!ledger.reviews.has(change.id)) {
      ledger.reviews.set(change.id, reviewOf(change, edits.changesOf(change.id)));
    }
    const blast = ledger.blasts.get(change.id);
    const text = ledger.texts.get(change.id);
    const review = ledger.reviewing.of(change.id);

    return { ...ledger.reviews.get(change.id)!, ...(blast ? { blast } : {}), ...(ledger.shots.has(change.id) ? { shots: true } : {}), ...(text ? { text } : {}), ...(review ? { review } : {}) };
  }

  let historyTurn: Promise<unknown> = Promise.resolve();

  function postHistory(): Promise<void> {
    const turn = historyTurn.then(writeHistory, writeHistory);
    historyTurn = turn;

    return turn;
  }

  async function writeHistory() {
    await ledger.shotsLoaded.catch(() => undefined);
    lastRows = edits.history().map((change) => ({ ...change, ...reviewed(change), project: app ?? undefined, by: ledger.authors.get(change.id), agent: change.prop === AGENT_PROP }));
    const reached = reaches();
    checkpointsNow.changed();
    await post({ kind: ToView.History, changes: lastRows, canUndo: reached.some((r) => r.undo !== null), canRedo: reached.some((r) => r.redo !== null) });
    await Promise.allSettled([platform.store(Stored.History, edits.snapshot()), postSession(), ignoredProblems(root).then((entries) => post({ kind: ToView.Ignored, entries }))]);
  }

  async function editDetails(out: Written & { ok: true }, ask: EditAsk | null, replay: Replay): Promise<EditDetails> {
    const styling = await stylingOf(root, stylingChoice());
    const impactClass = lastImpact;
    lastImpact = undefined;

    return {
      ...linesOf(out.touched ?? []),
      file_ext: fileExtOf(out.path),
      target: ask ? targetOf(ask, styling) : STRUCTURE_TARGETS[editKind],
      prop_category: ask ? propCategoryOf(ask.prop, ask.css) : editCategoryOf(replay === Replay.History ? EditKind.Other : editKind),
      breakpoint: breakpointOf(ask?.breakpoint),
      state: stateOf(ask?.state),
      source: replay === Replay.History ? 'revert' : 'manual',
      impact: impactClass
    };
  }

  async function agentWrote(path: string, content: string, agent: string) {
    const out = await edits.agentWrite(path, content, agent);
    if (!out.ok) {
      throw new Error(out.reason);
    }
    agentEdited(out);
    await postHistory();
    if (agent === REMOTE_AGENT) {
      await post({ kind: ToView.RemoteWrite, path: out.path, agent });
    }

    return edits.latest();
  }

  async function agentApplied(changes: Delta[], by: Authorship): Promise<Applied> {
    const out = await edits.agentApply(changes, by.agent, by.summary);
    if (!out.ok) {
      return { ok: false, reason: out.reason };
    }

    agentEdited(out);
    await postHistory();
    await live.reported(changes.map(({ path }) => posix.relative(running?.plan.appDir ?? '', path)));

    return { ok: true };
  }

  async function rejectedRun(id: string, userId?: string) {
    const chat = runsNow?.list().find((run) => run.id === id)?.chat;
    if (chat && !ai.owns(chat, userId)) {
      return;
    }
    await entry.leave();
    await (chat ? ai.halt(chat) : undefined);
    await runsNow?.reject(id);
  }

  const authored = ({ origin, task }: { origin?: MessageOrigin; task?: TaskCard }): Sender | undefined => (origin === MessageOrigin.Feega ? { origin, task } : undefined);

  const sentFromPanel = panelSend({ asks, ai, roleOf, authored });

  async function turnUndone(chat: string, id: string) {
    const out = await ai.takeBack(chat, id, edits.turnUndo);
    out?.ok && (await edited(out, null, Replay.History));
  }

  async function agentUndid(change: number) {
    reverted();
    const out = await edits.undoThrough(change);
    agentSteps.undone(change, out.ok);
    if (!out.ok) {
      throw new Error(out.reason);
    }
    await edited(out, null, Replay.History);
  }

  const agentUndoStep = async (stepId: string) => {
    const change = agentSteps.changeOf(stepId);
    if (change !== null) {
      await agentUndid(change).catch(() => undefined);
    }
  };

  function agentEdited(out: Written & { ok: true }) {
    projects.edited();
    void personasNow.edited(out.path);
    const id = edits.latest();
    if (id !== null) {
      aiWrites.add(id);
    }
    usage?.edit(EditKind.Other, { ...linesOf(out.touched ?? []), file_ext: fileExtOf(out.path), prop_category: editCategoryOf(EditKind.Other), source: 'ai', agent: aiAgent });
  }

  function reverted() {
    const id = edits.latest();
    const byAi = id !== null && aiWrites.has(id);
    usage?.track(UsageKind.EditReverted, byAi ? { source: 'ai', agent: aiAgent } : { source: 'manual' });
  }

  const undone = () => (reverted(), edits.undo());

  async function edited(out: Written, ask: EditAsk | null, replay = Replay.Fresh, turns = Turns.Spoil) {
    if (out.ok) {
      if (turns === Turns.Spoil) {
        spoilTurns(root);
        turnsRewrote(root, out.touched ?? []);
      }
      projects.edited();
      void personasNow.edited(out.path);
      if (usage) {
        const tracker = usage;
        void editDetails(out, ask, replay).then((details) => tracker.edit(editKind, details)).catch(() => undefined);
      }
    }
    const written = edits.latest();
    if (out.ok && replay === Replay.Fresh && author && written !== null) {
      ledger.authors.set(written, author.name);
    }
    if (out.ok && replay === Replay.Fresh && blastNext && written !== null) {
      ledger.blasts.set(written, blastNext);
    }
    if (out.ok && replay === Replay.Fresh && written !== null && ask?.prop === LiveProp.Text && ask.was !== undefined && ask.value !== undefined) {
      ledger.texts.set(written, { was: ask.was, now: ask.value });
    }
    const look = ask ? lookOf(ask) : null;
    if (out.ok && replay === Replay.Fresh && written !== null && look) {
      ledger.looks.set(written, look);
    }
    blastNext = null;
    if (out.ok && replay === Replay.Fresh && written !== null) {
      [...histories.values()].forEach((other) => other.edits !== edits && other.edits.forgetRedo());
    }
    usages.invalidate();
    classes.invalidate();
    const saved = ask ? (liveAtOf(ask.at) ?? undefined) : undefined;
    await post(out.ok ? { kind: ToView.Edited, ok: true, change: replay === Replay.Fresh ? (written ?? undefined) : undefined, fromHistory: replay === Replay.History, written: out.written, saved, note: out.note, select: out.selected, selectInstance: out.instance, inject: out.created ? ask?.css : undefined } : { kind: ToView.Edited, ok: false, reason: out.reason, at: out.at });
    await postHistory();
    return out;
  }

  async function iconFetched(m: Extract<HostMessage, { kind: ToHost.IconGet }>) {
    const svg = await mcpIcon(fetch, m.name, m.size, m.stroke).catch((error: Error) => error);
    if (svg instanceof Error) {
      await post({ kind: ToView.Edited, ok: false, reason: svg.message });
      return;
    }
    await edits.svg(m.at, svg, m.inner).then((out) => edited(out, null));
  }

  async function iconsFound(id: number, query: string, at: string) {
    const found = await searchIcons(root, fetch, query, await currentIcon(root, at));
    await post({ kind: ToView.IconResults, id, ...found });
  }

  const iconPreviews = previewQueue(fetch, (name, svg) => post({ kind: ToView.IconPreview, name, svg }));

  async function imageSaved(name: string, bytes: Uint8Array) {
    const out = await copyImage(join(root, running?.plan.appDir ?? ''), name, bytes);
    await post(out.ok ? { kind: ToView.ImageSaved, url: out.url } : { kind: ToView.Edited, ok: false, reason: out.reason });
  }

  async function imagesListed() {
    const appRoot = join(root, running?.plan.appDir ?? '');
    const urls = await listImages(appRoot);
    await post({ kind: ToView.ProjectImages, urls, previews: await previewsOf(appRoot, urls) });
  }

  async function contentUploaded(at: string, name: string, bytes: Uint8Array) {
    const copied = await copyImage(join(root, running?.plan.appDir ?? ''), name, bytes);
    if (!copied.ok) {
      await post({ kind: ToView.Edited, ok: false, reason: copied.reason });
      return;
    }
    await agencyNow().media(at, MediaAttribute.Src, copied.url).then((out) => edited(out, null));
  }

  async function imageReplaced(at: string, name?: string, data?: string) {
    const image = name !== undefined && data !== undefined ? { name, bytes: Buffer.from(data, 'base64') } : await platform.pickImage?.();
    if (image) {
      await edits.image(at, image.name, image.bytes, running?.plan.appDir ?? '').then((out) => edited(out, null));
    }
  }

  async function imageChosen() {
    const image = await platform.pickImage?.();
    if (image) {
      await imageSaved(image.name, image.bytes);
    }
  }

  async function aiImagePicked(forId?: string) {
    const image = await platform.pickImage?.();
    if (image) {
      await post({ kind: ToView.AiImagePicked, name: image.name, data: Buffer.from(image.bytes).toString('base64'), ...(forId !== undefined && { for: forId }) });
    }
  }

  async function imageAdded(at: string, place?: AddPlace) {
    const image = await platform.pickImage?.();
    if (!image) {
      return;
    }
    const copied = await copyImage(join(root, running?.plan.appDir ?? ''), image.name, image.bytes);
    if (!copied.ok) {
      await post({ kind: ToView.Edited, ok: false, reason: copied.reason });
      return;
    }
    await edits.structure({ op: StructureOp.Add, at, add: { kind: AddKind.Image, src: copied.url, place } }).then((out) => edited(out, null));
  }

  const appRootNow = () => plannedRoot(workspace, root, running?.plan.appDir ?? null);
  const variantPreview = variantPreviews({ root: () => root, plan: () => running?.plan ?? null, launcher: () => join(appRootNow(), LAUNCHER_DIR), bridge: () => (running?.launch === Launch.Vite && !running.attached ? PageBridge.Present : PageBridge.Inject) });
  pageVariantsNow = pageVariants({
    root: () => root,
    upstream: () => running?.upstream ?? null,
    supported: () => running !== null && variantsSupported(running.plan.framework),
    proxy: variantPreview.proxy,
    previews: variantPreview.previews,
    write: (route, changes) => edits.page(route, changes)
  });
  const pageVariantsShown = async (refused?: string) => post({ kind: ToView.PageVariants, view: await pageVariantsNow.view(), refused });
  const proposalsNow = proposalInbox(() => root, { has: async (id) => (await listVariants(root)).some((m) => m.id === id), apply: (id) => pageVariantsNow.apply(id), discard: (id) => pageVariantsNow.discard(id) }, undefined, (provider) => helperAllowed(billingOf(provider as AcpId), platform.stored<Record<string, boolean>>(Stored.HelperProviders)?.[provider]));
  const proposalsKnown = new Set<string>();
  let proposalsPrimed = false;
  const proposalsShown = async (refused?: string) => {
    const proposals = await proposalsNow.ready();
    newlyReady(proposalsKnown, proposals, proposalsPrimed).forEach((each) => phone({ kind: PushKind.Proposal, agent: each.agent, proposal: each.id }));
    proposalsPrimed = true;
    post({ kind: ToView.Proposals, proposals, refused, overview: await overviewOf(root, proposals, await proposalsNow.decided()) });
    void swipesShown();
  };
  const sessionStart = new Date().toISOString();
  const toldDecisions = new Set<string>();
  const chatProposalsNow = chatProposals({ root: () => root, route: () => route ?? HOME_ROUTE, supported: () => running !== null && variantsSupported(running.plan.framework), newId: () => randomUUID().slice(0, RUN_ID_CHARS), now: () => new Date().toISOString() });
  const proposalPartsShown = async (id: string, refused?: string) => {
    const out = await proposalsNow.parts(id);
    post({ kind: ToView.ProposalParts, id, ...(out.ok ? { parts: out.parts, reason: refused } : { reason: refused ?? out.reason }) });
  };
  const proposalAccepted = async (id: string, choice?: PartChoice) => {
    const out = await proposalsNow.accept(id, choice);
    if (out.ok) {
      await postHistory();
    }
    await showApp();
    await pageVariantsShown();
    void goalsShown();
    await proposalsShown(out.ok ? undefined : out.reason);
    if (choice) {
      await (out.ok ? swipesShown() : proposalPartsShown(id, out.reason));
    }
  };
  const proposalFixed = async (id: string) => {
    const out = await chatProposalsNow.fix(id);
    await proposalsShown(out.ok ? undefined : out.reason);
  };
  const proposalDiscarded = async (id: string) => {
    const out = await proposalsNow.discard(id);
    await showApp();
    await pageVariantsShown();
    await proposalsShown(out.ok ? undefined : out.reason);
  };
  const proposalUndone = async (id: string) => {
    const out = await proposalsNow.undo(id);
    await showApp();
    await pageVariantsShown();
    await proposalsShown(out.ok ? undefined : out.reason);
  };
  const picturesOfProposal = proposalPictures({
    ready: () => proposalsNow.ready(),
    beforeUrl: () => running?.upstream ?? null,
    afterUrl: async (variant) => (await pageVariantsNow.view()).rows.find((row) => row.id === variant)?.url ?? null,
    render: (base, route) => pageRenderer(realRender(() => base))(route, Viewport.Mobile)
  });
  const SIGNAL_SCAN_MS = 60_000;
  const ANALYTICS_REFRESH_MS = 6 * 3600_000;
  let analyticsTriedAt = 0;
  const analyticsRead = async () => {
    const run = platform.teams?.apps?.runTool;
    if (!run || Date.now() - analyticsTriedAt < ANALYTICS_REFRESH_MS) {
      return;
    }
    analyticsTriedAt = Date.now();
    await recordAnalytics(root, (await routesNow()).map((r) => r.route), run, Date.now());
  };
  const faceNow = faceStore(() => root);
  const faceShown = async () => {
    post({ kind: ToView.FeegoFace, look: await faceNow.load() });
  };
  const routinesNow = routineHost({ root: () => root, wake: () => wakePorts({ root, launcher: platform.launcher, env: process.env }), ask: (offer) => asks.propose(offer), changed: () => void routinesShown() });
  const signalsMemo = factsMemo();
  let projectVersion = () => 0;
  let signalsScanning = false;
  const signalsScanned = () => {
    if (signalsScanning) {
      return;
    }
    signalsScanning = true;
    void analyticsRead()
      .catch(() => undefined)
      .then(() => scan(root, (baseline) => projectFacts({ root, routes: async () => (await routesNow()).map((r) => r.route), git: runnerOf('git'), now: Date.now, memo: signalsMemo, version: () => projectVersion() }, baseline), routinesNow.signals))
      .catch(() => undefined)
      .finally(() => (signalsScanning = false));
  };
  signalsScanned();
  const signalsTimer = setInterval(signalsScanned, SIGNAL_SCAN_MS);
  signalsTimer.unref();
  const zonedRoutines = async (zone?: string) => {
    if (zone && process.env[HOST_ENV] === CLOUD_SANDBOX_HOST) {
      await routinesNow.zoned(zone);
    }

    return routinesShown();
  };
  const routinesShown = async (note?: string) => {
    const names = eventNamesOf(await platform.teams?.apps?.triggers?.().catch(() => null));
    const routines = (await routinesNow.list()).map((view) => rowOf(view, names));
    awakeBy(TurnSource.Routines, routines.map(({ id, running }) => ({ id, running, waiting: false })));

    return post({ kind: ToView.Routines, routines, problems: await routinesNow.problems(), note });
  };
  const outgoing = outboxOf({
    root: () => root,
    deliver: gmailDelivery(async (tool, args) => (platform.teams?.apps ? platform.teams.apps.runTool(tool, args) : { successful: false, error: 'Gmail is not connected' })),
    now: Date.now,
    newId: () => randomUUID().slice(0, EDIT_ID_CHARS)
  });
  const notes = noteStore({ root: () => root, now: Date.now, newId: () => randomUUID().slice(0, EDIT_ID_CHARS) });
  void outgoing.recover().catch(() => undefined);
  const swipesNow = swipesSession({
    root: () => root,
    now: Date.now,
    proposals: {
      ready: () => proposalsNow.ready(),
      shapes: async (ready) => (await overviewOf(root, ready, [])).shape,
      accept: async (id) => {
        const out = await proposalsNow.accept(id);
        await showApp();
        await pageVariantsShown();
        void goalsShown();
        await proposalsShown();

        return out;
      },
      discard: async (id) => {
        const out = await proposalsNow.discard(id);
        await showApp();
        await pageVariantsShown();
        await proposalsShown();

        return out;
      },
      undo: async (id) => {
        const out = await proposalsNow.undo(id);
        await showApp();
        await pageVariantsShown();
        void goalsShown();
        await proposalsShown();

        return out;
      }
    },
    runs: { list: () => runsNow?.list() ?? [], approve: async (id) => void (await runsNow?.approve(id)), reject: async (id) => void (await runsNow?.reject(id)) },
    offers: { pending: async () => (await fileBook(() => root).load()).pending, heard: (agent, text) => asks.heard(agent, text) },
    routines: async () => (await routinesNow.list()).map((view) => rowOf(view)),
    flowFindings: async () => (await loadFlows(root, () => Promise.resolve(null))).flatMap(({ flow }) => (flow.findings ?? []).map((finding) => ({ flow: flow.name, finding, box: flow.steps[finding.step]?.box ?? null }))),
    outgoing,
    notes,
    say: (chat, text) =>
      new Promise((done) => {
        ai.send(text, null, [], chat, undefined, [], undefined, () => done({ ok: true })).then(
          (out) => done('error' in out ? { ok: false, reason: out.error } : { ok: true }),
          (error: Error) => done({ ok: false, reason: error.message })
        );
      }),
    task: async (agent, text) => {
      const defs = await withTeam(root, firstProvider(), team);
      const def = defs.find((each) => each.slug === agent || each.name === agent) ?? defs[0];
      if (!def) {
        throw new Error('No agent is set up to take this.');
      }
      await ai.task(def.slug, text, [], undefined);
    },
    openChat: (card) => post({ kind: ToView.SwipesChange, card })
  });
  const cardAllowed = async (card: DeckCard, userId?: string): Promise<boolean> => {
    const chat = await swipesNow.chatOf(card);

    return !chat || ai.present(chat, userId);
  };
  const chatGone = async (card: DeckCard): Promise<boolean> => {
    const chat = await swipesNow.chatOf(card);

    return chat !== undefined && !(await ai.exists(chat));
  };
  const runAllowed = (id: string, userId?: string): boolean => {
    const chat = runsNow?.list().find((run) => run.id === id)?.chat;

    return !chat || ai.owns(chat, userId);
  };
  const marksNow = inboxMarks(() => root);
  let swipesAsked = 0;
  const swipesShown = async () => {
    swipesAsked += 1;
    const asked = swipesAsked;
    const cards = await swipesNow.deck();
    const marks = await marksNow.load();
    if (asked === swipesAsked) {
      post({ kind: ToView.Swipes, cards, marks });
    }
  };
  const swipesDecided = async (rid: string, work: () => Promise<{ ok: true } | { ok: false; reason: string }>) => {
    const out = await work();
    post({ kind: ToView.SwipesOutcome, rid, ok: out.ok, ...(out.ok ? {} : { reason: out.reason }) });
    await swipesShown();
  };
  const cardDecided = async (rid: string, card: DeckCard, userId: string | undefined, work: () => Promise<{ ok: true } | { ok: false; reason: string }>) => {
    const allowed = await cardAllowed(card, userId);

    return swipesDecided(rid, allowed ? work : async () => ({ ok: false, reason: (await chatGone(card)) ? CHAT_GONE : NOT_YOURS }));
  };
  const outboxPrepared = async (ask: { chat: string; app: string; title: string; to: string; subject: string; body: string }) => {
    if (ask.app !== OutboxApp.Gmail) {
      return { outcome: 'refused' as const, note: 'Only Gmail messages can be prepared for now.' };
    }
    try {
      await outgoing.prepare({ app: OutboxApp.Gmail, title: ask.title, to: ask.to, subject: ask.subject, body: ask.body, agent: (await ai.nameOf(ask.chat)) ?? 'agent' });
    } catch (error) {
      return { outcome: 'refused' as const, note: (error as Error).message };
    }
    void swipesShown();

    return { outcome: 'prepared' as const, note: 'Ready for the user to approve in the Inbox. It is not sent.' };
  };
  const inboxPosted = async (ask: InboxPost): Promise<InboxReply> => {
    try {
      await notes.post({ ...ask, agent: (await ai.nameOf(ask.chat)) ?? 'agent' });
    } catch (error) {
      return { outcome: 'refused', note: (error as Error).message };
    }
    void swipesShown();

    return { outcome: 'posted', note: 'It waits in the Inbox. The answer comes back to this chat as a message: do not wait for it.' };
  };
  const routineSwitched = async (id: string, enabled: boolean) => {
    await routinesNow.setEnabled(id, enabled);
    await routinesShown();
  };
  let routinesWatching = watchUnder(ROUTINES_DIR)(root, () => void routinesShown());
  const routinesStop = routinesNow.start();
  let proposalsWatching = watchUnder(PROPOSALS_DIR)(root, () => void proposalsShown());
  let inboxWatching = watchUnder(NOTES_DIR)(root, () => void swipesShown());
  const boardsMoved = () => void post({ kind: ToView.BoardsChanged });
  let boardsWatching = watchUnder(BOARDS_DIR, isSavedPicture)(root, boardsMoved);
  let asksWatching = watchUnder(SIGNALS_DIR)(root, proposalsHeard);
  proposalsHeard();
  const pageVariantsMoved = async () => {
    const before = pageVariantsNow.active();
    await pageVariantsShown();
    await proposalsShown();
    if (pageVariantsNow.active() !== before) {
      await showApp();
    }
  };
  let variantsWatching = pageVariantsNow.watch(() => void pageVariantsMoved());
  const pageVariantShared = async (id: string, shared: boolean) => {
    try {
      await pageVariantsNow.share(id, shared);
    } catch (error) {
      await pageVariantsShown((error as Error).message);
      return;
    }
    await pageVariantsShown();
  };
  const pageVariantChosen = async (choose: () => Promise<unknown>) => {
    try {
      await choose();
    } catch (error) {
      await pageVariantsShown((error as Error).message);
      return;
    }
    await showApp();
    await pageVariantsShown();
  };
  const pageVariantApplied = async (id: string) => {
    const out = await pageVariantsNow.apply(id);
    if (out.ok) {
      await postHistory();
    }
    await showApp();
    await pageVariantsShown(out.ok ? undefined : out.reason);
  };
  const pageVariantSaved = async (id: string, route: string, shared: SharedChoice, dynamic?: DynamicChoice) => {
    const out = await pageVariantsNow.toPage(id, route, shared, dynamic);
    if (!out.ok) {
      await pageVariantsShown(out.reason);
      return;
    }
    await postHistory();
    await showApp();
    await post({ kind: ToView.PageCreated, route: out.route });
    await routesShown();
    await pageVariantsShown();
  };
  const runtime = routeRuntime({
    base: () => running?.upstream ?? null,
    enabled: () => platform.settings()[SettingKey.RouteGenerators] !== false,
    files: async () => generatorPages(await listedFiles(appRootNow())),
    shown: async (routes) => {
      live.routesSent(routes);
      await post({ kind: ToView.Routes, routes });
    }
  });
  const routesListed = versioned<Awaited<ReturnType<typeof listRoutes>>>({ version: () => projectVersion(), scope: appRootNow, stamp: () => sourceStamp(appRootNow()) });
  const routesNow = async () => runtime.overlay(await routesListed(() => listRoutes(appRootNow())));
  const usersOfFile = async (file: string) => {
    const appDir = running?.plan.appDir ?? '';
    return (await usages.usersOf(posix.join(appDir, file))).map((site) => posix.relative(appDir, site.file));
  };
  const componentsListed = versioned<Awaited<ReturnType<typeof listComponents>>>({ version: () => projectVersion(), scope: appRootNow, stamp: () => sourceStamp(appRootNow()) });
  const componentsNow = () => componentsListed(() => listComponents(appRootNow(), usersOfFile));
  let componentScans = 0;
  const live = projectLive({ appRoot: appRootNow, routes: routesNow, components: componentsNow, post, touched: (files) => (void runtime.touched(files).catch(() => undefined), files.some((file) => !file.startsWith(FEEGA_FILES)) && (revived.edited(), arrival?.heard())) });
  projectVersion = live.version;

  async function routesShown(): Promise<void> {
    const at = root;
    const fast = runtime.overlay(await listRoutesFast(appRootNow()));
    if (root !== at) {
      return routesShown();
    }
    await post({ kind: ToView.Routes, routes: fast });
    const routes = await routesNow();
    if (root !== at) {
      return routesShown();
    }
    live.routesSent(routes);
    live.watch();
    await post({ kind: ToView.Routes, routes });
    void runtime.run(routes).catch(() => undefined);
  }

  const componentsScanned = versioned<Awaited<ReturnType<typeof scanComponents>>>({ version: () => projectVersion(), scope: appRootNow, stamp: () => sourceStamp(appRootNow()) });
  const examplesHeld = new WeakMap<object, Map<string, ReturnType<Awaited<ReturnType<typeof scanComponents>>['examplesOf']>>>();
  const examplesCached = (scan: Awaited<ReturnType<typeof scanComponents>>, row: Parameters<Awaited<ReturnType<typeof scanComponents>>['examplesOf']>[0]) => {
    const held = examplesHeld.get(scan) ?? new Map();
    examplesHeld.set(scan, held);
    const key = `${row.file}\0${row.name}`;
    held.has(key) || held.set(key, scan.examplesOf(row));

    return held.get(key)!;
  };

  async function componentsShown() {
    const mine = ++componentScans;
    const scan = await componentsScanned(() => scanComponents(appRootNow(), usersOfFile));
    const { rows } = scan;
    live.componentsSent(rows);
    live.watch();
    await post({ kind: ToView.Components, components: rows });
    for (const row of rows) {
      const examples = await examplesCached(scan, row);
      if (mine !== componentScans) {
        return;
      }
      await post({ kind: ToView.ComponentExamples, file: row.file, name: row.name, examples });
    }
  }

  const previewsNow = () => componentPreviews({ root: appRootNow(), store: diskPreviewStore(appRootNow()) });

  async function libraryShown() {
    const catalog = (await platform.library?.()) ?? null;
    await post({ kind: ToView.Library, items: catalog ? entriesOf(catalog) : [] });
  }

  const proPrompts: Record<ProRefusal, { text: string; action: string; accept: () => unknown }> = {
    [ProRefusal.SignIn]: { text: SIGN_IN_FOR_PRO, action: SIGN_IN, accept: () => startSignIn() },
    [ProRefusal.Plan]: { text: INCLUDED_IN_CLOUD, action: SEE_PRICING, accept: () => platform.openExternal(PRICING_URL) }
  };

  async function proPrompted(refusal: ProRefusal | null) {
    if (!refusal) {
      return;
    }
    const prompt = proPrompts[refusal];
    if (await platform.warn(prompt.text, prompt.action)) {
      await prompt.accept();
    }
  }

  async function libraryInserted(m: Extract<HostMessage, { kind: ToHost.LibraryInsert }>) {
    const ask = insertAskOf((await platform.library?.()) ?? null, m.id);
    if (!ask.ok) {
      await edited(ask, null);
      return;
    }
    const ready = ask.pro ? await proItemFor(ask.item, await readFile(join(root, 'package.json'), 'utf8').catch(() => null), platform.proFiles) : { ok: true as const, item: ask.item };
    const out: Written = ready.ok ? await edits.library(m.at, m.place, ready.item, ask.tokens) : ready;
    await edited(out, null);
    if (out.ok) {
      usage?.track(UsageKind.LibraryInsert, { tier: ask.pro ? 'pro' : 'free', library_item: identifierOf(m.id), library_category: ask.category });
    }
    if (!ready.ok && ready.refusal) {
      void proPrompted(ready.refusal);
    }
  }

  async function componentInserted(m: Extract<HostMessage, { kind: ToHost.ComponentInsert }>) {
    await edited(await edits.component(m.at, m.place, { file: m.file, name: m.name }), null);
  }

  async function pageCreated(m: Extract<HostMessage, { kind: ToHost.NewPage }>) {
    const packageJson = await readFile(join(root, 'package.json'), 'utf8').catch(() => null);
    const pro: ProParts = (item) => proItemFor(item, packageJson, platform.proFiles);
    const made = await newPage(reader(root), { route: m.route, item: m.item, catalog: (await platform.library?.()) ?? null, pro });
    if (!made.ok) {
      await edited(made, null);
      void proPrompted(made.refusal ?? null);
      return;
    }
    const out = await edits.page(made.route, made.changes);
    await edited(out, null);
    if (out.ok) {
      await post({ kind: ToView.PageCreated, route: made.route });
      await routesShown();
    }
  }

  function installOffered(now: Running, packages: string[]) {
    const { plan } = now;
    const hooks = { log: (line: string) => platform.log(line), installing: () => undefined, waiting: () => undefined, install: InstallPolicy.Auto, spawned: () => undefined, declined: () => undefined, signal: new AbortController().signal };
    return offerInstall(
      {
        command: plan.install.join(' '),
        confirm: (question, yes) => platform.confirm(question, yes),
        install: () => install(join(root, plan.installDir), plan.install, hooks, plan.why),
        say: (text) => post({ kind: ToView.Status, text })
      },
      packages
    );
  }

  const pluginRun = pluginCalls({
    get root() {
      return root;
    },
    appDir: () => running?.plan.appDir ?? '',
    propose: async (proposal, appDir) => {
      const out = await edits.proposal(proposal, appDir).then((written) => edited(written, null));
      const packages = dependenciesOf(proposal);
      if (out.ok && packages.length && running) {
        void installOffered(running, packages);
      }
      return out;
    },
    fetch
  });

  const pluginDry = dryRunLink(post);
  const pluginList = platform.plugins
    ? pluginsSession({ host: { root: platform.plugins.root, project: root, dev: () => platform.plugins!.dev().map((folder) => resolve(root, folder)) }, post, notify: platform.notify, onInstalled: () => usage?.track(UsageKind.PluginInstalled), dry: pluginDry.ask })
    : null;

  const gitHere: GitRun = async (args) => (platform.git ? platform.git(root)(args) : { code: GIT_MISSING, out: '', err: '' });
  const screenVersion = branchVersion({ run: gitHere, folder: () => root });
  const showVersion = async () => {
    const version = await screenVersion.latest();
    version !== undefined && (await post({ kind: ToView.Version, version }));
  };
  const gitChanges = gitPanel({ cloud: process.env.FEEGA_CLOUD_PROJECT || null, opened: () => platform.stored<Prefs>(Stored.Prefs)?.gitOpen ?? false, run: gitHere, post, rows: () => edits.history(), shown: showVersion });
  const localBranches = gitBranches({ run: gitHere, open: platform.openProject });
  const branchesNow = branchHost({
    branches: localBranches,
    post,
    moved: async () => {
      await showApp();
      await gitChanges.refresh();
    }
  });
  const ghRunner = runnerOf('gh');
  const refsNow = gitRefs({ root: () => root, git: runnerOf('git'), gh: ghRunner, now: Date.now });
  const ghHere: GitRun = async (args) => {
    const done = await ghRunner.run(root, args);

    return { code: done.code, out: done.out.toString('utf8'), err: done.err };
  };
  const treeDirOf = async (path: string) => join(path, (await gitHere(['rev-parse', '--show-prefix'])).out.trim());
  const runAt = (path: string) => runsNow?.list().find((run) => runsNow.enterable(run.id)?.dir === path);
  const treeMoving = (state: TreeSwitch) => void post({ kind: ToView.TreeSwitch, state });
  const openTree = async (path: string) => {
    const dir = await treeDirOf(path);
    const run = runAt(dir);
    if (run) {
      return entry.enter(run.id);
    }
    if (workspace === dir) {
      return undefined;
    }

    await entry.leave();

    return switching(previewReady(path) ? () => undefined : treeMoving, null, () => useTree(dir === project ? null : dir));
  };
  const treeChats = () => ai.rows().map((row) => ({ id: row.id, title: row.title || 'New chat', at: row.updatedAt, running: row.running, cwd: row.cwd ?? root }));
  const visitBranch = branchVisit({
    git: gitHere,
    inProject: () => workspace === project,
    working: ai.working,
    dirty: localBranches.dirty,
    switchHere: branchesNow.switchBranch,
    copy: platform.peeks ? (branch) => platform.peeks!(project).checkoutOf(branch) : null,
    open: openTree
  });
  const showBranch = async (branch: string) => {
    const result = await treesNow.visit(branch);
    await (result && branchesNow.tell(result));
  };
  const treesNow = treesHost({
    git: gitHere,
    gh: ghHere,
    here: () => root,
    chats: treeChats,
    runs: () => runsNow?.list() ?? [],
    post,
    previews: treePreviews,
    peeks: platform.peeks ? { ...platform.peeks(project), unpeek: (path) => platform.peeks!(project).unpeek(path) } : null,
    forgotten: async (path) => {
      const run = runAt(path);
      const chat = run?.chat;
      await (chat ? ai.halt(chat) : undefined);
      await (run ? runsNow?.reject(run.id) : undefined);
    },
    open: openTree,
    visit: visitBranch,
    task: async (prompt, agent, placed) => {
      const text = prompt.trim();
      if (!text) {
        return { outcome: BranchOutcome.Failed, text: 'Type what the agent should do.' };
      }
      if (!runsNow) {
        return { outcome: BranchOutcome.Failed, text: 'Agent worktrees are not available here.' };
      }

      const checkout = await runsNow.begin(agent, text);
      if (!checkout) {
        return { outcome: BranchOutcome.Failed, text: 'There is no commit to branch from yet. Commit once, then start a task.' };
      }

      await placed();

      aiAgent = agent;
      aiStats?.started(agent);
      const chat = await ai.start(agent as AcpId, null, (id) => runsNow.attach(checkout.id, id));
      if (!chat) {
        await runsNow.reject(checkout.id);

        return { outcome: BranchOutcome.Failed, text: 'The agent did not start.' };
      }

      aiStats?.sent();
      void ai.send(text, null, [], chat);

      return { outcome: BranchOutcome.Done, text: `Started an agent on ${checkout.branch}.` };
    }
  });
  const prWatching = prConflicts({ run: async (args) => (platform.git ? platform.git(root)(args) : { code: GIT_MISSING, out: '', err: '' }), pull: async (repo, branch) => (platform.teams?.pull ? platform.teams.pull(repo, branch) : null), post });
  const remoteWatching = remoteWatch({
    tick: async () => {
      const fetched = await gitChanges.fetchRemote();
      if (fetched === FetchOutcome.Fetched) {
        await prWatching.refresh();
      }

      return fetched !== FetchOutcome.Failed;
    },
    later: (ms, run) => {
      const timer = setTimeout(run, ms);
      timer.unref();

      return () => clearTimeout(timer);
    }
  });
  const refreshGit = async () => {
    remoteWatching.start();
    await gitChanges.refresh();
  };
  async function agentFixes(agent: AcpId, author?: string) {
    return agentHandedOff(agent, await gitChanges.fixPrompt(), undefined, undefined, undefined, author);
  }
  async function agentHandedOff(agent: AcpId, prompt: string | null, brief?: string, started?: (chat: string | undefined) => void, first?: { images: Picture[]; files: Attached[]; heard: () => void }, author?: string) {
    if (!prompt) {
      return;
    }
    aiAgent = agent;
    aiStats?.started(agent);
    await ai.start(agent, null, undefined, undefined, undefined, author);
    started?.(ai.activeId());
    aiStats?.sent();
    await ai.send(prompt, null, first?.images ?? [], undefined, undefined, first?.files ?? [], brief, first?.heard, author, agent);
  }

  const startedFromRequest = readFirstRequest(root) !== null;
  const newProjectPrefs = startedFromRequest ? designPrefsFor(platform.stored<Prefs>(Stored.Prefs) ?? undefined) : null;
  newProjectPrefs && void platform.store(Stored.Prefs, newProjectPrefs);

  function showFirstRequest() {
    const first = readFirstRequest(root);
    first && post({ kind: ToView.ShowChat, chat: '', ask: first.request });
  }

  let firstChat: string | null = null;

  const authorOfRow = (row: { author?: string }): string | undefined => row.author ?? platform.keeper;

  const startedIn = async (m: Extract<HostMessage, { kind: ToHost.AiStart }>, author?: string) => {
    const placing = whereOf(m.project, await projectRoots(), () => makeFreeFolder(userHome));
    if (placing.kind === Where.Refused) {
      return post({ kind: ToView.AiChat, chat: null, request: m.request, state: AiState.Idle, items: [], modes: [], mode: null, configs: [], refused: placing.project });
    }

    return ai.hold(m.agent, await roleOf(m.slug), m.request, placing.kind === Where.Folder ? placing.folder : undefined, m.newChat ? StartKind.NewChat : StartKind.Opening, author);
  };

  const adoptedIn = (m: Extract<HostMessage, { kind: ToHost.AiAdopt }>, author?: string) => {
    const cwd = isFree(root) ? makeFreeFolder(userHome) : undefined;
    const pictures = m.items.some((item) => item.role === 'user' && (item.images?.length ?? 0) > 0);

    return pictures ? ai.adoptPictures(m.agent, m.items, m.request, cwd, m.chat, author) : Promise.resolve(ai.adopt(m.agent, m.items, m.request, cwd, m.chat, author));
  };

  const firstRequestChat = (agent: AcpId, author?: string): string | null => (ai.rows().some((row) => row.id === firstChat && row.agent === agent && (author === undefined || authorOfRow(row) === author)) ? firstChat : null);

  let handingFirst = false;

  async function firstRequestHandedOff(userId?: string) {
    const first = readFirstRequest(root);
    if (!first || handingFirst) {
      return;
    }
    handingFirst = true;
    noteAsk(firstChat ?? undefined);
    await welcomeOf(userId).close();
    const { images = [], files = [] } = first;
    const extras = { images, files, heard: () => dropFirstRequest(root) };
    const brief = first.prompt || undefined;
    const known = ai.rows().find((row) => row.id === firstChat && (userId === undefined || authorOfRow(row) === userId));
    const sent = known ? ai.send(first.request, null, images, known.id, undefined, files, brief, extras.heard, userId) : agentHandedOff(first.agent, first.request, brief, (started) => (firstChat = started ?? null), extras, userId);
    await sent.finally(() => (handingFirst = false));
    const chat = ai.activeId();
    chat && (ai.dropEmpty(chat), ai.open(chat));
    await live.reported([FIRST_REQUEST_FILE]);
  }

  function joinedFirst(m: Extract<HostMessage, { kind: ToHost.AiSend }>, userId?: string): boolean {
    const owner = firstChat === null ? undefined : ai.rows().find((row) => row.id === firstChat);
    const mine = owner !== undefined && (userId === undefined || authorOfRow(owner) === userId);
    const first = mine && !handingFirst && (m.chat ?? firstChat) === firstChat ? readFirstRequest(root) : null;
    if (!first) {
      return false;
    }
    const request = m.text === first.request ? first.request : `${first.request}\n\n${m.text}`;
    writeFirstRequest(root, { ...first, request, images: [...(first.images ?? []), ...m.images], files: [...(first.files ?? []), ...(m.files ?? [])] });
    void firstRequestHandedOff(userId);

    return true;
  }

  const invite = inviteHost({
    api: platform.teams?.invite,
    signedIn: async () => Boolean(await platform.account.read()),
    feega: platform.teams?.invite?.origin ?? CLOUD_BASE,
    files: diskFiles(root),
    git: gitFacts(async (args) => (platform.git ? platform.git(root)(args) : { code: GIT_MISSING, out: '', err: '' })),
    write: async (edit) => agentWrote(edit.path, edit.content, INVITE_AGENT).then(() => ({ ok: true as const }), (error: Error) => ({ ok: false as const, reason: error.message })),
    openExternal: platform.openExternal,
    prepared: (state, problem) => post({ kind: ToView.InvitePrepared, state, problem }),
    account: (account) => post({ kind: ToView.InviteAccountState, account }),
    step: (report) => post({ kind: ToView.InviteStep, report }),
    done: (studio) => post({ kind: ToView.InviteDone, studio })
  });
  const handoffNow = async () => {
    const teams = platform.teams;
    const git = async (args: string[]) => (platform.git ? platform.git(root)(args) : { code: GIT_MISSING, out: '', err: '' });

    return handoffFacts({
      signedIn: async () => Boolean(await platform.account.read()),
      files: diskFiles(root),
      feega: teams?.invite?.origin ?? CLOUD_BASE,
      studio: async () => {
        const found = teams?.siteEdit && teams.invite ? await teamMode({ api: teams.siteEdit, git, root }).site() : null;

        return found && teams?.invite ? teams.invite.studioUrl(found.origin) : null;
      },
      role: async () => (teams?.invite ? (await teams.invite.status()).role : null)
    });
  };
  const saveRule = async (line: string) => {
    await appendDesignRule(root, line);
    await post({ kind: ToView.AuditPaths, paths: auditedPaths(await filesIn(root)) });
  };
  const comments = commentsHost(platform.cloud, post, () => edits.history(), saveRule);
  const contentNow = () =>
    contentHost({
      root,
      team: platform.teams?.siteEdit && teamMode({ api: platform.teams.siteEdit, git: async (args) => (platform.git ? platform.git(root)(args) : { code: GIT_MISSING, out: '', err: '' }), root }),
      edits: { edit: (ask) => edits.edit(ask), attribute: (at, name, value) => edits.attribute(at, name, value), link: (at, edit) => edits.link(at, edit), agentWrite: (path, text, agent) => edits.agentWrite(path, text, agent) },
      editsAt: (dir) => fileEdits(dir),
      git: async (args) => (platform.git ? platform.git(root)(args) : { code: GIT_MISSING, out: '', err: '' }),
      post,
      today: () => new Date().toISOString().slice(0, DATE_CHARS),
      author: (by) => ({ name: by?.name ?? author?.name ?? CONTENT_AUTHOR, email: CONTENT_EMAIL })
    });
  const EXTERNAL_SHOT_MS = 30000;
  const shootExternal = externalShot({ launch: bundledLauncher(platform.launcher), targets: browserTargets(), timeoutMs: EXTERNAL_SHOT_MS });
  const checkpointsNow = checkpointHost({ root: () => root, git: runnerOf('git'), post, enabled: checkpointsOn, changes: () => lastRows, undoOnly: (ids) => edits.undoOnly(ids), turnWords: titlesOfTurns.of, lang: () => langOf(recentWords.join(' ')), speaks: () => recentWords.join(' '), agentWriting: () => ai.rows().some((row) => row.running) });
  checkpointsNow.watch();
  void checkpointsNow.baseline().catch(() => undefined);
  const flowMapNow = flowMapHost({ root: () => root, post, cacheDir: platform.flowsCacheDir, git: gitHere });
  const flowsNow = flowsHost({ root: () => root, post, replay: replayRecorded(root, replayVia((slug) => viewAsks.ask(AgentAsk.ReplayFlow, false, REPLAY_FLOW_MS, undefined, undefined, slug))), cacheDir: platform.flowsCacheDir, bridgeDir: () => join(appRootNow(), LAUNCHER_DIR) });
  let flowsWatching = flowsNow.watch();
  const externalsNow = externalPages({ bridgeDir: () => join(appRootNow(), LAUNCHER_DIR), upstreamOf: (origin) => hostedUpstream(origin), rootOf: appRootNow });
  const externalsFront = externalFront({ served: () => running, bridgeDir: () => join(appRootNow(), LAUNCHER_DIR), wanted: () => externalsNow.count() > 0, rootOf: appRootNow });
  const externalsShown = async (urls: string[]) => {
    const synced = await externalsNow.sync(urls);
    const fronted = externalsFront.active();
    await post({ kind: ToView.Externals, ...synced });
    if (!fronted && (await externalsFront.url())) {
      await showApp();
    }
  };
  const ownPorts = () => [running?.upstream, running?.url].flatMap((url) => (url && URL.canParse(url) ? [Number(new URL(url).port)] : []));
  const externalOffersShown = async () => post({ kind: ToView.ExternalOffers, offers: await externalOffers(workspace, await factsOf(workspace), ownPorts()) });
  const collectionsNow = collectionsHost({ root: () => root, appRoot: () => join(root, running?.plan.appDir ?? ''), today: () => new Date().toISOString().slice(0, DATE_CHARS), saveImage: copyImage, showImage: previewImage });
  const dataNow = dataHost({ root: appRootNow, fence: () => workspace, appUrl: () => running?.url ?? null, post, pg: realPg, http: realHttp, writes: () => contentNow().writeDecision(), collections: async () => (await collectionsNow.list()).map(({ id, dir }) => ({ id, dir })), connections: { ports: { http: realRemoteHttp, composio: platform.teams?.apps ? (tool, args) => platform.teams!.apps!.runTool(tool, args) : undefined, mcp: mcpPort({ load: () => loadMcp(homedir(), appRootNow()), connect: connectSdk }) }, gate: storedGate({ read: () => platform.stored<Record<string, true>>(Stored.ViewActions) ?? undefined, write: (value) => platform.store(Stored.ViewActions, value), root: appRootNow }) }, fns: { gate: storedFnGate({ read: () => platform.stored<FnEntries>(Stored.ViewFunctions) ?? undefined, write: (value) => platform.store(Stored.ViewFunctions, value), root: appRootNow }) }, pageShares: platform.teams?.pageShares, secrets: storedSecretGate({ read: () => platform.stored<SecretEntries>(Stored.ViewSecrets) ?? undefined, write: (value) => platform.store(Stored.ViewSecrets, value), root: appRootNow }) });
  const navNow = navHost({ root: appRootNow, post });
  const agencyNow = () => agencyContent({ root, edits: { structure: (ask) => edits.structure(ask), attribute: (at, name, value) => edits.attribute(at, name, value) } });
  const agentSteps = agentLog({ post, now: Date.now });
  const NOT_APPROVED = 'The host has not approved this change.';
  const agentFiles = contained(() => root, { read: (path) => reader(root)(path), write: (path, content) => agentWrote(path, content, REMOTE_AGENT) });
  const frameSources = boardSources({ root: () => root, read: (path) => reader(root)(path), ignored: async (path) => (await gitHere(['check-ignore', '-q', '--', path])).code === 0 });
  const approvedWrite = async (path: string, content: string, by: Asker) => {
    if (by !== Asker.Host && (await platform.remoteWrite?.(path)) !== true) {
      throw new Error(NOT_APPROVED);
    }

    return agentFiles.write(path, content);
  };
  const listed = async (folder: string) => ((await realInside(root, folder)) ? (await filesIn(root, folder)).filter((path) => !protectedPath(path, Access.Read)) : []);
  const liveAnswers = hostAnswers({
    root: workspace,
    selection: () => agentContext,
    changes: () => edits.history(),
    screenshot: async () => (await viewAsks.ask(AgentAsk.Screenshot, false))?.png ?? null,
    render: pageRenderer(realRender(() => running?.upstream ?? null)),
    view: async () => (await viewAsks.ask(AgentAsk.Context, false, VIEW_CONTEXT_MS))?.text ?? null,
    pages: routesNow,
    read: agentFiles.read,
    write: approvedWrite,
    files: listed,
    search: (query, folder) => searchProject({ files: listed, read: agentFiles.read }, query, folder),
    undo: agentUndid,
    status: () => ({ project: basename(project), devServer: running ? 'up' : 'down', paused: agentSteps.paused(), changes: edits.history().length }),
    agent: agentSteps
  });
  const forgetOauth = onOauthReady(() => (usage?.track(UsageKind.PreviewSignedIn, { action: SignedVia.Page }), void post({ kind: ToView.Reload })));
  const phoneShown = (view: PhoneView) => post({ kind: ToView.Pair, ...view });
  platform.phone?.changed(() => void platform.phone?.list().then(phoneShown));
  const sharing = shareSession({ platform, workspace, appUrl: () => (running ?? folder)?.url ?? null, projectId: projects.projectId, repo: async () => (await projectFactsOf(execGit, workspace, null)).repo, appState: appStateOf, upgradeShown: () => usage?.track(UsageKind.ShareAction, { action: 'upgrade_shown' }), signIn: async () => ((await startSignIn()) ? SignedIn.Yes : SignedIn.No), hostAnswers: liveAnswers, onTransport: (transport) => usage?.track(UsageKind.ShareAction, { action: shareActionOf(transport) }), post: (message) => (message.kind === ToView.AgentPresence && agentSteps.seen(message.agents), post(message)) });
  sharedNow = () => sharing.outcome().live;

  let accountEpoch = 0;
  let accountShown = '';
  let accountKnown = false;
  let listedApps: AppFilter | null = null;
  let refreshListedApps = async () => {};

  const postAccount = (state: AccountState, email?: string, userId?: string) => {
    const mark = email || userId ? `${state}:${email ?? ''}:${userId ?? ''}` : state;
    if (mark === accountShown) {
      return;
    }
    accountShown = mark;
    const was = signedIn;
    signedIn = state === AccountState.SignedIn;
    if (signedIn !== was) {
      ai.refreshProviders();
      signedIn && accountKnown && void ai.signedIn();
    }
    accountKnown = true;
    return post({ kind: ToView.Account, state, email, ...(userId && { userId }) });
  };

  async function showAccount() {
    const epoch = ++accountEpoch;
    const account = await platform.account.read();
    if (epoch !== accountEpoch) {
      return;
    }
    await postAccount(account ? AccountState.SignedIn : AccountState.SignedOut, account?.user.email, account?.user.id);
  }

  function showAccountAgain() {
    accountShown = '';

    return showAccount();
  }

  async function externalAccount() {
    const was = signedIn;
    await showAccount();
    if (was === signedIn) {
      return;
    }
    await teams.show();
    await github.show();
    await profile.show();
    await sharing.show();
    await refreshListedApps();
  }

  const stopAccountWatch = platform.account.subscribe?.(() => void externalAccount());

  async function startSignIn(provider?: SignInProvider): Promise<boolean> {
    signing?.abort();
    const mine = (signing = new AbortController());
    usage?.track(UsageKind.SignInPrompted);
    await postAccount(AccountState.Waiting);
    const outcome = await signIn({ openBrowser: platform.openExternal, signal: mine.signal, provider });
    if (signing !== mine) {
      return false;
    }
    signing = null;
    if (outcome.end !== SignInEnd.Done) {
      await postAccount(AccountState.Cancelled);
      return false;
    }
    await platform.account.write(outcome.account);
    usage?.signedIn();
    await postAccount(AccountState.SignedIn, outcome.account.user.email, outcome.account.user.id);
    await teams.show();
    await github.show();
    await profile.show();
    await sharing.show();
    await refreshListedApps();
    await platform.notify(`Signed in as ${outcome.account.user.email}`);
    return true;
  }

  async function showNotices() {
    if (!platform.notices) {
      return;
    }

    const notices = await noticesFor(platform.notices, platform.version, Date.now());
    await post({ kind: ToView.Notices, notices, updateHow: platform.notices.updateHow ?? null });
  }

  async function emailAnswered(email: string | null) {
    if (!platform.notices) {
      return;
    }

    await answerEmail(platform.notices.store);
    if (email) {
      await platform.notices.subscribe?.(email).catch((error) => platform.log(`Feega: email not saved: ${error}`));
    }
  }

  const FIRST_DRAW_MS = 600;

  const welcomeShared = platform.projectChoice === ProjectChoice.Host;
  const welcomes = new Map<string, ReturnType<typeof welcomeHost>>();
  const welcomeOf = (userId?: string) => (welcomeShared && userId ? welcomes.get(userId) ?? welcomeMade(userId) : welcome);

  function welcomeMade(userId: string) {
    const kept: { saved?: SavedWelcome } = {};
    const made = welcomeBuilt({ userId, onboarding: personOnboardingStore(root, userId), store: { load: () => kept.saved, save: (saved) => void (kept.saved = saved) } });
    welcomes.set(userId, made);

    return made;
  }

  const welcome = welcomeBuilt({ onboarding: platform.onboarding, store: { load: () => platform.stored<SavedWelcome>(Stored.Welcome), save: (saved) => platform.store(Stored.Welcome, saved) } });

  function welcomeBuilt({ userId, onboarding, store }: { userId?: string; onboarding: typeof platform.onboarding; store: { load: () => SavedWelcome | undefined; save: (saved: SavedWelcome) => unknown } }) {
    return welcomeHost({
    onboarding,
    store,
    inventory: () => inventoryOf(root),
    clues: () => projectClues(root, workspace),
    known: async () => knownOf({ root, figmaTokens: platform.stored<boolean>(Stored.FigmaTokens) }),
    dataFiles: async () => (await dataFacts(root).candidates()).filter(({ format }) => format !== 'markdown').map(({ path }) => path),
    components: async () => (await listComponents(root, async () => [])).map(({ name, file }) => ({ name, file })),
    talked: () => ai.talked(),
    drawn: () => new Promise((done) => setTimeout(done, FIRST_DRAW_MS)),
    note: () => (welcomeShared ? aiNoteOf({ credential: machineCredential(process.env), credits: async () => (await platform.teams?.credits?.()) ?? null }) : Promise.resolve(null)),
    stop: () => ai.endRun(QUICK_ASK_SLUG, userId),
    setup: (text) => ai.setup(QUICK_ASK_SLUG, text, userId),
    exchange: async (typed, reply) => {
      const chat = ai.chatIdOf(QUICK_ASK_SLUG, userId);
      chat ? ai.exchange(chat, typed, reply, { origin: MessageOrigin.User, setup: true }, userId) : await ai.announce(QUICK_ASK_SLUG, reply, userId);
    },
    claim: welcomeClaim(stateDirFor(root), userId),
    shown: (view) => (trackWelcome(view.phase), post({ kind: ToView.Welcome, welcome: view, ...(userId && { for: userId }) }), SETTING_UP.includes(view.phase) || proposalsHeard())
  });
  }

  function trackWelcome(phase: WelcomePhase) {
    if (phase === welcomePhase) {
      return;
    }
    const was = welcomePhase;
    welcomePhase = phase;
    phase === WelcomePhase.New && usage?.track(UsageKind.OnboardingStarted);
    was !== null && phase === WelcomePhase.Ready && usage?.track(UsageKind.OnboardingFinished);
    was === WelcomePhase.New && phase === WelcomePhase.Closed && usage?.track(UsageKind.OnboardingSkipped);
  }


  async function showStarPrompt() {
    await post({ kind: ToView.StarPrompt, allowed: starPromptAllowed(process.env) });
  }

  async function showSupport() {
    await post({ kind: ToView.Support, done: (await platform.support?.read()) ?? [] });
  }

  async function supportAct(item: SupportItem, by: OpensIn = OpensIn.Host) {
    const entry = SUPPORT_ITEMS.find((candidate) => candidate.id === item);
    if (!entry) {
      return;
    }

    if (entry.url && by === OpensIn.Host) {
      await platform.openExternal(entry.url);
    }
    if (entry.text && by === OpensIn.Host) {
      await platform.copyText?.(entry.text);
    }
    await platform.support?.mark(item);
    usage?.track(UsageKind.SupportAction, { item });
    await showSupport();
  }

  async function showAgents() {
    await post({ kind: ToView.Agents, found: platform.agents?.() ?? [] });
  }

  async function showSkillHint() {
    if (platform.skillHint?.surface === HintSurface.Panel && hintDue(platform, [...new Set([root, workspace])])) {
      usage?.track(UsageKind.SkillHintShown);
      await platform.store(Stored.SkillHintShown, true);
      await post({ kind: ToView.SkillHint, command: SKILL_COMMAND });
    }
    if (installedAfterHint(platform, [...new Set([root, workspace])])) {
      usage?.track(UsageKind.SkillInstalled);
      await platform.store(Stored.SkillInstalledSent, true);
    }
  }

  async function showTelemetryNotice() {
    if (await noticeOnce({ platform, surface: NoticeSurface.Editor, env: process.env })) {
      await post({ kind: ToView.TelemetryNotice, text: EDITOR_NOTICE });
    }
  }

  const dismissSkillHint = () => platform.store(Stored.SkillHint, true);

  async function neverSkillHint() {
    await dismissSkillHint();
    await platform.skillHint?.setNever?.();
  }

  async function signOut() {
    await platform.account.clear();
    usage?.signedOut();
    await postAccount(AccountState.SignedOut);
    await teams.show();
    await github.show();
    await profile.show();
    await refreshListedApps();
  }

  async function wiringShown(at: string, instance?: number) {
    await post({ kind: ToView.Wiring, at, instance, wiring: await wiringOf(root, at, instance, { set: await breakpointsOf(root), style: textStyleOf(await stylingOf(root, stylingChoice())) }) });
  }

  const syncSelection = selectionSync({
    reveal: (at) => platform.revealSource?.(root, at),
    enabled: () => platform.settings()[SettingKey.SyncSelection] === true,
    delayMs: SYNC_SELECTION_DELAY_MS
  });

  let agentContext: string | null = null;
  let viewNow: ViewContext | null = null;
  let seeingNow: Seeing | null = null;
  const askedAt = new Map<string, number>();
  let lastAsk = 0;
  const showAnswers = new Map<string, (results: StepResult[]) => void>();
  const noteAsk = (chat: string | undefined) => {
    lastAsk = Date.now();
    chat && askedAt.set(chat, lastAsk);
  };
  async function whoAsks(chat: string | null): Promise<Who> {
    const known = chat !== null && (await ai.nameOf(chat)) !== null;
    const at = chat ? (askedAt.get(chat) ?? lastAsk) : 0;
    const rows = chat === null ? [] : ai.rows();
    const row = chat === null ? undefined : rows.find((one) => one.id === chat);
    const name = row ? chatName(rows, row.id) : '';
    const face = row ? (row.face ?? lookForChat(row.id)) : null;
    const identity = { ...(name && { name }), ...(face && { face }) };
    const who = known && at > 0 ? { source: ShowSource.Feego, askedAgoMs: Date.now() - at } : { source: ShowSource.Outside, askedAgoMs: null };

    return { ...who, ...identity };
  }
  const designLoop = sessionLoop({ root: () => root, appUrl: () => running?.url ?? null, variants: () => pageVariantsNow.view(), pages: routesNow });
  const designScore = scoreHost({
    audit: () => auditRecorded(root, withScore(impeccableAudit(root), pageGrader(__dirname))),
    base: () => running?.url ?? null,
    shown: () => viewNow?.[WhereField.Page] ?? HOME_ROUTE,
    post,
    sources: async (selectors) => JSON.parse((await viewAsks.ask(AgentAsk.Sources, false, SOURCES_MS, selectors))?.text ?? '{}'),
    nameOf: ai.nameOf
  });
  const userAsks = userAsk({ post: (id, confirm) => void post({ kind: ToView.EditAsk, id, confirm }) });
  const agentEditing = destination
    ? agentEdit({
        view: destination.view,
        session: async () => (await book?.view()) ?? null,
        choose: destination.choose,
        end: destination.end,
        apply: applySession,
        discard: async () => (await discardSession(), { outcome: EditOutcome.Done, text: 'Discarded every change of this session.' }),
        ask: userAsks.ask
      })
    : undefined;
  const published = platform
    .localBridge?.(workspace, {
      edit: agentEditing,
      starting: () => running === null && !revived.failing(),
      root: () => root,
      selection: () => agentContext,
      where: () => viewNow,
      changes: () => edits.history(),
      screenshot: async (selection) => (await viewAsks.ask(AgentAsk.Screenshot, selection))?.png ?? null,
      context: async () => (await viewAsks.ask(AgentAsk.Context, false))?.text ?? null,
      canvasShot: (canvas) => canvasShotNow(canvas),
      flows: { save: flowsNow.saveForAgent },
      designs: { run: (op, request) => designFiles.run(op, request) },
      boards: { show: async (board, item) => (post({ kind: ToView.BoardOpen, board, item }), void (await new Promise((done) => setTimeout(done, BOARD_SETTLE_MS)))) },
      swarm: { next: swarmBox.next, act: swarmBox.act, command: swarmCmds.ask },
      team: { list: ai.team, message: ai.message, reply: ai.reply, group: ai.groupOf },
      group: ai.group,
      memory: { write: agentMemory.write, list: agentMemory.list, search: (query, limit, chat) => chatsOnDisk.search(query, limit, chat) },
      neverAgain: {
        add: async (ask) => {
          const entry = await neverAgain.add(ask);
          if (entry) {
            void neverAgainShown();
          }

          return entry;
        }
      },
      notify: { send: agentNotify },
      outbox: { prepare: outboxPrepared },
      inbox: { post: inboxPosted },
      worktree: { add: worktreeFor },
      otherProjects: otherProjectsNow,
      delegate: { start: ai.delegate, choices: ai.choices, helper: ai.helper },
      apps: platform.teams?.apps,
      routines: { tryOut: routinesNow.tryOut },
      loop: designLoop.loop,
      score: designScore.ask,
      git: branchesNow,
      sync: { sync: gitChanges.refresh, update: gitChanges.update, pr: prWatching.refresh },
      drift: { apply: (ask) => drift.apply(ask) },
      props: propsBridge(root, (ask) => applyProps(ask, Gate.Apply)),
      ...(pluginList ? { plugins: { status: (name: string) => pluginList.status(name), check: (name: string) => pluginList.check(name), refresh: async () => (await pluginList.restart(), { ok: true }) } } : {}),
      point: { agentOf: ai.nameOf, show: (point) => void post({ kind: ToView.AgentPoint, point }) },
      show: {
        present: (steps) => presentSteps(steps, { shot: (ask) => canvasShotNow(ask), now: Date.now, write: (name, base64) => savePreview(previewDirOf(feegaHome(), root), name, base64) }),
        who: whoAsks,
        seeing: () => seeingNow,
        show: (request) =>
          new Promise((resolve) => {
            showAnswers.set(request.id, resolve as (results: StepResult[]) => void);
            void post({ kind: ToView.Show, request });
            setTimeout(() => showAnswers.delete(request.id) && resolve(null), SHOW_ANSWER_MS);
          })
      }
    })
    ?.catch(() => null);

  let drawing = false;

  async function redrawPreview(spec: PreviewSpec): Promise<string | null> {
    drawing = true;
    try {
      const [result] = await presentSteps([stepOf(spec)], { shot: (ask) => canvasShotNow(ask), now: Date.now, write: (name, base64) => savePreview(previewDirOf(feegaHome(), root), name, base64) });

      return result.path ?? null;
    } finally {
      drawing = false;
    }
  }

  async function canvasShotNow(canvas: CanvasShotAsk): Promise<CanvasShotReply> {
    const reply = await viewAsks.ask(AgentAsk.CanvasShot, false, CANVAS_SHOT_MS, undefined, canvas);

    return { png: reply?.png ?? null, note: reply ? reply.text : NO_PANEL };
  }

  async function impactFound(ask: ImpactAsk): Promise<Impact> {
    if (ask.cls) {
      return classImpactOf(classOf(await classes.snapshot(), ask.cls));
    }
    const found = await impactOf(root, ask, edits.targets, usages, () => knownNames(classes));
    const token = found.kind === ImpactKind.Unknown && ask.value ? tokenImpactOf(await edits.designScan(), ask.value) : null;

    return token ?? found;
  }

  async function impact(ask: ImpactAsk) {
    const found = await impactFound(ask);
    lastImpact = IMPACT_CLASS[found.kind];

    return found;
  }

  async function classesShown(at: string) {
    await post({ kind: ToView.Classes, view: await classesAt(root, await classes.snapshot(), at) });
  }

  async function impactShown(id: number, ask: ImpactAsk) {
    await post({ kind: ToView.Impact, id, impact: await impact(ask) });
  }

  async function held(ask: EditAsk): Promise<{ blocked: boolean; found: Impact | null }> {
    const asked = platform.settings()[SettingKey.PreviewUnknown] !== false && ask.prop !== LiveProp.Text && !fromBoardItem(ask);
    const found = asked ? await impact(ask) : null;
    const reason = found && holdReason(found);
    if (!reason) {
      return { blocked: false, found };
    }
    const preview = await edits.preview(ask);
    const files = preview.ok ? diffOf(preview.changes ?? []) : [];
    if (!files.length) {
      return { blocked: false, found };
    }
    author && keepAuthor(askKey(ask, author), author);
    await post({ kind: ToView.Preview, ask, reason, files, by: author });
    return { blocked: true, found };
  }

  async function propsHeld(ask: ApplyAsk): Promise<boolean> {
    if (platform.settings()[SettingKey.PreviewUnknown] === false) {
      return false;
    }
    const plan = await edits.propsPlan(ask);
    if (!plan.ok || !plan.cautions.length) {
      return false;
    }
    author && keepAuthor(askKey(ask, author), author);
    await post({ kind: ToView.PropsPreview, ask, reason: plan.cautions.join('; '), files: diffOf([plan.change, ...plan.others]), by: author });
    return true;
  }

  async function usagePropsShown(ask: ReadAsk) {
    const usage = liveAtOf(ask.usage);
    const out = usage && inside(root, usage.file) ? await readProps(reader(root), { component: ask.component, usage, which: ask.which }) : null;
    await post({ kind: ToView.UsageProps, component: ask.component, values: out?.ok ? out.values : {}, dynamic: out?.ok ? out.dynamic : [], spread: out?.ok ? out.spread : false });
  }

  async function variantsShown(ask: ReadAsk) {
    const usage = liveAtOf(ask.usage);
    const out = usage && inside(root, usage.file) ? await readVariants(reader(root), { component: ask.component, usage, which: ask.which }) : null;
    if (!out?.ok) {
      return;
    }
    await post({ kind: ToView.Variants, usage: ask.usage, axes: out.axes, editAt: out.editAt, values: out.values, dynamic: out.dynamic, spread: out.spread });
  }

  async function motionShown(at: string) {
    await post({ kind: ToView.MotionProps, at, framer: await edits.framer(at) });
  }

  async function applyProps(ask: ApplyAsk, gate = Gate.Ask): Promise<Written | null> {
    if (gate === Gate.Ask && (await propsHeld(ask))) {
      return null;
    }
    return edits.applyProps(ask).then((out) => edited(out, null));
  }

  async function edit(ask: EditAsk, gate = Gate.Ask): Promise<Written | null> {
    let found: Impact | null = null;
    if (gate === Gate.Ask) {
      const check = await held(ask);
      if (check.blocked) {
        return null;
      }
      found = check.found;
    }
    const blastPending = found ? Promise.resolve(found) : impactFound(ask);
    const out = await edits.edit(ask);
    if (out.ok && out.unchanged) {
      await post({ kind: ToView.Edited, ok: true, unchanged: true });
      return out;
    }
    blastNext = blastOf(await blastPending);
    return edited(out, ask);
  }
  const showMotion = () => edits.motionScan().then((model) => post({ kind: ToView.Motion, model }));

  const apps = appsHost({
    api: platform.teams?.apps,
    signedIn: async () => Boolean(await platform.account.read()),
    shown: (view) => post({ kind: ToView.ConnectedApps, view }),
    openExternal: platform.openExternal,
    log: (line) => platform.log(line)
  });
  refreshListedApps = async () => {
    if (!listedApps) {
      return;
    }
    await apps.list(listedApps);
  };

  async function connectApp(m: { toolkit: string }) {
    if (!(await platform.account.read()) && !(await startSignIn())) {
      return;
    }
    await apps.connect(m.toolkit);
  }

  const pagesNow = async () => {
    const routes = await routesNow();
    const rootFile = (await listedFiles(appRootNow())).find((file) => pageOfFile(file)?.route === '/');
    const rootPage = rootPageOf(rootFile ? await readFile(join(appRootNow(), rootFile), 'utf8').catch(() => null) : null);

    return pagesFacts({ routes, root: rootPage, boards: await boardsOf(await readdir(join(root, BOARDS_DIR)).catch(() => []), (path) => access(join(root, BOARDS_DIR, path)).then(() => true, () => false)), srcApp: await access(join(appRootNow(), 'src/app')).then(() => true, () => false) });
  };

  const missing = async (paths: string[]): Promise<string[]> => (await Promise.all(paths.map((path) => access(join(root, path)).then(() => [], () => [path])))).flat();

  const importWrite = (by: ImportedBy): ReviewDeps['write'] => async (rows, drafts, fonts, from) => {
    const fresh = await missing(drafts.map((draft) => draft.path));
    const { written, skipped, created } = await edits.tokensImport(rows, drafts, fonts, from);
    by === ImportedBy.Feego && written.ok && turnsImported(root, hostWrites(written.touched ?? [], [...fresh, ...(created ? [created] : [])]));
    await edited(written, null, Replay.Fresh, by === ImportedBy.Feego ? Turns.Keep : Turns.Spoil);
    await showDesign();
    written.ok && (await platform.store(Stored.FigmaTokens, true));
    written.ok && drafts.length && (await componentsShown());

    return written.ok ? { ok: true, count: rows.length - skipped.length, skipped, created } : { ok: false, reason: written.reason };
  };

  const hostWrites = (changes: HostWrite[], created: string[]): HostWrite[] => changes.map((change) => (created.includes(change.path) ? { ...change, before: null } : change));

  const reviewDeps: ReviewDeps = {
    scan: () => edits.designScan(),
    write: importWrite(ImportedBy.Person)
  };

  const designProject = async () => {
    const items = await edits.designScan();
    const scan = await componentsScanned(() => scanComponents(appRootNow(), usersOfFile));

    return figmaProject({
      packageJson: await readFile(join(appRootNow(), 'package.json'), 'utf8').catch(() => null),
      styling: (await stylingOf(appRootNow(), stylingChoice())) === Styling.Tailwind ? FigmaStyling.Tailwind : FigmaStyling.ScopedCss,
      tokens: items.flatMap(({ token }) => (token ? [{ name: token.name, value: token.raw }] : [])),
      rows: scan.rows,
      read: (file) => readFile(join(appRootNow(), file), 'utf8').catch(() => ''),
      pages: await pagesNow()
    });
  };

  const designDeps = () => ({
    project: designProject,
    stored: async () => parseLinks(await readFile(join(appRootNow(), LINKS_FILE), 'utf8').catch(() => null)),
    download: imageDownload({ trusted: platform.teams ? new URL(platform.teams.teamUrl).origin : null })
  });

  const figmaComponents = (): ComponentsDeps | null => (platform.settings()[SettingKey.FigmaComponents] === true ? designDeps() : null);

  const routeAnswers = async (route: string) => {
    const origin = running?.url;
    if (!origin) {
      return;
    }

    await waitForPage(route, httpPagePorts(origin));
    await post({ kind: ToView.PageReady, route });
  };

  const figma = figmaHost({
    ...reviewDeps,
    components: figmaComponents,
    api: platform.teams?.figma,
    signedIn: async () => Boolean(await platform.account.read()),
    shown: (view) => post({ kind: ToView.Figma, view }),
    openExternal: platform.openExternal,
    answers: (route) => routeAnswers(route)
  });
  const designs = designsHost({ api: () => platform.teams?.figma, post: (answer) => post({ kind: ToView.Designs, answer }) });
  const penpot = penpotHost({
    place: process.env[HOST_ENV] === CLOUD_SANDBOX_HOST ? HostPlace.Cloud : HostPlace.Local,
    credentials: penpotCredentials({ vars: () => projectVars(root), keys: fileAccessKeys(), trusted: fileTrustedHosts() }),
    paste: async (at, scene) => {
      const out = await edits.penpot(at, scene, OpPlace.After);
      await edited(out, null);

      return out.ok ? { ok: true } : { ok: false, reason: out.reason };
    },
    present: (tokens, source, note) => figma.present(DesignTool.Penpot, tokens, async () => source, note),
    shown: (view) => post({ kind: ToView.Penpot, view })
  });
  const replaceAsks = userAsk<Replacement[]>({ post: (id, replaced) => void post({ kind: ToView.DesignAsk, id, replaced }) });
  const penpotReads = { credentials: penpotCredentials({ vars: () => projectVars(root), keys: fileAccessKeys(), trusted: fileTrustedHosts() }), read: penpotFile };
  const designFiles = designImport({
    ...designDeps(),
    root: () => appRootNow(),
    kept: join(feegaHome(), 'designs'),
    figma: () => platform.teams?.figma,
    penpot: (url) => readPenpot(penpotReads, url),
    scan: reviewDeps.scan,
    write: importWrite(ImportedBy.Feego),
    plan: async (rows, drafts, fonts, from) => {
      const { written } = await edits.tokensImport(rows, drafts, fonts, from, Commit.Preview);

      return written.ok ? (written.changes ?? []) : [];
    },
    confirm: replaceAsks.ask,
    read: async (path) => {
      const bytes = await readFile(join(appRootNow(), path)).catch(() => null);

      return bytes && { text: bytes.toString('utf8'), base64: bytes.toString('base64') };
    }
  });
  const drift = driftHost({ root: () => root, edits: () => edits, post, written: (out) => edited(out, null), designShown: () => showDesign() });
  let designRead = false;
  let designPass = new AbortController();

  async function showDesign() {
    designRead = true;
    designPass.abort();
    const mine = (designPass = new AbortController());
    const pass = await edits.designPass(await driftExceptions(root), mine.signal);
    if (!pass || mine.signal.aborted) {
      return;
    }

    post({ kind: ToView.Design, items: viewOf(pass.items) });
    await drift.show(pass, mine.signal);
  }
  const undoHere = () => undone().then((out) => edited(out, null, Replay.History));
  const reaches = (): Reach[] => [...histories].map(([key, one]) => ({ key, undo: one.edits.nextUndo()?.time ?? null, redo: one.edits.nextRedo()?.time ?? null }));

  async function stepShared(direction: Direction) {
    const target = histories.get(nextOf(reaches(), root, direction) ?? root)!;
    const undoing = direction === Direction.Undo;
    const change = undoing ? target.edits.nextUndo() : target.edits.nextRedo();
    if (!change) {
      return;
    }
    if (change && target.app !== null && target.app !== app) {
      await pickApp(target.app).catch(() => undefined);
    }
    const place = { route: change?.page, viewport: change?.viewport, selector: change?.selector };
    const look = change && target.app === app ? ledger.looks.get(change.id) : undefined;
    if (look) {
      void post(patchOf(look, undoing ? look.before : look.after));
    }
    if (change) {
      void post({ kind: ToView.Located, ...place });
    }
    const out = await (undoing ? (reverted(), target.edits.undo()) : target.edits.redo());
    if (change && out.ok) {
      void post({ kind: ToView.Undone, redo: !undoing, label: noteOf(direction, change, target.app), project: target.app ?? undefined, ...place });
    }
    await edited(out, null, Replay.History);
  }

  const undo = () => stepShared(Direction.Undo);

  async function revert(id: number | null) {
    await guarded(Reason.Discard, () => undefined);
    if (id === null) {
      let last: Written | null = null;
      while (edits.canUndo()) {
        reverted();
        last = await edits.undoKeepingSettings();
        if (!last.ok) {
          break;
        }
        await postHistory();
      }
      if (last) {
        await edited(last, null, Replay.History);
        return;
      }
      await postHistory();
      return;
    }
    const later = edits.later(id);
    if (later.length) {
      await post({ kind: ToView.RevertNeeds, id, ...revertPlan(later) });
      return;
    }
    await undoHere();
  }

  async function revertThrough(id: number) {
    reverted();
    await edited(await edits.undoThrough(id), null, Replay.History);
  }

  async function showDiff(id: number) {
    const [first] = edits.beforeOf(id);
    if (!first) {
      return;
    }
    await platform.showDiff(first.full, first.before);
  }

  const keptMinutes = () => Number(platform.settings()[SettingKey.KeepServerAlive]) || 0;

  function infoOf(now: Running) {
    return serverInfo({ url: now.url, framework: now.plan.framework, command: now.command, pid: now.pid, attached: now.attached }, { keptMinutes: kept ? keptMinutes() : 0, startedAt, lastError });
  }

  const postLogs = () => post({ kind: ToView.Logs, mode: LogsMode.Replace, lines: logs.all() });

  const hideSecrets = redactorOf(process.env);

  function logLine(raw: string, stream = LogStream.Out) {
    const line = hideSecrets(raw);
    platform.log(line);
    const added = logs.add(stream, line);
    if (added.length) {
      void post({ kind: ToView.Logs, mode: LogsMode.Append, lines: added });
    }
    lastOutput = tailOf(lastOutput, line);
    startOutput = tailOf(startOutput, line, START_LINES);
    if (ERROR.test(line)) {
      lastError = tailOf(lastError, line);
    }
    if (nodeOfSite.heard(line)) {
      leavePage();
      void startServer(Attach.Never);
    }
  }

  const projectShown = () => basename(app === null || madeHere ? project : join(project, app));

  const showPresence = (line: string | null = null) => post({ kind: ToView.Presence, presence, line });

  async function showFolder(opened: Running) {
    await post({ kind: ToView.App, generation: serverStarts, url: opened.url, project: projectShown(), styling: await stylingOf(root, stylingChoice()), prefs: platform.stored<Prefs>(Stored.Prefs) ?? null, route: HOME_ROUTE, breakpoints: await breakpointsOf(root), themes: await themesOf(root), scales: await scalesOf(root, stylingChoice()) });
    await post({ kind: ToView.Server, state: ServerState.Running });
    await postSettings();
  }

  const showDraft = () => post({ kind: ToView.Draft, text: draftOf(workOf(platform.stored(Stored.Work)), null) });

  let pageShown: Extract<ViewMessage, { kind: ToView.App }> | null = null;

  function leavePage() {
    running?.stop();
    running = null;
    pageShown && void post({ ...pageShown, startNote: undefined, url: '' });
  }

  async function showApp() {
    await showPresence();
    if (folder) {
      return showFolder(folder);
    }

    const shown = running;
    if (!shown) {
      return;
    }

    const prefs = platform.stored<Prefs>(Stored.Prefs) ?? null;
    await externalsNow.sync(prefs?.flowsView?.externals ?? []);
    const origin = shown.url;
    const asked = route ?? '/';
    const probing = startRouteOf(asked, routesNow, (path) => statusOf(origin, path));
    const early = await Promise.race([probing, new Promise<null>((resolve) => setTimeout(() => resolve(null), HOME_PROBE_GRACE_MS))]);
    if (running !== shown) {
      return;
    }

    const showAt = async (start: StartRoute) => {
      route = start.route;
      const page = { kind: ToView.App as const, generation: serverStarts, startNote: start.moved ? `This app has no home page, opened ${start.route}` : undefined, url: (await pageVariantsNow.activeUrl()) ?? (await externalsFront.url()) ?? origin, project: projectShown(), styling: await stylingOf(root, stylingChoice()), prefs, route, breakpoints: await breakpointsOf(root), themes: await themesOf(root), scales: await scalesOf(root, stylingChoice()) };
      if (running !== shown) {
        return;
      }
      pageShown = page;
      await post(page);
    };
    await showAt(early ?? { route: asked, moved: false });
    if (running !== shown) {
      return;
    }

    await post({ kind: ToView.Server, state: ServerState.Running, info: infoOf(shown) });
    await browserSession.attach();
    await postSettings();
    const at = root;
    void routesNow().then((routes) => (root === at ? runtime.run(routes) : undefined)).catch(() => undefined);
    early === null && void probing.then((late) => (running === shown && route === asked && late.moved ? showAt(late) : undefined));
  }

  function rebind(history: History) {
    ai.folderOpened();
    root = rootOf();
    void showVersion();
    runtime.reset();
    void settingsNow.then((guard) => guard?.dispose());
    settingsNow = guardAt(root);
    book = bookAt(root);
    edits = historyHere(history);
    ledger = ledgerHere(history);
    usages.dispose();
    usages = usagesOf(root);
    classes.dispose();
    classes = classesOf(root);
    variantsWatching.dispose();
    variantsWatching = pageVariantsNow.watch(() => void pageVariantsMoved());
    proposalsWatching.dispose();
    proposalsWatching = watchUnder(PROPOSALS_DIR)(root, () => void proposalsShown());
    inboxWatching.dispose();
    inboxWatching = watchUnder(NOTES_DIR)(root, () => void swipesShown());
    boardsWatching.dispose();
    boardsWatching = watchUnder(BOARDS_DIR, isSavedPicture)(root, boardsMoved);
    routinesWatching.dispose();
    routinesWatching = watchUnder(ROUTINES_DIR)(root, () => void routinesShown());
    asksWatching.dispose();
    asksWatching = watchUnder(SIGNALS_DIR)(root, proposalsHeard);
    proposalsHeard();
    agentSourcesWatching.dispose();
    agentSourcesWatching = watchAgentSources(root, homedir(), () => void agentImporting.changed());
    void agentImporting.changed();
    personasWatching.dispose();
    personasWatching = personasNow.watch();
    flowsWatching.dispose();
    flowsWatching = flowsNow.watch();
    void neverAgainShown();
    void goalsShown();
    void askStale(root).catch(() => undefined);
  }

  async function useApp(next: string) {
    app = next;
    rebind(History.Restore);
    await platform.store(Stored.App, next);
  }

  async function warmServer(dir: string): Promise<Running | null> {
    const hooks = { log: () => undefined, installing: () => undefined, waiting: () => undefined, spawned: (pid: number) => remember(pids, pid, dir), declined: () => undefined, install: InstallPolicy.Skip, signal: new AbortController().signal };
    const started = await startDev(dir, platform.launcher, hooks, String(platform.settings()[SettingKey.DevCommand]), Attach.Never, app, await previewPorts.take(dir));
    if ('refused' in started) {
      refusals.set(dir, friendlyReason(started));

      return null;
    }

    refusals.delete(dir);
    await fetch(new URL('/', started.upstream), { signal: AbortSignal.timeout(WARM_COMPILE_TIMEOUT_MS) }).then((page) => page.text(), () => undefined);

    return started;
  }

  async function useTree(dir: string | null) {
    designPass.abort();
    const serving = running !== null;
    if (running && !running.attached) {
      warm.keep(workspace, running);
      running = null;
    }
    workspace = dir ?? project;
    histories.clear();
    ledgers.clear();
    rebind(History.Fresh);
    serving && (await startServer(Attach.Never, Install.Ask, dir ? await previewPorts.take(dir) : null));
    await Promise.all([personasNow.show(), flowsNow.show(), routesShown()]);
    await postHistory();
    await destination?.show();
    designRead && void showDesign();
  }

  const rememberedApp = (apps: string[]): string | null => {
    const stored = platform.stored<string>(Stored.App);

    return stored && apps.includes(stored) ? stored : null;
  };

  let offered: Extract<ViewMessage, { kind: ToView.Apps }> | null = null;

  async function offerApps() {
    offered = { kind: ToView.Apps, apps: await appOffers(workspace, await factsOf(workspace)), current: app };
    await post(offered);
  }

  let workspaceRead: { dir: string; found: Promise<Workspace | null> } | null = null;

  function workspaceNow(): Promise<Workspace | null> {
    if (workspaceRead?.dir !== workspace) {
      workspaceRead = { dir: workspace, found: platform.projectChoice === ProjectChoice.Host ? Promise.resolve(null) : factsOf(workspace).then((facts) => detectWorkspace(workspace, facts)) };
    }

    return workspaceRead.found;
  }

  async function showProjects() {
    const found = await workspaceNow();
    if (found) {
      await post({ kind: ToView.Workspace, layout: found.layout, projects: found.projects, hosts: found.hosts, current: app });
    }
  }

  async function openFirstProject() {
    const found = await workspaceNow();
    if (app !== null || !found) {
      return;
    }
    const paths = found.projects.map((project) => project.path);
    await useApp(rememberedApp(paths) ?? paths[0]);
  }

  function parkRunning() {
    if (running && !running.attached) {
      served.set(app ?? '', Promise.resolve(running));
      parked.park(root, running, PARKED_MS);
      running = null;
    }
  }

  async function startHosted(path: string): Promise<Running | null> {
    const dir = join(workspace, path);
    const hooks = { log: () => undefined, installing: () => undefined, waiting: () => undefined, spawned: (pid: number) => remember(pids, pid, dir), declined: () => undefined, install: InstallPolicy.Skip, signal: new AbortController().signal };
    const started = await startDev(workspace, platform.launcher, hooks, String(platform.settings()[SettingKey.DevCommand]), Attach.Never, path);
    if ('refused' in started) {
      return null;
    }
    started.exited(() => void served.delete(path));
    parked.park(dir, started, PARKED_MS);

    return started;
  }

  async function hostedUpstream(origin: string): Promise<string | null> {
    const path = (await workspaceNow())?.hosts[new URL(origin).host];
    if (path === undefined) {
      return null;
    }
    if (path === (app ?? '')) {
      return running?.upstream ?? null;
    }
    if (!served.has(path)) {
      served.set(path, startHosted(path));
    }
    const server = await served.get(path)!;
    server === null && served.delete(path);

    return server?.upstream ?? null;
  }

  const routeAt = new Map<string, string>();

  async function pickApp(picked: string, leftAt?: string) {
    if (!appsIn(await factsOf(workspace)).includes(picked)) {
      return;
    }
    leftAt && routeAt.set(app ?? '', leftAt);
    route = routeAt.get(picked);
    offered = null;
    await post({ kind: ToView.Apps, apps: [], current: picked });
    parkRunning();
    await useApp(picked);
    await showProjects();
    await startServer();
    await Promise.all([routesShown(), componentsShown(), flowsNow.show(), postHistory(), personasNow.show()]);
    designRead && void showDesign();
  }

  async function chooseApp(apps: string[]) {
    const picked = await platform.chooseApp(apps, workspace);
    if (picked !== null) {
      await useApp(picked);
    }
    return picked;
  }

  let madeHere = false;

  const leaving = new AbortController();

  async function startQuietly(): Promise<Running | Refused> {
    if ((await isPlainFolder(workspace)) || (running && !appsIn(await factsOf(workspace)).length)) {
      return { refused: NO_APP_YET, cause: StartCause.NoPackage };
    }
    const hooks = { log: logLine, installing: () => undefined, waiting: () => undefined, spawned: (pid: number) => remember(pids, pid, root), declined: () => undefined, install: InstallPolicy.Skip, signal: leaving.signal };
    const start = (path: string | null) => startDev(workspace, platform.launcher, hooks, String(platform.settings()[SettingKey.DevCommand]), Attach.Never, path);
    const started = await start(app);

    return 'refused' in started && started.apps?.length ? start(rememberedApp(started.apps) ?? started.apps[0]) : started;
  }

  async function appArrived(started: Running) {
    const owner = appSwitch(app, started.plan.appDir);
    if (owner !== null) {
      await bringBoards(workspace, join(workspace, owner));
      await useApp(owner);
    }
    const mine = ++starts;
    running?.stop();
    folder?.stop();
    folder = null;
    workspaceRead = null;
    startedAt = Date.now();
    presence = AppPresence.Running;
    adopt(started, () => starts === mine);
    arrival = servesFiles(started) ? watchForApp() : null;
    await showProjects();
    await showApp();
    await boardsMoved();
    await Promise.all([routesShown(), componentsShown(), flowsNow.show(), personasNow.show()]);
  }

  const watchForApp = () => appArrival({ start: startQuietly, statusOf: (url) => statusOf(url, HOME_ROUTE).catch(() => null), arrived: appArrived, making: () => void (running || showPresence(APP_BEING_MADE)) });

  async function openFolder(): Promise<Running> {
    folder ??= await folderServer(workspace, platform.launcher);
    presence = AppPresence.None;
    madeHere = true;
    live.watch();
    arrival ??= watchForApp();
    arrival.heard();
    await showApp();

    return folder;
  }

  async function lookAgain() {
    const why = await arrival?.again();
    why && (await showPresence(why));
  }

  const revived = revival(() => void startServer(Attach.IfRunning, Install.Ask, running ? portOf(running) : null, Asking.Quiet));
  let serverStarts = 0;
  const restarts = new RestartWatch();
  const nodeOfSite = siteNode();

  const portOf = (started: Running) => Number(new URL(started.upstream).port) || null;

  const troubleOf = (cause: StartCause | undefined, log: string): StartProblem | undefined => {
    const problem = problemIn(log, startOutput);

    return revived.failed(cause) || problem.env ? problem : undefined;
  };

  const STEP_EFFECTS: Partial<Record<Step, (started: Running) => StartProblem | undefined>> = {
    [Step.Restarting]: (started) => (started.attached ? troubleOf(StartCause.Unreachable, lastOutput) : undefined),
    [Step.Respawn]: (started) => (void startServer(Attach.IfRunning, Install.Ask, portOf(started), Asking.Quiet), undefined),
    [Step.Backoff]: () => troubleOf(StartCause.Exited, lastOutput),
    [Step.Reload]: () => (revived.starting(), undefined)
  };

  function carryOut(step: Step, started: Running) {
    const problem = STEP_EFFECTS[step]?.(started);
    shownFor(step, { info: infoOf(started), output: lastOutput, upstream: started.upstream, attached: started.attached, problem }).forEach(post);
  }

  function adopt(started: Running, current: () => boolean) {
    serverStarts += 1;
    pageVariantsNow.stop();
    externalsFront.stop();
    running = started;
    const [dir, path] = [root, app ?? ''];
    void started.verdict?.then((refused) => refused && refuseLate(started, refused, dir, path));
    void browserSession.attach();
    started.onLogin?.((path) => void browserSession.loginSeen(path));
    projects.start();
    carry.start();
    started.exited(() => {
      if (started.pid) {
        forget(pids, started.pid);
      }
      if (current() && running === started) {
        carryOut(restarts.feed(Signal.Exited, Date.now()), started);
      }
    });
    void watchServer({ started, restarts, current: () => current() && running === started, act: (step) => carryOut(step, started) });
  }

  async function startServer(attach = Attach.IfRunning, install = Install.Ask, port: number | null = null, asking = Asking.Aloud): Promise<Running | Refused> {
    revived.starting();
    destination && (await resumed);
    await openFirstProject();
    await showProjects();
    const resumable = attach === Attach.IfRunning && !running ? (parked.take(root) ?? kept?.take(root) ?? null) : null;
    const mine = ++starts;
    if (resumable) {
      adopt(resumable, () => starts === mine);
      await showApp();
      return resumable;
    }
    const current = () => starts === mine;
    const warmed = warm.has(workspace) ? await warm.take(workspace) : null;
    if (warmed) {
      running?.stop();
      running = null;
      adopt(warmed, current);
      await showApp();
      return warmed;
    }
    if (folder || (presence === AppPresence.Down && !running && (await isPlainFolder(workspace)))) {
      return openFolder();
    }
    const restarting = running !== null;
    running?.stop();
    running = null;
    cancel?.abort();
    const signal = (cancel = new AbortController()).signal;
    lastError = '';
    lastOutput = '';
    startOutput = '';
    await showPresence();
    post({ kind: ToView.Server, state: restarting ? ServerState.Restarting : ServerState.Starting });
    const hooks = {
      log: logLine,
      installing: (text: string) => current() && post({ kind: ToView.Server, state: ServerState.Installing, reason: text }),
      waiting: () => undefined,
      spawned: (pid: number) => remember(pids, pid, root),
      declined: (text: string) => void platform.warn(text),
      install: install === Install.Yes ? InstallPolicy.Auto : installPolicyOf(process.env, platform.settings()[SettingKey.AutoInstall]),
      signal
    };
    const started = (await nodeOfSite.ready(() => undefined)) ?? (await startDevNow(workspace, platform.launcher, hooks, String(platform.settings()[SettingKey.DevCommand]), attach, app, port));
    if (!current()) {
      if (!('refused' in started)) {
        started.stop();
      }
      return started;
    }
    if ('refused' in started) {
      const remembered = started.apps?.length ? rememberedApp(started.apps) : null;
      if (remembered !== null) {
        await useApp(remembered);
        return startServer(attach, install, port, asking);
      }
      if ((await ASKED_WHEN_REFUSED[asking](started)) === Recovered.Yes) {
        return startServer(attach, install, port, asking);
      }
      nodeOfSite.later(() => current() && void startServer(attach, install, port, Asking.Quiet));
      showRefusal(started, asking);
      if (started.apps?.length) {
        await offerApps();
      }
      return started;
    }
    startedAt = Date.now();
    const owner = appSwitch(app, started.plan.appDir);
    if (owner !== null) {
      await bringBoards(workspace, join(workspace, owner));
      await useApp(owner);
    }
    adopt(started, current);
    await showApp();
    return started;
  }

  function showRefusal(refused: Refused, asking = Asking.Aloud) {
    asking === Asking.Aloud && startFailed(refused);
    const refusal = refusedReason(friendlyReason(refused), lastOutput);
    post({ kind: ToView.Server, state: ServerState.Stopped, reason: refusal, problem: troubleOf(refused.cause, refusal) });
    live.watch();
  }

  function refuseLate(started: Running, refused: Refused, dir: string, path: string) {
    if (running === started) {
      started.stop();
      running = null;
      showRefusal(refused);
      return;
    }

    if (parked.drop(dir, started)) {
      served.delete(path);
      started.stop();
    }
  }

  const RECOVERIES: Record<Recovery, (refused: Refused) => Promise<Recovered>> = {
    [Recovery.None]: async () => Recovered.No,
    [Recovery.Install]: async () => Recovered.No,
    [Recovery.PickApp]: async () => {
      const apps = appsIn(await factsOf(workspace));
      return apps.length && (await chooseApp(apps)) !== null ? Recovered.Yes : Recovered.No;
    },
    [Recovery.PickScript]: async ({ scripts, run }) => {
      const picked = run ? await platform.chooseScript(scripts ?? [], app || basename(workspace)) : null;
      if (!picked || !run) {
        return Recovered.No;
      }
      await platform.setSetting(SettingKey.DevCommand, devCommandOf(run, scripts ?? [], picked));
      return Recovered.Yes;
    }
  };

  const ASKED_WHEN_REFUSED: Record<Asking, (refused: Refused) => Promise<Recovered>> = {
    [Asking.Aloud]: async (refused) => (refused.apps?.length && (await chooseApp(refused.apps)) !== null ? Recovered.Yes : RECOVERIES[recoveryOf(refused.cause)](refused)),
    [Asking.Quiet]: async () => Recovered.No
  };

  async function appForUrl(url: string): Promise<string | null | undefined> {
    const apps = appsIn(await factsOf(workspace));
    if (app !== null || apps.length < 2) {
      return app ?? apps[0];
    }
    const page = await fetch(url, { signal: AbortSignal.timeout(PICK_TIMEOUT_MS) }).then((r) => r.text(), () => '');
    const stamped = firstStampedFile(page);
    return (stamped && appOfSource(workspace, apps, stamped)) ?? chooseApp(apps);
  }

  async function attachUrl(text: string): Promise<Running | Refused> {
    const url = urlOf(text);
    if (!url) {
      return refuse(`"${text}" is not a web address`);
    }
    const mine = ++starts;
    running?.stop();
    running = null;
    post({ kind: ToView.Server, state: ServerState.Starting });
    const chosen = await appForUrl(url);
    if (chosen === null) {
      return refuse('no app chosen');
    }
    if (chosen !== undefined && chosen !== app) {
      await useApp(chosen);
    }
    const started = await attachDev(workspace, platform.launcher, url, app);
    if (starts !== mine) {
      return started;
    }
    if ('refused' in started) {
      startFailed(started);
    }
    if ('refused' in started && started.attachRefused) {
      logLine(started.refused);
      return startServer(Attach.Never);
    }
    if ('refused' in started) {
      return refuse(started.refused);
    }
    startedAt = Date.now();
    adopt(started, () => starts === mine);
    await showApp();
    return started;
  }

  function startFailed(refused: Refused) {
    if (!refused.cause) {
      return;
    }
    usage?.track(START_FAILURES[refused.cause], { error_class: refused.cause, ...(refused.framework ? { framework: refused.framework } : {}) });
  }

  function refuse(reason: string): Refused {
    post({ kind: ToView.Server, state: ServerState.Stopped, reason });
    revived.failed(StartCause.Unreachable);
    return { refused: reason };
  }

  async function installPlugin() {
    const out = await addPlugin(join(root, running?.plan.appDir ?? ''));
    out.ok && out.files.length && running && !running.attached && void startServer(Attach.Never);
    usage?.track(out.ok ? UsageKind.SetupApplied : UsageKind.SetupFailed);
    await post({ kind: ToView.Status, text: out.ok ? (out.files.length ? `Added the Feega plugin to ${out.files.join(', ')}.` : 'The Feega plugin is already set up.') : out.reason });
  }

  function close() {
    revived.starting();
    leaving.abort();
    arrival?.stop();
    folder?.stop();
    void checkpointsNow.close();
    void warm.stopAll();
    parked.stopAll();
    projects.stop();
    cancel?.abort();
    starts++;
    if (running && !running.attached && kept) {
      kept.park(root, running, keptMinutes() * MINUTE_MS);
    } else {
      running?.stop();
    }
    running = null;
  }

  function stopServer() {
    revived.halted();
    running?.stop();
    running = null;
    post({ kind: ToView.Server, state: ServerState.Stopped, reason: 'stopped' });
  }

  async function clearCache() {
    if (!(await platform.confirm(`Delete ${CACHE_DIRS.join(', ')} in this app and restart it?`, 'Clear and restart'))) {
      return;
    }
    const appRoot = join(root, running?.plan.appDir ?? '');
    running?.stop();
    await Promise.all(CACHE_DIRS.map((dir) => rm(join(appRoot, dir), { recursive: true, force: true })));
    await startServer();
  }

  async function reinstallDeps() {
    if (!(await platform.confirm('Delete node_modules, install dependencies again and restart the app?', 'Reinstall and restart'))) {
      return;
    }
    const appRoot = join(root, running?.plan.appDir ?? '');
    running?.stop();
    running = null;
    post({ kind: ToView.Server, state: ServerState.Restarting });
    await rm(join(appRoot, 'node_modules'), { recursive: true, force: true });
    await startServer(Attach.Never, Install.Yes);
  }

  const browserSession = browserSignInOf({
    home: platform.browserSignIn?.home ?? homedir(),
    appDirs: platform.browserSignIn?.appDirs,
    defaultBrowser: platform.browserSignIn?.defaultBrowser ?? (() => defaultBrowser(platform.browserSignIn?.home ?? homedir())),
    password: platform.browserSignIn?.password ?? keychainPassword,
    target: () => (running?.jar ? { jar: running.jar, upstream: running.upstream } : null),
    icons: (browsers) => browserIcons(browsers, { appDirs: platform.browserSignIn?.appDirs ?? appDirsOf(platform.browserSignIn?.home ?? homedir()), cacheDir: platform.iconsDir ?? join(tmpdir(), 'feega-browser-icons'), run: runTool }),
    keys: platform.secrets ? secretKeys(platform.secrets) : undefined,
    choice: { get: () => platform.stored<Choice>(Stored.SignInChoice) ?? null, set: (value) => platform.store(Stored.SignInChoice, value) },
    openIn: platform.browserSignIn?.openIn ?? openInBrowser,
    onsigned: (browser) => usage?.track(UsageKind.PreviewSignedIn, { action: SignedVia.Browser, choice: browser }),
    post: (sign) => post({ kind: ToView.BrowserSignIn, sign })
  });

  async function openInBrowser(browser: Browser, url: string) {
    if (process.platform !== 'darwin') {
      await platform.openExternal(url);
      return;
    }
    await runTool('open', ['-a', browserAppOf(browser), url]).catch(() => platform.openExternal(url));
  }

  const SERVER_ACTIONS: Record<ServerAction, () => unknown> = {
    [ServerAction.Start]: () => (revived.reset(), startServer()),
    [ServerAction.Restart]: () => (revived.reset(), startServer()),
    [ServerAction.Stop]: stopServer,
    [ServerAction.ReloadPage]: () => showApp(),
    [ServerAction.ClearCache]: clearCache,
    [ServerAction.ReinstallDeps]: reinstallDeps,
    [ServerAction.ShowLogs]: () => platform.showLogs(),
    [ServerAction.ChangeCommand]: () => platform.openSettings(SettingKey.DevCommand),
    [ServerAction.RestartUnderFeega]: () => startServer(Attach.Never),
    [ServerAction.Cancel]: () => (cancel?.abort(), post({ kind: ToView.Server, state: ServerState.Stopped, reason: 'install cancelled' })),
    [ServerAction.ChooseApp]: offerApps,
    [ServerAction.LookAgain]: lookAgain
  };

  const answeredByCloudPage = () => undefined;
  const answeredByLease = () => undefined;

  const handlers: { [K in ToHost]: (m: Extract<HostMessage, { kind: K }>) => unknown } = {
    [ToHost.LogsClear]: () => (logs.clear(), postLogs()),
    [ToHost.ChatReady]: () => void firstRequestHandedOff(author?.userId),
    [ToHost.Ready]: () => ((pageReady = true), void platform.store(Stored.Team, team), unheard.splice(0).forEach(post), entry.show(), showDraft(), showApp(), showServer(), showProjects(), void showVersion(), offered && post(offered), postLogs(), postSettings(), postHistory(), resumed.then(() => destination?.show()), showAccountAgain(), teams.show(), github.show(), carry.show(), cloudNewer.show(), profile.show(), startedFromRequest || void welcomeOf(author?.userId).open(), showFirstRequest(), showStarPrompt(), showNotices(), revived.opened(), showSupport(), showAgents(), void agentImporting.changed(), showSkillHint(), showTelemetryNotice(), comments.show(), personasNow.show(), sharing.show(), platform.phone && phoneShown({ state: PhoneState.Closed, phones: [] }), void platform.phone?.list().then((view) => view.joined && phoneShown(view)), pluginList?.show(), agentSteps.replay(), post({ kind: ToView.FieldHolds, held: heldOf(root) })),
    [ToHost.Edit]: (m) => edit(m.ask, m.gate),
    [ToHost.MotionScan]: showMotion,
    [ToHost.MotionEdit]: (m) => edits.motion(m.edit).then((out) => edited(out, null)).then(showMotion),
    [ToHost.MotionAdd]: (m) => edits.motionAdd(m.at).then((out) => edited(out, null)).then(showMotion),
    [ToHost.DesignRead]: showDesign,
    [ToHost.FigmaStatus]: figma.status,
    [ToHost.DesignsFiles]: (m) => designs.files(m.project),
    [ToHost.DesignsFile]: (m) => designs.file(m.file),
    [ToHost.DesignsPictures]: (m) => designs.pictures(m.file, m.ids),
    [ToHost.FigmaConnect]: figma.connect,
    [ToHost.FigmaDiff]: (m) => figma.diff(m.file, m.ids),
    [ToHost.FigmaImportPaste]: (m) => figma.paste(m.html),
    [ToHost.FigmaImportFile]: (m) => figma.file(m.base64),
    [ToHost.FigmaImportPictures]: (m) => figma.pictures(m.files),
    [ToHost.FigmaApply]: (m) => figma.apply(m.keys),
    [ToHost.FigmaPick]: (m) => figma.pick(m.id, m.edit),
    [ToHost.PenpotOpen]: () => penpot.open(),
    [ToHost.DesignHandoff]: async (m) => post({ kind: ToView.DesignHandoff, handoff: await handoffOf(designFiles, m) }),
    [ToHost.DesignFiles]: async () => post({ kind: ToView.DesignFiles, files: (await penFiles(appRootNow())).map((path) => relative(appRootNow(), path)) }),
    [ToHost.DesignAnswer]: (m) => replaceAsks.answer(m.id, m.yes),
    [ToHost.PenpotKey]: (m) => penpot.key(m.instance, m.key),
    [ToHost.PenpotRead]: (m) => penpot.read(m.file, m.consent),
    [ToHost.PenpotTokens]: () => penpot.tokens(),
    [ToHost.PenpotBoard]: (m) => penpot.board(m.board, m.at),
    [ToHost.PenpotApply]: (m) => figma.apply(m.keys),
    [ToHost.ComponentInsert]: componentInserted,
    [ToHost.AppsList]: (m) => {
      listedApps = m.filter;
      return apps.list(m.filter);
    },
    [ToHost.AppsConnect]: (m) => apps.connect(m.toolkit),
    [ToHost.AppsDisconnect]: (m) => apps.disconnect(m.toolkit, m.filter),
    [ToHost.ReportSummary]: (m) => nudgeReport(m.summary),
    [ToHost.IgnoreProblems]: (m) => edits.problemsIgnored(m.op, m.entries).then((out) => edited(out, null)),
    [ToHost.DriftLink]: (m) => drift.link(m.scope, m.token, m.at),
    [ToHost.DriftExcept]: (m) => drift.except(m.scope, m.token, m.at),
    [ToHost.DriftRestore]: (m) => drift.restore(m.scope, m.token, m.at),
    [ToHost.ButtonExcept]: (m) => drift.exceptButton(m.at),
    [ToHost.DesignApply]: ({ kind: _kind, ...edit }) => edits.designApply(edit).then((out) => edited(out, null)).then(showDesign),
    [ToHost.EditMany]: (m) => edits.editMany(m.asks, m.google).then((out) => edited(out, null)),
    [ToHost.Impact]: (m) => impactShown(m.id, m.ask),
    [ToHost.Undo]: undo,
    [ToHost.AgentUndo]: (m) => agentUndoStep(m.id),
    [ToHost.TurnUndo]: (m) => turnUndone(m.chat, m.id),
    [ToHost.ChangeSpot]: async (m) => {
      const spot = await spotOf(appRootNow(), m.diff);
      spot && (await post({ kind: ToView.ChangeSpot, ...spot }));
    },
    [ToHost.AgentPause]: (m) => agentSteps.pause(m.on),
    [ToHost.EmailAnswer]: (m) => emailAnswered(m.email),
    [ToHost.Open]: (m) => platform.openSource(root, m.at),
    [ToHost.Picked]: (m) => (picks.get(m.id)?.(m.pick), picks.delete(m.id)),
    [ToHost.Restart]: () => startServer(),
    [ToHost.External]: (m) => platform.openExternal(m.url),
    [ToHost.DraftSave]: (m) => platform.store(Stored.Work, withDraft(platform.stored(Stored.Work), m.text)),
    [ToHost.WorkSave]: (m) => platform.store(Stored.Work, m.work).then(() => post({ kind: ToView.WorkSaved })),
    [ToHost.Prefs]: (m) => {
      const previous = platform.stored<Prefs>(Stored.Prefs);
      const work = workOf(platform.stored(Stored.Work));
      const { chatPanels: _panels, chatWindows: _windows, ...rest } = m.prefs;
      const chatPanels = _panels ?? (work?.panels ? undefined : previous?.chatPanels);
      const chatWindows = _windows ?? (work?.wins ? undefined : previous?.chatWindows);

      return platform.store(Stored.Prefs, { ...rest, gitOpen: previous?.gitOpen, ...(chatPanels !== undefined && { chatPanels }), ...(chatWindows !== undefined && { chatWindows }) });
    },
    [ToHost.Server]: (m) => SERVER_ACTIONS[m.action](),
    [ToHost.SaveKeys]: async (m) => {
      const cloudProject = process.env.FEEGA_CLOUD_PROJECT;
      const saveEnv = platform.teams?.saveEnv;
      const saveCloud = cloudProject && saveEnv ? (vars: { key: string; value: string }[]) => saveEnv(cloudProject, vars).then(() => undefined) : undefined;
      const result = await saveKeys({ root: appRootNow(), vars: m.vars, host: process.env, saveCloud });
      if (!result.saved) {
        await post({ kind: ToView.KeysSaved, ok: false, reason: result.reason });
        return;
      }

      await post({ kind: ToView.KeysSaved, ok: true });
      SERVER_ACTIONS[ServerAction.Restart]();
    },
    [ToHost.SignInSync]: (m) => browserSession.sync(m.browser),
    [ToHost.SignInForget]: () => browserSession.forget(),
    [ToHost.SignInSkip]: () => browserSession.skip(),
    [ToHost.SignInLogin]: () => browserSession.loginSeen(),
    [ToHost.SignInOpenApp]: (m) => browserSession.open(m.browser),
    [ToHost.SignInOpenAccess]: () => platform.openExternal(FULL_DISK_ACCESS_PANE),
    [ToHost.SaveVariable]: (m) => edits.saveVariable(m.ask, m.name).then((out) => edited(out, m.ask)),
    [ToHost.Font]: (m) => edits.font(m.ask, m.google).then((out) => edited(out, m.ask)),
    [ToHost.FontReplace]: (m) => edits.replaceFont(m.from, m.to, m.google).then((out) => edited(out, null)),
    [ToHost.FontLoad]: (m) => edits.loadFont(m.family).then((out) => edited(out, null)),
    [ToHost.Redo]: () => stepShared(Direction.Redo),
    [ToHost.SessionApply]: applySession,
    [ToHost.SessionDiscard]: discardSession,
    [ToHost.SettingsList]: showSettings,
    [ToHost.SettingsRestore]: (m) => restoreSettings(m.id),
    [ToHost.SettingsNoticeDismiss]: dismissSettingsNotice,
    [ToHost.EditDestination]: (m) => destination?.choose(m.destination),
    [ToHost.EditEnd]: (m) => destination?.end(m.ending),
    [ToHost.EditAnswer]: (m) => userAsks.answer(m.id, m.yes),
    [ToHost.Revert]: (m) => revert(m.id),
    [ToHost.RevertThrough]: (m) => revertThrough(m.id),
    [ToHost.Diff]: (m) => showDiff(m.id),
    [ToHost.SourceControl]: () => platform.sourceControl(),
    [ToHost.Move]: (m) => edits.move(m.from, m.to, m.place, m).then((out) => edited(out, null)),
    [ToHost.StructureMany]: (m) => edits.structureMany(m).then((out) => edited(out, null)),
    [ToHost.Detach]: (m) => edits.detach(m).then((out) => edited(out, null)),
    [ToHost.AddImage]: (m) => imageAdded(m.at, m.place),
    [ToHost.Structure]: (m) => edits.structure(m).then((out) => edited(out, null)),
    [ToHost.Setting]: (m) => platform.setSetting(m.key, m.value).then(postSettings),
    [ToHost.AttachUrl]: (m) => attachUrl(m.url),
    [ToHost.AddPlugin]: installPlugin,
    [ToHost.IconSwap]: (m) => edits.icon(m.at, m.name).then((out) => edited(out, null)),
    [ToHost.IconMarkup]: (m) => edits.svg(m.at, m.markup, m.inner).then((out) => edited(out, null)),
    [ToHost.IconGet]: iconFetched,
    [ToHost.IconSearch]: (m) => iconsFound(m.id, m.query, m.at),
    [ToHost.IconPreviews]: (m) => iconPreviews(m.names),
    [ToHost.SignIn]: (m) => startSignIn(m.provider),
    [ToHost.CancelSignIn]: () => signing?.abort(),
    [ToHost.SignOut]: signOut,
    [ToHost.ChooseTeam]: (m) => teams.choose(m.id),
    [ToHost.ManageTeam]: teams.manage,
    [ToHost.ManageGithub]: github.open,
    [ToHost.CarryAnswer]: (m) => carry.answer(m.consent),
    [ToHost.CarryBring]: carry.bring,
    [ToHost.CarryLater]: carry.later,
    [ToHost.CarryUndo]: carry.undo,
    [ToHost.CarryKeep]: (m) => carry.keep(m.path, m.copy, m.keep),
    [ToHost.CarryDismiss]: carry.dismiss,
    [ToHost.CloudNewerDismiss]: cloudNewer.dismiss,
    [ToHost.ProfileAnswer]: (m) => profile.answer({ role: m.role, setting: m.setting, teamSize: m.teamSize, foundVia: m.foundVia }),
    [ToHost.ProfileSkip]: profile.skip,
    [ToHost.TeamInvite]: (m) => profile.invite({ emails: m.emails, role: m.role }),
    [ToHost.WelcomeStart]: (m) => {
      m.ask.goals.forEach((choice) => usage?.track(UsageKind.OnboardingStep, { step: OnboardingStep.Chat, outcome: 'completed', choice }));
      void welcomeOf(author?.userId).start(m.ask);
    },
    [ToHost.WelcomeLater]: (m) => void welcomeOf(author?.userId).later(m.ask),
    [ToHost.WelcomeFinish]: () => void welcomeOf(author?.userId).finish(),
    [ToHost.WelcomeClose]: () => void welcomeOf(author?.userId).close(),
    [ToHost.OnboardingStep]: (m) => (usage?.track(UsageKind.OnboardingStep, { step: m.step, outcome: 'viewed' }), m.step === OnboardingStep.Agents && void ai.prepare()),
    [ToHost.Support]: (m) => supportAct(m.item, m.opensIn),
    [ToHost.SkillHintDismiss]: dismissSkillHint,
    [ToHost.SkillHintNever]: neverSkillHint,
    [ToHost.ImageChoose]: imageChosen,
    [ToHost.ImagesList]: imagesListed,
    [ToHost.ImageUpload]: (m) => imageSaved(m.name, Buffer.from(m.data, 'base64')),
    [ToHost.ImageReplace]: (m) => imageReplaced(m.at, m.name, m.data),
    [ToHost.Wiring]: (m) => wiringShown(m.at, m.instance),
    [ToHost.Classes]: (m) => classesShown(m.at),
    [ToHost.Link]: (m) => edits.link(m.at, m.edit, m.instance).then((out) => edited(out, null)),
    [ToHost.Attribute]: (m) => edits.attribute(m.at, m.name, m.value).then((out) => edited(out, null)),
    [ToHost.Retag]: (m) => edits.retag(m.at, m.to).then((out) => edited(out, null)),
    [ToHost.ApplyProps]: (m) => applyProps(m.ask, m.gate).then(async (out) => (out && (await variantsShown(m.ask)), out)),
    [ToHost.ReadProps]: (m) => usagePropsShown(m.ask),
    [ToHost.ReadVariants]: (m) => variantsShown(m.ask),
    [ToHost.ReadMotion]: (m) => motionShown(m.at),
    [ToHost.SetMotion]: (m) => edits.setMotion(m.at, m.field, m.value).then((out) => edited(out, null)).then(() => motionShown(m.at)),
    [ToHost.Go]: (m) => edits.go(m.at, m.ask).then((out) => edited(out, null)),
    [ToHost.Selected]: (m) => (m.at && usage?.track(UsageKind.ElementSelected), void published?.then((bridge) => bridge?.touch()), sharing.hostSelected(m.at), syncSelection(m.at)),
    [ToHost.Context]: (m) => void (agentContext = m.text),
    [ToHost.Where]: (m) => void (viewNow = m.where),
    [ToHost.Seeing]: (m) => void (seeingNow = m.seeing),
    [ToHost.ShowResult]: (m) => void (showAnswers.get(m.id)?.(m.results), showAnswers.delete(m.id)),
    [ToHost.Copy]: (m) => (m.text === MCP_COMMAND && usage?.track(UsageKind.OnboardingStep, { step: OnboardingStep.Agents, outcome: 'completed', choice: ONBOARDING_MCP_CHOICE }), platform.copyText?.(m.text)),
    [ToHost.GitRefresh]: () => refreshGit(),
    [ToHost.GitCommit]: (m) => gitChanges.commit(m.message, m.scope, m.after),
    [ToHost.GitPush]: () => gitChanges.push(),
    [ToHost.ClientPreview]: answeredByCloudPage,
    [ToHost.ClientPreviewRevoke]: answeredByCloudPage,
    [ToHost.CloudAction]: answeredByCloudPage,
    [ToHost.CloudWork]: answeredByLease,
    [ToHost.GitPull]: () => gitChanges.pull(),
    [ToHost.GitPullPush]: () => gitChanges.pullAndPush(),
    [ToHost.GitUpdate]: () => gitChanges.update().then(() => prWatching.refresh()),
    [ToHost.GitPr]: () => prWatching.refresh(),
    [ToHost.GitResolvePr]: (m) => agentHandedOff(m.agent, prWatching.prompt(), undefined, undefined, undefined, author?.userId),
    [ToHost.GitIdentity]: (m) => gitChanges.identity(m.name, m.email),
    [ToHost.GitFix]: (m) => agentFixes(m.agent, author?.userId),
    [ToHost.GitBranches]: () => branchesNow.show(),
    [ToHost.GitSwitch]: (m) => guarded(Reason.Switch, () => showBranch(m.name)),
    [ToHost.GitBranchNew]: (m) => guarded(Reason.Switch, () => branchesNow.createBranch(m.name)),
    [ToHost.GitCheckoutCommit]: (m) => guarded(Reason.Switch, () => branchesNow.checkoutCommit(m.sha)),
    [ToHost.GitOpenWorktree]: (m) => branchesNow.openWorktree(m.path),
    [ToHost.Trees]: () => treesNow.show(),
    [ToHost.TreeTask]: (m) => treesNow.task(m.prompt, m.agent),
    [ToHost.TreeOpen]: (m) => treesNow.open(m.path),
    [ToHost.TreeReview]: (m) => treesNow.review(m.base, m.path),
    [ToHost.TreeMerge]: (m) => guarded(Reason.Switch, () => treesNow.merge(m.base, m.path, m.mode)),
    [ToHost.TreeDiscard]: (m) => guarded(Reason.Worktree, () => treesNow.discard(m.path, m.force)),
    [ToHost.TreeCompare]: (m) => treesNow.compare(m.paths),
    [ToHost.TreeWarm]: (m) => treesNow.warm(m.paths),
    [ToHost.TreePeek]: (m) => guarded(Reason.Worktree, () => treesNow.peek(m.branch)),
    [ToHost.TreeUnpeek]: (m) => treesNow.unpeek(m.paths),
    [ToHost.TreeScope]: (m) => treesNow.scope(m.file, m.paths),
    [ToHost.GitOpen]: (m) => platform.store(Stored.Prefs, { ...platform.stored<Prefs>(Stored.Prefs), gitOpen: m.open }).then(() => gitChanges.refresh()),
    [ToHost.Usage]: (m) => usage?.track(WEBVIEW_USAGE[m.event], webviewDimsOf(m.dims)),
    [ToHost.Comments]: comments.show,
    [ToHost.FlowsShow]: flowsNow.show,
    [ToHost.FlowMapShow]: flowMapNow.show,
    [ToHost.Checkpoints]: checkpointsNow.list,
    [ToHost.CheckpointNow]: () => void checkpointsNow.make(CheckpointReason.ByHand),
    [ToHost.ChangeUndoOne]: (m) => checkpointsNow.undoChange(m.id),
    [ToHost.CheckpointBack]: (m) => checkpointsNow.back(m.ref),
    [ToHost.FlowMapOpened]: (m) => flowMapNow.opened(m.route),
    [ToHost.FlowSave]: (m) => flowsNow.save(m.flow, m.images, m.store),
    [ToHost.ExternalShot]: async (m) => post({ kind: ToView.ExternalShot, id: m.id, shot: await shootExternal(m.url, m.viewport) }),
    [ToHost.FlowsCacheShow]: flowsNow.showCache,
    [ToHost.FlowsCacheSave]: (m) => flowsNow.saveCache(m.entries),
    [ToHost.BoardViewsShow]: (m) => flowsNow.showViews(m.board),
    [ToHost.BoardViewsSave]: (m) => flowsNow.saveView(m.entry),
    [ToHost.Externals]: (m) => externalsShown(m.urls),
    [ToHost.ExternalOffersList]: externalOffersShown,
    [ToHost.LayoutSave]: (m) => flowsNow.saveLayout(m.layout),
    [ToHost.CommentAdd]: (m) => (usage?.track(UsageKind.CloudAction, { action: 'comment_add' }), comments.add(m.draft, author)),
    [ToHost.CommentResolve]: (m) => comments.resolve(m.id, m.as),
    [ToHost.RevisionPublish]: (m) => (usage?.track(UsageKind.CloudAction, { action: 'revision_publish' }), comments.publish(m.summary)),
    [ToHost.PairShow]: async () => platform.phone && phoneShown(await platform.phone.show()),
    [ToHost.PairRemove]: async (m) => platform.phone && phoneShown(await platform.phone.remove(m.id)),
    [ToHost.PairBrowsersOff]: async () => platform.phone && phoneShown(await platform.phone.browsersOff()),
    [ToHost.ShareShow]: sharing.show,
    [ToHost.ShareStart]: (m) => (usage?.track(UsageKind.ShareAction, { action: 'share_start' }), sharing.start(m.name, m.visibility)),
    [ToHost.ShareStop]: sharing.stop,
    [ToHost.ShareKick]: (m) => sharing.kick(m.userId),
    [ToHost.ShareRole]: (m) => sharing.setRole(m.userId, m.role),
    [ToHost.InvitePrepare]: invite.prepare,
    [ToHost.Publish]: async (m) => (await checkpointsNow.make(CheckpointReason.Publish), publish(root, m.target, post)),
    [ToHost.FreePages]: (m) => heldPages.free(m.turn),
    [ToHost.FieldHold]: (m) => post({ kind: ToView.FieldHolds, held: holdField(root, m.at, m.hold) }),
    [ToHost.PublishInfo]: () => publishInfo(root, post),
    [ToHost.HandoffFacts]: async () => post({ kind: ToView.HandoffFacts, facts: await handoffNow() }),
    [ToHost.InviteAccount]: invite.account,
    [ToHost.InviteRun]: (m) => invite.run({ emails: m.emails, site: m.site, uploadKeys: m.uploadKeys }),
    [ToHost.Content]: (m) => contentNow().handle(m),
    [ToHost.ContentSet]: (m) => contentNow().handle(m),
    [ToHost.ContentSubmit]: (m) => contentNow().handle(m),
    [ToHost.ContentMake]: (m) => contentNow().handle(m),
    [ToHost.ContentUndo]: (m) => contentNow().handle(m),
    [ToHost.ContentApprove]: (m) => contentNow().handle(m),
    [ToHost.ContentReject]: (m) => contentNow().handle(m),
    [ToHost.ContentSchedule]: (m) => contentNow().handle(m),
    [ToHost.ContentDraft]: (m) => contentNow().handle(m),
    [ToHost.ContentPolicy]: (m) => contentNow().handle(m),
    [ToHost.Data]: (m) => dataNow.handle(m, audienceOf(m)),
    [ToHost.DataRun]: (m) => dataNow.handle(m, audienceOf(m)),
    [ToHost.Dashboards]: (m) => dataNow.handle(m, audienceOf(m)),
    [ToHost.Nav]: (m) => navNow.handle(m),
    [ToHost.NavWrite]: (m) => navNow.handle(m),
    [ToHost.RolesWrite]: (m) => void writeRolesCache(rolesCacheFile(root), m.block),
    [ToHost.RolesPublish]: (m) => void writeRolesBlock(appRootNow(), m.block),
    [ToHost.DashboardRun]: (m) => dataNow.handle(m, audienceOf(m)),
    [ToHost.DataWrite]: (m) => dataNow.handle(m, audienceOf(m)),
    [ToHost.ActionPrepare]: (m) => dataNow.handle(m, audienceOf(m)),
    [ToHost.ActionEnable]: (m) => dataNow.handle(m, audienceOf(m)),
    [ToHost.ActionConfirm]: (m) => dataNow.handle(m, audienceOf(m)),
    [ToHost.FnApprove]: (m) => dataNow.handle(m, audienceOf(m)),
    [ToHost.SecretAllow]: (m) => dataNow.handle(m, audienceOf(m)),
    [ToHost.TableEdit]: (m) => dataNow.handle(m, audienceOf(m)),
    [ToHost.PageShare]: (m) => dataNow.handle(m, audienceOf(m)),
    [ToHost.PageUnshare]: (m) => dataNow.handle(m, audienceOf(m)),
    [ToHost.PageAuto]: (m) => dataNow.handle(m, audienceOf(m)),
    [ToHost.ViewEdit]: (m) => dataNow.handle(m, audienceOf(m)),
    [ToHost.ViewState]: (m) => dataNow.handle(m, audienceOf(m)),
    [ToHost.ViewVersions]: (m) => dataNow.handle(m, audienceOf(m)),
    [ToHost.ViewRevert]: (m) => dataNow.handle(m, audienceOf(m)),
    [ToHost.ViewRemove]: (m) => dataNow.handle(m, audienceOf(m)),
    [ToHost.ContentProbe]: async (m) => post({ kind: ToView.ContentProbed, id: m.id, probe: await agencyNow().probe(m.at, m.instances, m.locale, m.rendered) }),
    [ToHost.TranslationsList]: async (m) => post({ kind: ToView.Translations, table: await translationTable(root, m.locale) }),
    [ToHost.TranslationWrite]: async (m) => {
      await edits.cell(m.cell).then((out) => edited(out, null));
      await post({ kind: ToView.Translations, table: await translationTable(root, m.locale) });
    },
    [ToHost.AuditPaths]: async () => post({ kind: ToView.AuditPaths, paths: auditedPaths(await filesIn(root)) }),
    [ToHost.DesignAudit]: async (m) => void (await designScore.run(m.scope, m.url)),
    [ToHost.DesignAuditInstall]: async () => {
      await installImpeccable(root);
      await post({ kind: ToView.DesignFindings, scope: AuditScope.Source, ...(await impeccableAudit(root).run(AuditScope.Source)) });
    },
    [ToHost.SeoRead]: async (m) => post({ kind: ToView.Seo, route: m.route, seo: await seoRead(root, m.route, m.locale) }),
    [ToHost.SeoWrite]: async (m) => {
      await edits.seo({ route: m.route, changes: m.changes, context: m.locale }).then((out) => edited(out, null));
      await post({ kind: ToView.Seo, route: m.route, seo: await seoRead(root, m.route, m.locale) });
    },
    [ToHost.SeoUpload]: async (m) => {
      const copied = await copyImage(join(root, running?.plan.appDir ?? ''), m.name, Buffer.from(m.data, 'base64'));
      await post(copied.ok ? { kind: ToView.SeoImage, src: copied.url } : { kind: ToView.Edited, ok: false, reason: copied.reason });
    },
    [ToHost.FormMessages]: async () => post({ kind: ToView.FormMessages, items: await formMessagesIn(root) }),
    [ToHost.FormMessageWrite]: async (m) => {
      await edits.formMessage(m.edits).then((out) => edited(out, null));
      await post({ kind: ToView.FormMessages, items: await formMessagesIn(root) });
    },
    [ToHost.CollectionsList]: async () => post({ kind: ToView.Collections, collections: await collectionsNow.list() }),
    [ToHost.Boards]: async (m) => post({ kind: ToView.BoardsReply, id: m.id, ...(await answerBoards(root, m.ask, fetchPublic, frameSources)) }),
    [ToHost.Entry]: async (m) => {
      const reply = await collectionsNow.answer(m.ask);
      await post({ kind: ToView.EntryReply, id: m.id, ...reply });
      reply.ok && WRITING_OPS.has(m.ask.op) && (await post({ kind: ToView.Collections, collections: await collectionsNow.list() }));
    },
    [ToHost.LocaleList]: async (m) => post({ kind: ToView.Locales, info: await localeInfo(root, m.locale) }),
    [ToHost.ContentInsert]: (m) => agencyNow().insert(m.at, m.block, m.placement).then((out) => edited(out, null)),
    [ToHost.ContentUpload]: (m) => contentUploaded(m.at, m.name, Buffer.from(m.data, 'base64')),
    [ToHost.ContentMedia]: (m) => agencyNow().media(m.at, m.attribute, m.value).then((out) => edited(out, null)),
    [ToHost.LibraryList]: libraryShown,
    [ToHost.Routes]: routesShown,
    [ToHost.Components]: componentsShown,
    [ToHost.ComponentPreviews]: async (m) => post({ kind: ToView.ComponentPreviews, previews: await previewsNow().cached(m.files) }),
    [ToHost.ComponentPreviewSave]: (m) => (m.label === undefined ? previewsNow().save(m.file, m.png, m.variants ?? []) : previewsNow().saveVariant(m.file, m.label, m.png)),
    [ToHost.LibraryInsert]: libraryInserted,
    [ToHost.FigmaPaste]: (m) => edits.figma(m.at, m.html, OpPlace.After).then((out) => edited(out, null)),
    [ToHost.NewPage]: pageCreated,
    [ToHost.PageVariantsList]: () => pageVariantsShown(),
    [ToHost.PageVariantNew]: (m) => pageVariantChosen(() => pageVariantsNow.create(m.name, m.route)),
    [ToHost.PageVariantUse]: (m) => pageVariantChosen(() => pageVariantsNow.use(m.id)),
    [ToHost.PageVariantApply]: (m) => pageVariantApplied(m.id),
    [ToHost.PageVariantToPage]: (m) => pageVariantSaved(m.id, m.route, m.shared, m.dynamic),
    [ToHost.PageVariantDiscard]: (m) => pageVariantChosen(() => pageVariantsNow.discard(m.id)),
    [ToHost.PageVariantShare]: (m) => pageVariantShared(m.id, m.shared),
    [ToHost.ProposalsList]: () => proposalsShown(),
    [ToHost.RoutinesList]: (m) => zonedRoutines(m.zone),
    [ToHost.FeegoFaceGet]: () => faceShown(),
    [ToHost.FeegoFaceSet]: async (m) => {
      const look = parseFeego(m.look);
      if (m.chat) {
        ai.setFace(m.chat, look, author?.userId);

        return;
      }
      await faceNow.save(look);
      await faceShown();
    },
    [ToHost.RoutineEnable]: (m) => routineSwitched(m.id, m.enabled),
    [ToHost.ProposalAccept]: (m) => proposalAccepted(m.id, m.choice),
    [ToHost.ProposalParts]: (m) => proposalPartsShown(m.id),
    [ToHost.ProposalDiscard]: (m) => proposalDiscarded(m.id),
    [ToHost.ProposalFix]: (m) => proposalFixed(m.id),
    [ToHost.ProposalUndo]: (m) => proposalUndone(m.id),
    [ToHost.SwipesList]: () => swipesShown(),
    [ToHost.InboxMark]: async (m) => {
      await marksNow.set(m.ids, m.mark);
      await swipesShown();
    },
    [ToHost.SwipesRun]: async (m) => {
      const run = () => swipesNow.run(m.card, m.decision);

      return m.decision === Decision.No && (await chatGone(m.card)) ? swipesDecided(m.rid, run) : cardDecided(m.rid, m.card, author?.userId, run);
    },
    [ToHost.SwipesRevert]: async (m) => cardDecided(m.rid, m.card, author?.userId, () => swipesNow.revert(m.card, m.decision)),
    [ToHost.SwipesReply]: async (m) => cardDecided(m.rid, m.card, author?.userId, () => swipesNow.reply(m.card, m.text)),
    [ToHost.SwipesChange]: async (m) => (await cardAllowed(m.card, author?.userId)) && swipesNow.change(m.card),
    [ToHost.SwipesHush]: async (m) => {
      const chat = m.chat ?? (m as { card?: { chat?: string } }).card?.chat;
      if (chat && !ai.owns(chat, author?.userId)) {
        return;
      }
      await swipesNow.hush({ agent: m.agent, kind: m.cardKind });
      await swipesShown();
    },
    [ToHost.ProposalPictures]: (m) => picturesOfProposal(m.id, (picture) => void post(picture)),
    [ToHost.PhoneShow]: async (m) => {
      const file = await showable(root, m.path, attachedTo(m.chat));
      file !== null && (await platform.openSource(root, { file, line: m.line ?? 1, col: 1 }));
    },
    [ToHost.PhoneFile]: async (m) => post({ kind: ToView.PhoneFileData, ...(await phoneFile({ root, attached: attachedTo(m.chat), path: m.path, line: m.line ?? 1, rid: m.rid }, shrinkPicture)) }),
    [ToHost.Plugin]: async (m) => post({ kind: ToView.Plugin, id: m.id, result: await pluginRun(m.ask) }),
    [ToHost.PluginEnable]: (m) => pluginList?.enable(m.id, m.enabled),
    [ToHost.PluginRemove]: (m) => pluginList?.remove(m.id),
    [ToHost.PluginInstall]: (m) => pluginList?.install(m.source),
    [ToHost.PluginNotice]: (m) => pluginList?.noticed(m.plugin, m.level, m.text),
    [ToHost.PluginApprove]: async (m) => {
      const out = await pluginList?.approveProject(m.id, m.hash);
      out && !out.ok && platform.notify(out.reason);
    },
    [ToHost.PluginDryRunDone]: (m) => pluginDry.done(m.request, m.report),
    [ToHost.PreviewReady]: () => usage?.previewReady(),
    [ToHost.PickApp]: (m) => pickApp(m.app, m.route),
    [ToHost.PreviewStalled]: (m) => usage?.track(START_FAILURES[m.cause], { error_class: m.cause }),
    [ToHost.NoSource]: () => logLine(terminalLine(running?.plan.framework ?? null)),
    [ToHost.Tags]: (m) => void (tagsGuessed = m.guessed),
    [ToHost.Cursor]: (m) => sharing.hostPointed(m.at),
    [ToHost.View]: (m) => sharing.hostViewed(m.at),
    [ToHost.UsageOpen]: (m) => (ai.refreshProviders(), void showUsage(m.period)),
    [ToHost.AiList]: (m) => (ai.list(m.reason), prepareAgents(), runsNow?.show()),
    [ToHost.AiWake]: (m) => ai.wake(m.chat, author?.userId),
    [ToHost.ImportList]: () => void chatImport.list(),
    [ToHost.ImportSession]: (m) => void chatImport.session(m, author?.userId),
    [ToHost.ImportText]: (m) => void chatImport.text(m, author?.userId),
    [ToHost.SettingsAsk]: postSettings,
    [ToHost.ApprovalsList]: () => post({ kind: ToView.Approvals, approvals: ai.approvals() }),
    [ToHost.AiStart]: async (m) => ((aiAgent = m.agent), aiStats?.started(m.agent), firstRequestChat(m.agent, author?.userId) ? ai.open(firstRequestChat(m.agent, author?.userId)!, undefined, undefined, author?.userId) : startedIn(m, author?.userId)),
    [ToHost.AiAdopt]: async (m) => ((aiAgent = m.agent), aiStats?.started(m.agent), await adoptedIn(m, author?.userId), void welcomeOf(author?.userId).talked()),
    [ToHost.AiSwitch]: async (m) => {
      const userId = author?.userId;
      aiAgent = m.agent;
      void ai.switchAgent(m.agent, m.chat, await roleOf(m.slug), userId).then(() => firstRequestHandedOff(userId));
    },
    [ToHost.AgentDefsList]: () => void sendAgentDefs(),
    [ToHost.AgentDefSave]: async (m) => (await seedTeam(root, firstProvider(), team), await saveAgent(root, m.agent), sendAgentDefs()),
    [ToHost.AgentDefRemove]: async (m) => (await seedTeam(root, firstProvider(), team), await removeAgent(root, m.slug), sendAgentDefs()),
    [ToHost.AgentsFoundList]: () => void agentImporting.changed(),
    [ToHost.AgentImportAdd]: (m) => agentImporting.add(m.refs),
    [ToHost.AgentImportIgnore]: (m) => agentImporting.ignore(m.refs),
    [ToHost.AgentImportRestore]: (m) => agentImporting.restore(m.refs),
    [ToHost.AgentStateSet]: async (m) => (await setAgentState(root, firstProvider(), m.slug, m.state, team), sendAgentDefs()),
    [ToHost.AgentImportAsked]: () => agentImporting.answered(),
    [ToHost.AgentImportRescan]: () => agentImporting.rescan(),
    [ToHost.Propose]: (m) => void (startedFromRequest || asks.propose(fixesOffer(m))),
    [ToHost.ConnectApp]: connectApp,
    [ToHost.AiSend]: async (m) => {
      const userId = author?.userId;
      const welcome = welcomeOf(userId);
      if (joinedFirst(m, userId)) {
        return true;
      }

      cloudNewer.chatSent(m.chat);
      noteAsk(m.chat);
      recentWords.push(m.text);
      recentWords.splice(0, Math.max(0, recentWords.length - 3));
      await checkpointsNow.make(CheckpointReason.BigTurn);
      aiStats?.sent();
      void welcome.talked().then((brief) => sentFromPanel(m, brief, userId)).then(proposalsHeard);
    },
    [ToHost.AgentRunApprove]: async (m) => {
      if (!runAllowed(m.id, author?.userId)) {
        return;
      }
      await entry.leave();
      await runsNow?.approve(m.id);
    },
    [ToHost.AgentRunEnter]: (m) => runAllowed(m.id, author?.userId) && entry.enter(m.id),
    [ToHost.AgentRunLeave]: () => entry.leave(),
    [ToHost.AgentRunReject]: (m) => rejectedRun(m.id, author?.userId),
    [ToHost.AiPickImage]: () => aiImagePicked(author?.userId),
    [ToHost.AiImageGet]: (m) => void ai.image(m.image, author?.userId),
    [ToHost.AgentAnswer]: viewAsks.answer,
    [ToHost.VisualShots]: async (m) => (await ledger.shotsLoaded, await ledger.shots.record(m.change, { before: m.before, after: m.after }), postHistory()),
    [ToHost.VisualGet]: async (m) => {
      await ledger.shotsLoaded;
      const shot = await ledger.shots.get(m.change);
      await post({ kind: ToView.Visual, change: m.change, before: shot?.before ?? null, after: shot?.after ?? null });
    },
    [ToHost.ReviewAsk]: (m) => ledger.reviewing.run(m.change),
    [ToHost.SwarmBegin]: (m) => swarmBox.begin(m.personas),
    [ToHost.SwarmTurn]: (m) => swarmBox.offer(m.turn),
    [ToHost.SwarmFinish]: (m) => swarmBox.finish(m.result),
    [ToHost.SwarmStop]: swarmBox.stop,
    [ToHost.SwarmCmdDone]: (m) => swarmCmds.answer(m.id, m.reply),
    [ToHost.PersonaSave]: (m) => personasNow.save(m.persona),
    [ToHost.PersonaRemove]: (m) => personasNow.remove(m.slug),
    [ToHost.ReviewUpdate]: (m) => personasNow.updateNote(m.id, m.patch),
    [ToHost.ReviewRemove]: (m) => personasNow.removeNote(m.id),
    [ToHost.AgentFile]: async (m) => {
      const { text, error } = await liveAnswers(FILE_ASKS[m.ask], m.file, Asker.Host);
      await post({ kind: ToView.AgentFile, id: m.id, text, error: error ?? null });
    },
    [ToHost.Active]: () => undefined,
    [ToHost.Stay]: () => undefined,
    [ToHost.AiCancel]: (m) => (aiStats?.cancelled(), ai.cancel(m.chat, author?.userId)),
    [ToHost.AiQueueEdit]: (m) => ai.editQueued(m.id, m.text, m.chat, author?.userId),
    [ToHost.AiQueueRemove]: (m) => ai.removeQueued(m.id, m.chat, author?.userId),
    [ToHost.DictateProbe]: () => void voice.probe(),
    [ToHost.VoiceAccept]: () => void voiceSetupNow.accept(),
    [ToHost.VoiceDecline]: () => void voiceSetupNow.decline(),
    [ToHost.DictateStart]: () => (ai.wake(), void voiceSetupNow.ready().then((ready) => (ready ? voice.start() : undefined))),
    [ToHost.DictateStop]: voice.stop,
    [ToHost.TalkStart]: () => (ai.wake(), void voiceSetupNow.ready().then((ready) => (ready ? talk.start() : undefined))),
    [ToHost.TalkStop]: (m) => talk.stop(m.events),
    [ToHost.TalkCancel]: talk.cancel,
    [ToHost.VoiceTalk]: (m) => void conversation.act(m.action),
    [ToHost.AiAnswer]: (m) => (aiStats?.answered(m.id, m.optionId), ai.answer(m.id, m.optionId, m.chat, author?.userId)),
    [ToHost.AiMode]: (m) => void ai.setMode(m.id, m.chat, author?.userId),
    [ToHost.AiConfig]: (m) => void ai.setConfig(m.id, m.value, m.chat, author?.userId),
    [ToHost.AiUpgradeSwitch]: (m) => void ai.upgradeModel(m.chat, author?.userId),
    [ToHost.AiOpen]: (m) => ai.open(m.chat, m.request, m.have, author?.userId),
    [ToHost.FileRefs]: async (m) => {
      const found = await Promise.all(m.paths.map((path) => referencedFile(root, path)));
      found.forEach((file) => file !== null && referenced.add(file));
      await post({ kind: ToView.FileRefs, resolved: Object.fromEntries(m.paths.map((path, at) => [path, found[at]])) });
    },
    [ToHost.PreviewRefresh]: async (m) => {
      const path = drawing ? null : await redrawPreview(m.spec as PreviewSpec);
      path && referenced.add(path);
      await post({ kind: ToView.PreviewFresh, from: m.from, path });
    },
    [ToHost.GitRefs]: async (m) => post({ kind: ToView.GitRefs, found: await refsNow.lookup(m.tokens) }),
    [ToHost.GitRefCard]: async (m) => post({ kind: ToView.GitRefCard, token: m.token, card: await refsNow.card(m.token) }),
    [ToHost.GitRefSee]: async (m) => post({ kind: ToView.GitRefSee, see: await refsNow.see(m.token, m.confirmed) }),
    [ToHost.FilesFind]: async (m) => post({ kind: ToView.FilesFound, request: m.request ?? null, files: await findFiles(root, m.query) }),
    [ToHost.ArtifactGet]: async (m) => post({ kind: ToView.ArtifactData, file: m.file, artifact: referenced.has(m.file) ? await artifactFile(root, m.file) : null }),
    [ToHost.ShowFile]: async (m) => {
      const file = referenced.has(m.file) ? await referencedFile(root, m.file) : null;
      file !== null && platform.showFile?.(isAbsolute(file) ? file : join(root, file), m.how);
    },
    [ToHost.SaveFile]: async (m) => {
      const ask = saveAskOf(m);
      const result = ask && platform.saveFile ? await platform.saveFile(ask).catch(() => null) : null;
      const answer = result ?? { ok: false as const, reason: ask ? 'Saving is not available here.' : 'Nothing to save.' };
      await post({ kind: ToView.FileSaved, id: m.id, ...answer });
    },
    [ToHost.OpenFile]: async (m) => {
      const file = await projectFile(root, m.file);
      if (file !== null) {
        await platform.openSource(root, { file, line: m.line ?? 1, col: 1, endLine: m.endLine });
        return;
      }
      const outside = isAbsolute(m.file) ? await referencedFile(root, m.file) : null;
      outside !== null && platform.showFile?.(outside, FileShow.Reveal);
    },
    [ToHost.AiRename]: (m) => ai.rename(m.chat, m.title, author?.userId),
    [ToHost.AiDelete]: (m) => void ai.remove(m.chat, author?.userId),
    [ToHost.AiArchive]: (m) => void ai.archive(m.chat, m.archived, author?.userId),
    [ToHost.AiRetry]: async (m) => {
      const userId = author?.userId;
      await checkpointsNow.make(CheckpointReason.BigTurn);
      void ai.retry(m.chat, userId).then(() => firstRequestHandedOff(userId));
    },
    [ToHost.AiRelease]: (m) => ai.release(m.chat, author?.userId),
    [ToHost.Viewing]: (m) => viewing.report(m.chats, m.focused),
    [ToHost.AiPolicy]: (m) => ai.setPolicy(m.policy),
    [ToHost.AiHelper]: (m) => ai.setHelper(m.provider, m.allowed),
    [ToHost.AiCompact]: (m) => ai.setCompact(m.target, m.setting, author?.userId),
    [ToHost.AgentToolsAsk]: (m) => void projectRoots().then((roots) => agentTools(m.agent as AcpId, userHome, roots)).then((tools) => post({ kind: ToView.AgentTools, tools })),
    [ToHost.MemoryAsk]: (m) => void agentMemory.view(m.slug).then((memory) => post({ kind: ToView.Memory, memory })),
    [ToHost.MemorySave]: (m) => void agentMemory.edit(m).then((memory) => post({ kind: ToView.Memory, memory })),
    [ToHost.MemoryDecide]: (m) => void agentMemory.decide(m.id, m.approve).then(() => agentMemory.view(m.slug)).then((memory) => post({ kind: ToView.Memory, memory })),
    [ToHost.GoalsList]: () => void goalsShown(),
    [ToHost.NeverAgainList]: () => void neverAgainShown(),
    [ToHost.NeverAgainAdd]: async (m) => {
      await neverAgain.add({ text: m.text, where: m.where });
      await neverAgainShown();
    },
    [ToHost.NeverAgainRemove]: async (m) => {
      await neverAgain.remove(m.id);
      await neverAgainShown();
    },
    [ToHost.SkillDecide]: (m) => void skillsAsked.decide(m.name, m.decision)
  };

  const strictKey = (ask: EditAsk | ApplyAsk) => JSON.stringify(ask);

  const looseKey = (ask: EditAsk | ApplyAsk) => JSON.stringify({ ...ask, scope: undefined, cls: undefined });

  const askKey = (ask: EditAsk | ApplyAsk, by: Author | undefined) => (by?.approver === Approver.Self ? looseKey(ask) : strictKey(ask));

  const approvedAsk = (message: Authored) => ((message.kind === ToHost.Edit || message.kind === ToHost.ApplyProps) && message.gate === Gate.Apply ? message.ask : null);

  function keepAuthor(key: string, by: Author) {
    const asked = approvals.get(key) ?? new Map<string, Author>();
    asked.set(by.userId, by);
    approvals.set(key, asked);
  }

  function takeAuthor(key: string, by: Author | undefined): Author | undefined {
    const asked = approvals.get(key);
    const found = by ? asked?.get(by.userId) : [...(asked?.values() ?? [])].at(-1);
    found && asked?.delete(found.userId);
    asked?.size === 0 && approvals.delete(key);

    return found;
  }

  const approvesOwn = (message: Authored) => message.by?.approver === Approver.Self;

  function approverOf(message: Authored, ask: EditAsk | ApplyAsk): { author: Author | undefined; allowed: boolean } {
    const found = takeAuthor(askKey(ask, message.by), message.by);

    return { author: found, allowed: !message.by || (approvesOwn(message) && found !== undefined) };
  }

  async function apply(message: Authored) {
    const ask = approvedAsk(message);
    const approval = ask ? approverOf(message, ask) : null;
    if (approval && !approval.allowed) {
      return;
    }
    author = approval ? approval.author : message.by;
    try {
      return await (handlers[message.kind] as (m: HostMessage) => unknown)(message);
    } finally {
      author = undefined;
    }
  }

  function peerSignalled(by: Author, message: HostMessage): boolean {
    switch (message.kind) {
      case ToHost.Selected:
        sharing.peerSelected(by.userId, message.at);
        return true;
      case ToHost.Cursor:
        sharing.peerPointed(by.userId, message.at);
        return true;
      case ToHost.View:
        sharing.peerViewed(by.userId, message.at);
        return true;
      default:
        return false;
    }
  }

  const offersAgent = async (agent: string, slug: string | null): Promise<boolean> => {
    const installed = acpAgents((platform.ai?.env ?? (() => machineEnv()))()).some((each) => each.id === agent && each.installed);
    if (!installed || slug === null) {
      return installed;
    }

    return (await withTeam(root, firstProvider(), team)).some((each) => each.slug === slug && each.provider === agent && allows(each, AgentReach.StartsAlone));
  };

  let phoneTurn: Promise<unknown> = Promise.resolve();

  const vetPhone = async (message: Authored): Promise<boolean> => {
    const refusal = await phoneScopeLimit(message, {
      root,
      ownsChat: (id) => ai.present(id),
      sees: async (id) => (await proposalsNow.ready()).some((one) => one.id === id) || (runsNow?.list() ?? []).some((run) => run.id === id),
      decided: async (id) => (await proposalsNow.decided()).some((one) => one.id === id),
      names: async (chat, path) => namedInChat(ai.transcripts.of(chat)?.items ?? [], path, root) || (await verifiedFile(attachedTo(chat), path)) !== null,
      offers: offersAgent
    });
    refusal !== null && (await post({ kind: ToView.MessageRefused, of: message.kind, reason: refusal }));

    return refusal === null;
  };

  const resumed = destination?.resume().catch(() => undefined) ?? Promise.resolve();

  platform.receive((message: Authored) => {
    if (cameFromPhone(message)) {
      phoneTurn = phoneTurn.then(async () => (await vetPhone(message)) && void received(message));

      return;
    }

    return received(message);
  });

  function received(message: Authored) {
    if (message.by && peerSignalled(message.by, message)) {
      return;
    }

    return dispatchReceived(message);
  }

  function dispatchReceived(message: Authored) {
    const refusal = tagsGuessed && editsElement(message) ? guessedRefusal(running) : null;
    if (refusal) {
      return post({ kind: ToView.Edited, ok: false, reason: refusal });
    }
    const kind = editKindOf(message);
    if (kind === EditKind.Other && !message.by) {
      return (handlers[message.kind] as (m: HostMessage) => unknown)(message);
    }
    const id = editIdOf(message);
    const write = async () => (await checkpointsNow.ready(), kind === EditKind.Other || (editKind = kind), apply(id === null ? message : untracked(message)));

    return queue.run(() => (id === null ? write() : appliedOnce(id, message, write)));
  }

  async function appliedOnce(id: string, message: Authored, write: () => Promise<unknown>) {
    repeated = (message as Tracked).resent ? editNameOf(message) : null;
    try {
      await journal.once(id, { write, resume: edits.resume, resumed: (out) => edited(out, null) });
    } finally {
      repeated = null;
    }
  }

  function pick(x: number, y: number): Promise<Pick | null> {
    const id = ++nextPick;
    return new Promise((resolve) => {
      picks.set(id, resolve);
      setTimeout(() => (picks.delete(id), resolve(null)), PICK_TIMEOUT_MS);
      post({ kind: ToView.Pick, id, x, y });
    });
  }

  async function showRoute(next: string | undefined) {
    if (!next) {
      return;
    }
    route = next;
    await showApp();
  }

  const shareWithRetries = async (projectName: string, { attempts = SHARE_ATTEMPTS, delayMs = SHARE_RETRY_MS } = {}) => {
    for (let attempt = 1; ; attempt++) {
      await sharing.start(projectName);
      const outcome = sharing.outcome();
      if (outcome.live || attempt >= attempts) {
        return outcome;
      }

      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  };

  return {
    root: () => root,
    start: () => startServer(),
    share: shareWithRetries,
    reshare: async (projectName: string) => {
      await sharing.stop();

      return shareWithRetries(projectName, { attempts: 1 });
    },
    attachUrl,
    addPlugin: installPlugin,
    stop: async () => {
      stopping = true;
      void settingsNow.then((guard) => guard?.dispose());
      stopAccountWatch?.();
      void conversation.act(VoiceTalkAction.Cancel);
      conversation.close();
      remoteWatching.stop();
      forgetOauth();
      close();
      [welcome, ...welcomes.values()].forEach((each) => each.release());
      ai.close();
      awake.release();
      await runsNow?.closeAll(outlivesEditor);
      live.dispose();
      usages.dispose();
      classes.dispose();
      variantsWatching.dispose();
      proposalsWatching.dispose();
      inboxWatching.dispose();
      boardsWatching.dispose();
      agentSourcesWatching.dispose();
      clearInterval(signalsTimer);
      routinesStop();
      routinesWatching.dispose();
      asksWatching.dispose();
      personasWatching.dispose();
      flowsWatching.dispose();
      externalsNow.stop();
      externalsFront.stop();
      pluginList?.stop();
      await sharing.stop();
      await (await published)?.stop();
      await designLoop.close();
      aiStats?.ended();
      carry.stop();
      await usage?.end();
    },
    routines: routinesNow,
    usageChanged: () => usage?.recheck(),
    away: () => usage?.away(),
    back: () => usage?.back(),
    url: () => running?.url ?? null,
    presence: () => presence,
    showApp,
    showRoute,
    settingsChanged: () => (void carry.settingsChanged(), postSettings()),
    pluginsChanged: () => pluginList?.restart(),
    pick,
    edit,
    undo,
    change: (row: string, value: string) => post({ kind: ToView.Change, row, value })
  };
}
