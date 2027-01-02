<script lang="ts">
  import { NAME_ATTR } from '../../../packages/source-map/src/layer-names.js';
  import type { DiffView } from '../host/ai/agent-session';
  import { remoteMedia } from './remote-media';
  import { accountLogin } from './account-login';
  import { loginRouteOf } from './flow-gates';
  import PanelLeft from '@lucide/svelte/icons/panel-left';
  import PanelRight from '@lucide/svelte/icons/panel-right';
  import Play from '@lucide/svelte/icons/play';
  import { escapeHeldByLayer, noteEscape } from './escape-layer';
  import { BrowserWhere, browserUrlOf, pageUrlOf, routeOf } from './app-address';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import RotateCw from '@lucide/svelte/icons/rotate-cw';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import Clapperboard from '@lucide/svelte/icons/clapperboard';
  import Copy from '@lucide/svelte/icons/copy';
  import Database from '@lucide/svelte/icons/database';
  import FileText from '@lucide/svelte/icons/file-text';
  import Maximize2 from '@lucide/svelte/icons/maximize-2';
  import MessageSquare from '@lucide/svelte/icons/message-square';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import TerminalIcon from '@lucide/svelte/icons/terminal';
  import SideToggle from './SideToggle.svelte';
  import { Side } from './side-toggle';
  import AppWindow from '@lucide/svelte/icons/app-window';
  import Tick from '@lucide/svelte/icons/check';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import { Layout, SaveLine, SheetKind, NavTab, closeTop, layoutOf, openSheet, feegoShown, pageNameOf, saveLineOf } from './phone';
  import { sheetBack } from './sheet-back';
  import { NO_ANSWER_NOTE, Restore, refusalText, restoreFor } from './edit-refusal';
  import { textAnswer } from './text-answer';
  import { centerFor, followFor, scrollFor, writeInSheet } from './phone-element';
  import { leaveProject } from './phone-leave';
  import { boardItems, editsOf, flowItems, pageItems } from './phone-project';
  import { barTabOf, headOf, placesOf } from './phone-places';
  import { INK_LIGHT, cornerOf, cssOf, inkOn, type Rgb } from './phone-tone';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import { LiveProp, Side as BoxSide } from '@feega/live-edit/live-fields';
  import { ElementState } from '@feega/live-edit/element-state';
  import type { Styles } from './controls';
  import X from '@lucide/svelte/icons/x';
  import { onDestroy, onMount, tick, untrack } from 'svelte';
  import { fade } from 'svelte/transition';
  import { FROM_CHAT, Haptic, OPEN_CHAT } from '../../../packages/app-bridge/src/bridge';
  import { buyVia, app as inApp, barOf, savedEdge } from './app-mode';
  import { MOVES, Shortcut, isBadgesKey, isMac, isRedo, letterOf, needsBareFocus, shortcutOf, typingIn } from './selection-keys';
  import { emailMoment } from './email-moment';
  import { typingGuard } from './typing-guard';
  import { Company } from './flow-picks';
  import { keepAnchor, rowsAbove, Click, NONE, Surface, clickOf, contains, extend, keyOf, only, primary, refOf, selectionFrom, siblingsOf, toggle, visibleRows, type Selection } from './selection';
  import type { SupportItem } from '../support';
  import { BRIDGE_READY, GitState, DriftScope, IgnoreOp, type Ignored, AccountState, type AgentId, CloudAction, type CloudState, Mode, OnboardingStep, Move, ServerAction, ServerReach, Slot, ShareState, ReviewState, VerdictKind, type ChangeRow, type DesignItem, type DriftView, type TextDriftView, type FontChoice, type LayerNode, type LibraryEntry, type Palette, ServerState, TalkState, type ServerInfo, type SignInView, Styling, TabRow, ToHost, ToView, VisitorKind, WebviewUsage, type AdapterRow, type Impact, type ImpactAsk, type Pick, type Prefs, type Source, type ViewMessage } from '../messages';
  import { desktopShell, fromHost, hostKind, hurryLink, inCloud, inVscode, onLinkState, onWrite, request, toHost, paneId, voice } from './host';
  import { setPendingErrorSink } from './pending';
  import SessionEnded from './SessionEnded.svelte';
  import CutOff from './CutOff.svelte';
  import LostEdits from './LostEdits.svelte';
  import { cutOff, watchSession } from './cut-off.svelte';
  import { Cut } from './session-watch';
  import { readBack } from './way-back';
  import { cloudWork, cloudWorkHeard, watchCloud } from './cloud-work-state.svelte';
  import { imageSaved } from './image-file.svelte';
  import { iconDrawn, iconsFound } from './icon-search.svelte';
  import { Hearing, pageBridge, sourceText } from './page-bridge';
  import { pickOfText, textFateOf, textSessionIn, TextFate, TEXT_MOVED_NOTICE, type TextSession } from './board-text-edit';
  import Properties from './Properties.svelte';
  import { isContentTag } from '../host/content/editability';
  import LocaleSwitch from '../../../packages/cms-ui/src/LocaleSwitch.svelte';
  import TranslationBadge from './TranslationBadge.svelte';
  import type { Table as TranslationTable } from '@feega/site-text/i18n-table';
  import { Routing } from '@feega/site-text/i18n-library';
  import { switchTo } from '@feega/site-text/i18n-locale';
  import { Origin } from '@feega/site-text/i18n-resolve';
  import type { LocaleInfo, TranslationInfo } from '../host/content/translations';
  import type { FormatInfo } from '../host/content/formats';
  import type { FormatEdit } from '@feega/site-text/i18n-format';
  import { askOf as askOfTarget, multiAsksOf } from './multi-props';
  import { Arrow, NudgeKind, netStep, nudgeOf } from './arrow-nudge';
  import { SizeGrip, shownSizes, type Sized, type Sizes } from './size-grips';
  import { initialOffsets, offsetsFromHost, type OffsetSide } from './position-box';
  import BreakpointBar from './BreakpointBar.svelte';
  import SchemeToggle from './SchemeToggle.svelte';
  import { DEFAULT as DEFAULT_THEME_ENTRY, DEFAULT_THEME, type Theme } from '@feega/live-edit/themes';
  import { stillThere, themeBadge, writtenTheme } from './theme-pick';
  import { DEFAULT_BREAKPOINTS, rangeOf, type Breakpoints, type Range } from '@feega/live-edit/breakpoints';
  import type { Scales } from '@feega/live-edit/theme-scales';
  import { ALL_SIZES } from '@feega/live-edit/breakpoints';
  import { FOLLOW, badgeText, frameTarget, reachItems, resetAsks, textMarker, writeTarget } from './responsive';
  import { badgeOf } from './states';
  import Interactions from './Interactions.svelte';
  import Attributes from './Attributes.svelte';
  import CollectionsBar from './CollectionsBar.svelte';
  import InviteClient from './InviteClient.svelte';
  import HandoffMenu from './HandoffMenu.svelte';
  import ShareMenu from './ShareMenu.svelte';
  import { ShareItem, ShareLook } from './share-menu';
  import { AgentRoute, agentRoute, menuOf, parseEmails, type Handoff } from './handoff-menu';
  import UsagePanel from './UsagePanel.svelte';
  import { EMPTY_REPORT, ringOf } from './usage-view';
  import { UseGroup } from '../host/usage/credit-use';
  import type { UsageReport } from '../host/usage/usage-desk';
  import { creditsOfferOf, creditsUsedPercent, sendBlock, startingAgent } from './ai-view';
  import type { HandoffFacts } from '../host/handoff-facts';
  import DataEmpty from './DataEmpty.svelte';
  import EmptyState from './EmptyState.svelte';
  import { dataAgentPrompt, DataEmptyKind } from './data-agent-prompt';
  import { hasNoRows } from './dashboard-empty';
  import DataBar from './DataBar.svelte';
  import DataHome from './DataHome.svelte';
  import { ownTabs } from './own-tabs.svelte';
  import { DataKind, isEmpty, isListed, keptSelection, movedBefore, type DataLists, type DataSelection } from './data-mode';
  import type { DashboardResult } from '../host/data/dashboard-run';
  import type { ActionNote, ActionPreview, ActionRequest } from './dashboard-actions';
  import type { DashboardRow } from '../host/data/dashboard-store';
  import type { ControlState } from '../host/data/dashboard-controls';
  import { EMPTY_NAV, NavIcon, NavTargetKind, type Nav, type NavTarget } from '../host/nav/nav-spec';
  import { orderedBy } from '../host/nav/nav-ops';
  import { dropPin, livePins, unpinned } from './nav-pins';
  import { highlightSelector } from './data-view';
  import { changeKey, type Change as DataChange, type Outcomes as DataOutcomes } from './data-edit';
  import { ROW_PAGE, type Cell, type DataResult, type DataSummary, type Row as DataRow } from '../host/data/data-model';
  import ContentEditor from './ContentEditor.svelte';
  import CollectionSkeleton from '@feega/cms-ui/collections/Skeleton.svelte';
  import { SkeletonShape } from '@feega/cms-ui/collections/skeleton';
  import { entriesPort } from './entries-port';
  import type { CollectionView } from '../../../packages/md-collections/src/types';
  import ScheduleBox from './ScheduleBox.svelte';
  import { overlayDrafts } from './team-overlay';
  import { renderedInto, renderedOf, type Rendered } from '../../../packages/cms-ui/src/seo-view';
  import { Check, Fix, findingsOf, h1Of } from '../audit';
  import type { Changes as SeoChanges, Seo } from '@feega/site-text/seo/index';
  import { Part, SavedNote, looksOf, roleOfVisitor, Role } from './content-chrome';
  import { dataEntry, humanChange, inOrder, type Entry } from './content-changes';
  import { CollectionKind, PREVIEW_MIN_PX, canTogglePreview, previewFits, previewOf as cmsPreviewOf, selectionAfterViews, togglePreview, touchesEntries, type CmsSelection, type PreviewChoice } from './cms';
  import { FormKind, Patch, Viewer, fieldItems, formItems, sectionsOf, type FormItem, type Sibling } from './page-form';
  import { TREE, TREE_PATCH, TREE_RESULT, AiState, HOST_WAIT_NOTICE, Hold, type EditAsk, type TreeRow } from '../messages';
  import type { FormMessage } from '@feega/site-text/form-messages';
  import type { Layout as WorkspaceLayout, Project } from '../host/workspace-model';
  import { formMessageEdits, formMessageItems } from './form-message-items';
  import SwipeOverlay from './SwipeOverlay.svelte';
  import { openSwipe, swipe } from './swipe-state.svelte';
  import { withdrawMessage, type PendingProposalEdit } from './review-deck';
  import { RunStatus } from '../host/agent-runs/run-view';
  import { ContextClearReason } from './ai-chip';
  import type { ProposalOverview } from '../host/proposals/overview';
  import type { RoutineRow } from '../host/routines/rows';
  import type { RoutineProblem } from '../host/routines/store';
  import type { Proposal } from '../host/proposals/proposal';
  import { ideasPrompt } from './prototype-view';
  import type { VariantsView } from '../host/page-variants';
  import ForcedStateFrame from './ForcedStateFrame.svelte';
  import DesignSwipe from './DesignSwipe.svelte';
  import { NOT_FOUND_ROUTE, PageStateChoice, STATE_CHOICES, Way, wayOf } from './page-states';
  import { pageTitle, withLocaleOf, withoutLocale } from './page-title';
  import { pageEntries } from './content-pages';
  import { pageOfFile } from '../host/page-route';
  import { imageRefusal } from '../host/image-rules';
  import { readAsBase64 } from './image-file.svelte';
  import { sendState, SendState, sourceOf as sourceFrom, TEAM_POLL_MS } from './content-view';
  import { historyRows, pageDots, trailOf } from './page-trail';
  import { Input } from '../host/content/field-types';
  import AreaBoundary from './AreaBoundary.svelte';
  import ModeRail from './ModeRail.svelte';
  import RailTip from './RailTip.svelte';
  import ChatWindows from './ChatWindows.svelte';
  import ChatColumn from './ChatColumn.svelte';
  import { openIn } from './chat-actions';
  import { leadRedocked } from './chat-panels';
  import { chatPanels } from './chat-panels-state.svelte';
  import { front, type Panels } from './chat-panels';
  import { mainInstead } from './agent-open';
  import { openChats } from './open-chats.svelte';
  import { emptyRail, railChangeOf } from './chat-groups';
  import { localRail, sendRail } from './chat-rail.svelte';
  import WorkTabs from './WorkTabs.svelte';
  import SideRail from './SideRail.svelte';
  import { RAIL_DEFAULT_PX, clampRail, railWidthFrom } from './rail-width';
  import RailPopover from './RailPopover.svelte';
  import LogoMenu from './LogoMenu.svelte';
  import PhonePanel from './PhonePanel.svelte';
  import { teamMenuOf } from './team-view';
  import { HostShell, LogoPage, LogoPlace, PLAN_URL, shortcutRows } from './logo-menu';
  import { actionsOf, Topic } from './settings-topics';
  import { SHORTCUTS as CLASSIC_SHORTCUTS } from './shortcuts-list';
  import PageCut from './PageCut.svelte';
  import ShellHole from './ShellHole.svelte';
  import { bridge as deskBridge, desk as deskNow, frameClasses, report as reportDesk, startDesk } from './desk-state.svelte';
  import { DeskAct, MenuPart, PART_AT, ProjectKind, ProjectStatus, SeatRole, type DeskTabAsk, type MenuProject } from './project-menu';
  import { localChatsOf } from './local-chats';
  import { farRowId, farRowsOf, farSwitchOf } from './far-chat';
  import { takeOnce } from './take-once';
  import ActionPill from './ActionPill.svelte';
  import { RowKind, languageName, type MenuGroup, type MenuRow } from './menu-rows';
  import { playBar } from './play-bar.svelte';
  import { playNav } from './play-nav.svelte';
  import NoticeLine from './NoticeLine.svelte';
  import { problemFading } from './problem-fade.svelte';
  import { askFromApp, withdrawAsk } from './feego-asks.svelte';
  import { bindWork, work } from './work-tabs.svelte';
  import { camera, template } from './camera-policy.svelte';
  import { duplicated as tabDuplicated, moved as tabMoved, newTab, ordered as tabOrdered, parsed as tabParsed, remembered as tabRemembered, reopened as tabReopened, type Entry as TabEntry, type Saved as TabSaved, type TabList, Pick as TabPick, type BarTab, type Tab as WorkTab } from './tab-bar';
  import { bestOf, fillRoute, paramsOf } from '../route-match';
  import type { PageRow } from './pages';
  import { mismatchLine, tabNamesOf, titlesOf } from './page-titles';
  import { EMPTY_LINE } from './who-working';
  import { NEW_VIEW, NEW_VIEW_REQUEST, viewKey, viewOfKey } from './own-views';
  import { EMPTY_MEMORY, candidatesOf, loadMemory, nextProposal, saveMemory, targetKey } from './view-proposals';
  import type { Memory, Proposal as ViewProposal } from './view-proposals';
  import RolesList from './RolesList.svelte';
  import { rolesState } from './roles-state.svelte';
  import { differences, exceptionKey, fixRequest, loadExceptions, looksByRoute, rulesBlock, rulesOf, saveExceptions, type Looks, differenceLine } from './design-roles';
  import { Face, TABS, column, showFace } from './chat-registry.svelte';
  import { beforeAfter, closeBeforeAfter, pagesAre } from './before-after/before-after.svelte';
  import { facts as swipeFacts } from './swipes/swipe-deck.svelte';
  import { ColumnWidth, SideTab, Skin, dockedWidth, inChatLayout, saveChatWidth, skinOf } from './chat-layout';
  import type { Float } from './chat-float';
  import { ControlsKind, controlsKindOf, pointerOf } from './controls-bar';
  import ChatShell from './ChatShell.svelte';
  import TopBarPill from './TopBarPill.svelte';
  import { askGroupMenu } from './group-menu-open.svelte';
  import TopChats from './TopChats.svelte';
  import { activityOf } from './chats-dot';
  import PaneHead from './PaneHead.svelte';
  import PagePane from './PagePane.svelte';
  import { Says, framesOf, placeFor, routeAfter, saysTheSame, type PaneState } from './page-pane';
  import { hearMain, paneNow, paneSays, seenIn } from './page-pane.svelte';
  import { openWindow } from './pane-window';
  import { watchPanels } from './open-panels';
  import Segmented from './Segmented.svelte';
  import { BarCommand, type BarDo } from '../agents/top-bar';
  import { restoreBar, topBar } from './top-bar.svelte';
  import { barOf as barEntries, closedTab, fits, freshLayout, groupOf, hasRoom, joined, layoutOf as savedLayout, leadOf, loneView, openGroup, openViews, rectsOf, scattered, separated, settled, shownTab, tabsOf as membersIn, withChat, type Drop as ViewDrop, type Layout as ViewLayout, type Views as PaneViews, type Room, type Spot as ViewSpot } from './pane-layout';
  import ViewLine from './ViewLine.svelte';
  import { backHeard, checkpointsHeard, titleHeard, undoneHeard } from './checkpoints.svelte';
  import DocumentTab from './DocumentTab.svelte';
  import { mountShow, showSteps, view as shownByAgent } from './view-actions.svelte';
  import { APP_READY, app, lookAgain, modeShown, pagesShown, pieceShown, presenceHeard, kindShown } from './app-state.svelte';
  import { showsPages, type AppPresence } from '../app-presence';
  import type { StartProblem } from '../host/start-problem';
  import { fixAsk, troubleAfter } from './app-trouble';
  import { Piece, SHELL, Zone } from './shell-plan';
  import { firstStoreOf, takeFirst } from './first-chat.svelte';
  import { keepDraft } from './home/keep-draft';
  import { keepWork, workFlushed } from './home/keep-work';
  import { stageKey, stageLive, stageSize } from './home/stage-picture';
  import { sceneOf, workOf, WORK_VERSION, type WorkMemory } from './home/work-memory';
  import { camerasSaved, seedCameras } from './place-cameras';
  import { homeDictation } from './home/home-dictation';
  import { hasHome, home, homeAccount, homeAccountAct, homeTalk, landed } from './home/home.svelte';
  import { homeMenu } from './home/home-menu';
  import MenuRows from './MenuRows.svelte';
  import { drawsProject } from './home/home-only';
  import { Place as HomePlace } from './home/place';
  import { homeAgentsFromView } from './feego-pages';
  import BringDialog from './home/BringDialog.svelte';
  import { bringing } from './home/bring.svelte';
  import type { Arrival as HomeArrival } from './home/home-bridge';
  import type { HeldFiles, HomeChat } from './home/home-chat';
  import HomeStart from './home/HomeStart.svelte';
  import HomeList from './home/HomeList.svelte';
  import HomeAsks from './home/HomeAsks.svelte';
  import StageWait from './home/StageWait.svelte';
  import ProductHead from './home/product/ProductHead.svelte';
  import { product } from './home/product/product.svelte';
  import FieldsPanel from './FieldsPanel.svelte';
  import LayersStrip from './LayersStrip.svelte';
  import PickerPanel from './PickerPanel.svelte';
  import { PickKind, type Placing } from './picker';
  import { AddTab, add, showAdd, strip, toggleStrip, where } from './layers-strip.svelte';
  import { AGENT_LABEL, WIDE_SETTLE_MS, WORK_LOG_CAP, WORK_TICK_MS, Doer, foldersOf, labelOfRoute, type Mark, type Touched } from './who-working';
  import { chatWindows } from './chat-windows.svelte';
  import { RailMark } from './chat-window-states';
  import type { Rect } from './window-geometry';
  import { RoomPlan, rightIdle, rightToggled, rightYields, roomPlan } from './canvas-room';
  import { viewContext } from './view-context';
  import { viewFacts } from './view-facts.svelte';
  import { Centre, Door, boardUpAt, placeAfter, savedPlace, EDITOR_OF, EditorMode, FRAMELESS_IN_CHAT, LeftPanel, MODES, RightPanel, SWITCH_SHOWN, SwitchMode, TopBar, ViewRole, WhereField, editorModeOf, landingOfPick, modeAfterView, switchOf, tabsOfSwitch } from './editor-mode';
  import { outlineKey, outlineOf } from './content-outline';
  import { AskTarget, BOARD_ITEMS, BottomItem, PAGE_VIEW_ITEMS, askTargetOf, bottomItemsOf, staysBeside } from './bottom-bar';
  import BoardTools from './BoardTools.svelte';
  import EditDestinationMenu from './EditDestinationMenu.svelte';
  import { EditDestination } from '../host/edit-destination/destination';
  import type { SessionView } from '../host/git-session/view';
  import type { EditConfirm, EditView } from '../host/edit-destination/destination';
  import { outlineProbes } from './outline-probe';
  import { nextKindAfter, type BlockKind } from '../host/content/blocks';
  import { Placement, MediaAttribute, type Probe } from '../host/content/agency-types';
  import type { ContentState } from '../host/content/content-state';
  import { wiringState } from './wiring-state.svelte';
  import ClassesSection from './ClassesSection.svelte';
  import { classesState, classOfKey } from './classes-state.svelte';
  import { editingLabel, editTarget } from './class-view';
  import Lightbulb from '@lucide/svelte/icons/lightbulb';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import ModeSwitch from './ModeSwitch.svelte';
  import PhoneSheet from './PhoneSheet.svelte';
  import PhoneFeego from './PhoneFeego.svelte';
  import { Where as FeegoWhere } from './phone-gate';
  import PhoneTop from './PhoneTop.svelte';
  import PhoneNav from './PhoneNav.svelte';
  import { Life } from './glance';
  import PhoneFrame from './PhoneFrame.svelte';
  import PhoneProject from './PhoneProject.svelte';
  import PhoneFlow from './PhoneFlow.svelte';
  import PhoneBoardAdd from './PhoneBoardAdd.svelte';
  import PhoneBoardItem from './PhoneBoardItem.svelte';
  import { boardTools } from './board-tools.svelte';
  import { boardTitle } from './phone-board';
  import { pickFlow } from './phone-flow';
  import PhoneElement from './PhoneElement.svelte';
  import { Place as ElementPlace, scopeLabel } from './phone-element';
  import CloseButton from './CloseButton.svelte';
  import { CanvasNotice, arrivalOrder, layerOf } from './canvas-stack';
  import NoticesStack from './Notices.svelte';
  import { joinedLine } from './notice-stack';
  import type { Notices } from '../host/whats-new';
  import BranchMenu from './BranchMenu.svelte';
  import { triggerOf } from './branch-view';
  import ChecksMenu from './ChecksMenu.svelte';
  import ChangesSession from './ChangesSession.svelte';
  import PageVariantDialogs from './PageVariantDialogs.svelte';
  import { variantRows } from './variant-rows';
  import BadgesToggle from './BadgesToggle.svelte';
  import FeegaMenu from './FeegaMenu.svelte';
  import { CLOUD_STARTING, envPageUrlOf, sandboxCloudOf } from './cloud-menu';
  import { previewLockedOf } from './client-preview-view';
  import type { GithubMenu } from '../host/github-account';
  import { FigmaStep, type FigmaView, type OpenTarget } from '../host/figma-view';
  import { routinesPort } from './routines-port';
  import { authoredClasses } from './authored-classes';
  import { BeforeAfterView, BoardCanvas, ChangesTab, CollectionsView, CompareView, ConnectorsDialog, ContentSide, DataPanel, DesignPanel, FigmaImport, LibraryDialog, OnboardingDialog, PageForm, PencilImport, PenpotImport, PluginBrowser, SettingsDialog, ProductStage, ReviewDeck, RoutinesPanel, SeoPanel, SwarmTests, TranslationsPanel, ViewTabHost } from './lazy-screens';
  import { bring } from './design-bring.svelte';
  import { designInCode, designSeen, designsFor } from './designs-list.svelte';
  import { heardDesigns, wire } from './designs-read.svelte';
  import { wroteFiles } from './design-wrote';
  import type { PenpotView } from '../host/penpot/penpot-view';
  import { ImportSource } from './import-sources';
  import ConnectorsButton from './ConnectorsButton.svelte';
  import { closeConnectors, connectors } from './connectors.svelte';
  import type { InviteResult, ProfileView } from '../host/onboarding-profile';
  import type { SetupAsk } from '../host/welcome-host';
  import type { Team } from '../host/teams';
  import RevertDialog from './RevertDialog.svelte';
  import type { Replacement } from '../host/design-data/apply';
  import ImportReplaceDialog from './ImportReplaceDialog.svelte';
  import { DesignKind } from '../host/design-data/types';
  import type { DesignHandoff, HandoffAsk } from '../host/design-data/handoff';
  import AppPicker from './AppPicker.svelte';
  import { appOffers } from './app-offers.svelte';
  import AgentGoals from './AgentGoals.svelte';
  import AgentMemory from './AgentMemory.svelte';
  import { presence } from './header-presence.svelte';
  import { pageActions } from './pages-menu.svelte';
  import Dialog from './Dialog.svelte';
  import { DialogSize } from './dialog';
  import ProjectMenu from './ProjectMenu.svelte';
  import type { AppOffer } from '../host/app-offers';
  import { cardsOf } from './plugin-browser';
  import ProfileAsk from './ProfileAsk.svelte';
  import WelcomeCard from './WelcomeCard.svelte';
  import { welcomeDismissed, welcomeUp } from './welcome-spot';
  import { isShown, shownAfter } from './board-area-shown';
  import { boardOffer, postAsks } from './board-offer';
  import { openConnectors } from './connectors.svelte';
  import FollowAsk from './FollowAsk.svelte';
  import FollowPill from './FollowPill.svelte';
  import DataCursors from './DataCursors.svelte';
  import * as trail from './follow';
  import { Following, type Seen } from './follow';
  import { follows } from './follow-state.svelte';
  import type { AgentPoint } from '../agents/agent-point';
  import { Place as WorkPlace } from '../agents/agent-place-kind';
  import { FRESH, GOALS, Goal, Phase as WelcomePhase, type Facts, type Welcome } from '../welcome/welcome';
  import StarPrompt from './StarPrompt.svelte';
  import { STAR_URL, starVisible } from '../star-prompt';
  import { TELEMETRY_DOCS_URL } from '../telemetry-docs';
  import ServerPopover from './ServerPopover.svelte';
  import SignInDialog from './SignInDialog.svelte';
  import SignInRows from './SignInRows.svelte';
  import SignInMenu from './SignInMenu.svelte';
  import { dialogKind, DialogKind, reloadWanted, skipPersists, statusOf } from './sign-in-view';
  import { isLoginPath } from '../login-page';
  import { copyToClipboard, externalOf, openTab, surfaceOf } from './external';
  import { type AccountView, AccountVia, CommentsAccess, accountRouteOf, commentsAccessOf, commentsOn, canShare, isViewOnly } from './visitor-account';
  import SharePopover, { type SharePopoverProps } from './SharePopover.svelte';
  import SharePanel from './SharePanel.svelte';
  import type { SharePanelProps } from './share-panel-props';
  import PhoneDialog from './PhoneDialog.svelte';
  import KeysAsk from './KeysAsk.svelte';
  import { PhoneState } from '../host/phone-port';
  import PublishButton from './PublishButton.svelte';
  import { PublishTrigger, publishMarkOf } from './publish-button';
  import { NO_PUBLISH } from './publish-button';
  import type { Publish } from './publish-button';
  import LayersTree from './LayersTree.svelte';
  import ScrollTabs from './ScrollTabs.svelte';
  import TabBar from './TabBar.svelte';
  import { Chrome, Embedding, HostKind, Presentation, VIEWS, ViewKind, chromeOf, besideOf, presentationOf, rowTabsOf, rowShownOf, shellTabsOf, isFlowsKey, tabsOf } from './views';
  import ComponentProps from './ComponentProps.svelte';
  import { propTally } from './focus-usage';
  import { applyAskOf } from './apply-plan';
  import { readAskOf, withUsage, type Mounted } from './usage-values';
  import { controlsOf, variantsOf, type PropControl, type PropValue, type Variant } from './prop-controls';
import { FocusMode, type MountStatus } from './page-bridge';
import { canvasSurface } from './canvas-surface';
  import { calm } from './calm';
  import { waitsForTheHand } from './calm-messages';
  import { RootPick, FocusKey, Scheme, View, focusKeyOf, focusOf, REAL_SIZE, rowFocus, allWaysOf, appliesOf, extraThemesOf, schemeAppliesOf, shownSchemeOf, canvasSchemeOf, themeOfScheme, wheelFactor, type Focus } from './focus';
  import { guessedOnly, hasSourceInfo, matchedByText } from './source-info';
  import ChangesList from './ChangesList.svelte';
    import DeviceBar from './DeviceBar.svelte';
  import DeviceChrome from './DeviceChrome.svelte';
  import Redo2 from '@lucide/svelte/icons/redo-2';
  import Plus from '@lucide/svelte/icons/plus';
  import { Scope } from '@feega/live-edit/scoped-rule';
  import { DropdownMenu, Tabs } from 'bits-ui';
  import { CanvasKind, DEFAULT_TAB, LeftTab, Tab, TAB_LABEL } from './tabs';
  import { tabCount } from './tab-badge';
  import AgentRail from './AgentRail.svelte';
  import SwipesFeed from './SwipesFeed.svelte';
  import type { DeckCard } from '../../../packages/swipe-model/src';
  import WorktreePanel from './WorktreePanel.svelte';
  import BranchesButton from './BranchesButton.svelte';
  import { activity as treeActivity, currentBranch, trees as treesState, treesHeard, worktrees } from './worktree-panel.svelte';
  import WorktreeSwitcher from './WorktreeSwitcher.svelte';
  import CompareButton from './CompareButton.svelte';
  import type { ComponentCompare } from './compare-component';
  import { propsFor } from './component-props';
  import { BarCompare, COMPARE_KEY_LABEL, barCompareOf, isCompareKey, pairOf, restoreOf, type CompareTarget } from './compare-entry';
  import Columns2 from '@lucide/svelte/icons/columns-2';
  import LiveStrip from './LiveStrip.svelte';
  import { followed, isLive, neighbour, stepOf, switchable } from './worktree-switch';
  import GitBranchIcon from '@lucide/svelte/icons/git-branch';
  import { savedUnread } from './agent-status';
  import { focus as agentFocus, seen as agentSeen, track } from './agent-focus.svelte';
  import { detailOf } from '../chat-detail';
  import { chatDetail, saveDetailWith } from './chat-detail.svelte';
  import type { ChatState } from './ai-state.svelte';
  import { LEAD, QUICK_ASK_SLUG, newAgent, type AgentDef } from '../agents/agent-def';
  import { roster } from './roster.svelte';
  import ReviewPins from './ReviewPins.svelte';
  import type { CanvasFlash } from './AgentFlash.svelte';
  import { personasShared } from './personas-view.svelte';
  import { reviewTracking } from './review-tracking.svelte';
  import { pinsOnRoute } from '../personas/review-pins';
  import { folkOf } from '../personas/findings';
  import { fixNotePrompt, reviewPagePrompt } from '../personas/prompts';
  import { ReviewStatus, reviewPrompt } from '../personas/reviews';
  import { runCmd } from './swarm-command';
  import { dock as swarmDock } from './swarm-dock.svelte';
  import MotionPanel from './MotionPanel.svelte';
  import LogsPanel from './LogsPanel.svelte';
  import { logs, logsHeard, openLogs, wireLogs } from './logs-state.svelte';
  import { BOTTOM_PANELS, BottomPanel, ITEM_OF_PANEL, shownPanel } from './bottom-panel';
  import AnimationsSection from './AnimationsSection.svelte';
  import MotionSection from './MotionSection.svelte';
  import VariantsSection from './VariantsSection.svelte';
  import { motionHeard, variantsHeard } from './variants-motion-state.svelte';
  import { motion, motionLiveHeard, openMotion, wireMotion } from './motion-state.svelte';
  import { unlinkedTotal } from './design-drift';
  import { driftFixPrompt } from './design-fix';
  import type { TypeRow } from '@feega/live-edit/type-styles';
  import type { ButtonReport } from '@feega/live-edit/detached-buttons';
  import { lastSessionOf, type LastSession } from './last-session';
  import PagesList from './PagesList.svelte';
  import PagesAndLayers from './PagesAndLayers.svelte';
  import { DEFAULT_PAGES_SHARE } from './split';
  import PagesCanvas from './PagesCanvas.svelte';
  import { canvasShotOf, isTileAsk, type ShotWorld } from './canvas-shot-plan';
  import { boardShot, shotTargetOf } from './board-shot';
  import { boardFacts } from './board-facts';
  import { drawShot } from './canvas-shot-draw';
  import FlowsDeviceSwitch from './FlowsDeviceSwitch.svelte';
  import BoardsBar from './BoardsBar.svelte';
  import BoardsGrid from './BoardsGrid.svelte';
  import BoardsEmpty from './BoardsEmpty.svelte';
  import { readSeed, writeSeed } from './place-seed';
  import FlowsBar from './FlowsBar.svelte';
  import { pictureFiller } from './flow-pictures';
  import { AGENT_FLOWS_PROMPT, FLOWS_PROMPT } from './flows-ask';
  import AppFrame from './AppFrame.svelte';
  import { ItemKind, type Item } from '../../../packages/boards/src/model';
  import { noteOf, viewName } from './board-view';
  import { adoptViews, viewImage, views } from './board-view.svelte';
  import { boardContextOf } from './board-context';
  import { ALL_BOARDS, Gone, NEW_BOARD, boardAt, boardEntries, boardTitleOf, frameKey, goneOf, loneFrameOf, siblingFrames } from './board-tab';
  import { VIEWS as BOARD_VIEWS } from './board-kinds';
  import { addToBoard, deleteBoard, draftBoard, duplicate as duplicateItems, removeItems, writeContent, forgetView, boardOf, boardsAtNow, boardToast, boards, boardsChanged, connectBoards, heardBoards, linkNav, newBoard, openBoard, restoreBoardsAt, revealItem, saveExport, setFrameSize, watchResume } from './boards-state.svelte';
  import { BoardRestore, boardsAfterRestore, firstRestore, parseBoardsAt } from './board-resume';
  import { BoardsPart, type InnerActions } from './board-tree';
  import { exportScaleFit, insideFrameOf } from './board-inside';
  import { ExportEnd, exportPicture, framePicture } from './frame-export';
  import { boardSummaryOf, frameShotUrlOf, insideTarget, textDeviceOf } from './board-frame';
  import { blankComponent, serializeComponent } from '../../../packages/boards/src/component';
  import { componentView, specOf as componentSpecOf } from './board-component.svelte';
  import ComponentItemBar from './ComponentItemBar.svelte';
  import type { PropControl as ItemControl } from './prop-controls';
  import FrameSizeBox from './FrameSizeBox.svelte';
  import { ALL_DEVICES, deviceChoice, deviceModeOf, pageCommand, pageView } from './flow-devices.svelte';
  import PageModeSwitch from './PageModeSwitch.svelte';
  import { tabTitle } from './tab-title';
  import { BottomBar, PAGE_MODES as VIEW_MODES, PageMode, cardOf, customOf, modeFromPrefs, prefsOf, singleOf } from './page-mode';
  import { PAGE_HEIGHT_ICONS } from './page-height-icons';
  import { PAGE_HEIGHTS, PAGE_HEIGHT_NOTICE, PageHeight, RECOMMENDED, heightChoiceOf, heightNoticeDone, heightPrefs, noticeDue } from './page-height';
  import SiteChecks from './SiteChecks.svelte';
  import { probePagesOf } from './canvas-layout';
  import { parseScenario } from './swarm-scenario';
  import { agentLink } from './swarm-agent';
  import { PATH_SETTLE_MS, type PathStep } from './branch-path';
  import type { CanvasOpen } from './canvas-open';
  import { RecordPhase, flowsState } from './flows-state.svelte';
  import { journeys } from './journeys-state.svelte';
  import { FlowMark, StepStatus, marksOf, stepKey } from './flow-status';
  import { autoReplay, type BrokenNotice } from './flow-auto-replay';
  import { FocusKind, type FlowsFocus } from './flows-focus';
  import { matchRoute } from '../route-match';
  import type { SnapTarget } from './snapshot-target';
  import { uniqueSlug } from '../host/flow-record';
  import RecordingBar from './RecordingBar.svelte';
  import { frameDriver, hiddenDriver } from './flow-driver';
  import { externalPictures } from './external-picture';
  import { webpOf } from './flow-image';
  import { isUsablePicture } from './flow-pixels';
  import { replayOnFrame, shotOf } from './canvas-shot';
  import AgentCursors from './AgentCursors.svelte';
  import StillThere from './StillThere.svelte';
  import { leaseHeard } from './lease-state.svelte';
  import { startLease } from './lease';
  import { spots, type Spot } from './agent-spots.svelte';
  import { placeSpots, whoIs, type AgentCursorView } from './agent-place';
  import { targetSelector } from '../agents/agent-point';
  import { lookBook } from './look-book.svelte';
  import { LOCATE_IN_VIEW } from './swarm-replay';
  import { sessionSnaps } from './canvas-session';
  import { forgetPages } from './canvas-stale';
  import ComponentsCanvas from './ComponentsCanvas.svelte';
  import { ExampleProps } from './component-props.svelte';
  import ComponentsList from './ComponentsList.svelte';
  import type { FilesChange } from './files-change';
  import { adoptCache } from './canvas-cache';
  import { adoptFlowMap, flowMapHooks, flowMapView } from './flow-map-state.svelte';
  import { capturer } from './canvas-capture';
  import { flowList } from './flow-list-state.svelte';
  import { holdOpen, closeAllPanels } from './open-panels';
  import { studio } from './studio-state.svelte';
  import { emptyFlowsView, parseFlowsView, type FlowsViewState } from './flows-view-state';
  import AddWebPage from './AddWebPage.svelte';
  import NewPage from './NewPage.svelte';
  import { PageSheet } from './page-sheet';
  import { serverLook } from './server-look';
  import { markHostReady, opening as boot, startOpening } from './opening.svelte';
  import { serverRow } from './server-rows';
  import { logoRows } from './logo-rows';
  import NewPageCta from './NewPageCta.svelte';
  import LayersHead from './LayersHead.svelte';
  import { isInternalRoute } from './flows';
  import { externalLabel, externalRows, externalRoute, isExternal, setExternalOrigins, setHostedHosts } from './external-pages';
  import { hostedOrigins } from './flow-hosts';
  import type { ExternalOffer } from '../host/external-offers';
  import type { ExternalOrigin } from '../host/external-pages';
  import { componentFocus, keyOfComponent, keyOfFocus } from './components';
  import { Listing, withExamples } from './components-load';
  import { componentPreviews, type Saved, type Shot } from './component-previews.svelte';
  import { differentFrom } from './component-carousel';
  import type { ComponentRow } from '../host/component-list';
  import { addExample, foundPerProject, Arrival, canvasTarget, linkedRoutes, pageRows, replacesProject, seenRoutes, withChosen, withErrorPage, NOT_FOUND_PATH } from './pages';
  import type { PageRoute } from '../host/page-route';
  import { fontCss } from './fonts';
  import MissingFont from './MissingFont.svelte';
  import CarryNotice from './CarryNotice.svelte';
  import type { Consent, Keep } from '../../../packages/carry-on/src/choice';
  import { CarryPlace, asksSheet, carryPlaceOf, carryTitle, notNowOf } from './carry-phone';
  import type { CarryView } from '../host/carry-session';
  import type { CloudNewerView } from '../host/cloud-newer';
  import { cloudNewerLine } from './cloud-newer';
  import { SvelteSet } from 'svelte/reactivity';
  import { hiddenAfterToggle, layerState, passThrough, type LayerFlag, type SavedLayers } from './layer-state';
  import { ClassFamily } from '@feega/live-edit/live-fields';
  import Breadcrumb from './Breadcrumb.svelte';
  import { pillPlace } from './pill-place';
  import { SettingKey, type ReportFacts, type Settings, type SettingValue } from '../settings';
  import { AppShell, Opens, Writes, nativeNotice, opensOf, styleNotice, writesOf } from '../app-shell';
  import { Group, ROWS, type Hint, type Row } from './controls';
  import { hintBoxes } from './hint-boxes';
  import { DropKind, dropOf, DROP_MESSAGES, type Drop } from './reorder';
  import { Place } from '@feega/live-edit/move-node';
  import { StructureOp } from '@feega/live-edit/structure';
  import StructureMenu from './StructureMenu.svelte';
  import ImpactLabel from './ImpactLabel.svelte';
  import PreviewBar from './PreviewBar.svelte';
  import { afterAnswer, allMessage, applyMessage, elementMessage, heldOf, hostWait, isElsewhere, lineUp, muteMessage, phoneWords, sourceOfHeld, type Held } from './preview-gate';
  import { detachState } from './detach';
  import ComponentParams from './ComponentParams.svelte';
  import PageMenu from './PageMenu.svelte';
  import PageAddress from './PageAddress.svelte';
  import AddToBoard, { putView } from './AddToBoard.svelte';
  import { captureView } from './board-capture';
  import { pageBarOf } from './params-bar';
  import { LIBRARY_DRAG_TYPE } from './library';
  import { COMPONENT_DRAG, draggedComponent } from './component-picker';
  import { afterReload } from './after-reload';
  import { agentContexts, askAgentContext, commentContext, commentPrompt, selectorOf, type AgentView } from './agent-context';
  import type { AgentVersion } from '../agent-version';
  import { sessionPrompt } from '../host/session-prompt';
  import { handoffLines } from './session-handoff';
  import CloudSave from './CloudSave.svelte';
  import GitCommit from './GitCommit.svelte';
  import CommentsList from './CommentsList.svelte';
  import AiPanel from './AiPanel.svelte';
  import RefCard from './RefCard.svelte';
  import { aiDraft as draftHere } from './ai-state.svelte';
  import { siteChecks } from './site-checks.svelte';
  import { frameworkName } from '@feega/dev-run/run-plan';
  import { partialReport, projectReport, reportSummary, type ProjectReport } from './project-report';
  import { fixBatch, ledgerAfter, ledgerOf, nextRuns, providerOf, type Ledger } from './proactive';
  import { FixStart, fixMessages } from './fix-start';
  import type { Entered } from '../host/agent-runs/entry';
  import WorktreeFrame from './WorktreeFrame.svelte';
  import SwitchVeil from './SwitchVeil.svelte';
  import type { AcpId } from '../host/ai/acp-agents';
  import { fixPrompt, openOfIssue } from './site-fix';
  import PageHub from './PageHub.svelte';
  import ElementIssues from './ElementIssues.svelte';
  import ElementTabs from './ElementTabs.svelte';
  import { barSelection } from './right-bar';
  import { ElementTab } from './tabs';
  import ProblemBadges from './ProblemBadges.svelte';
  import { HubSection, fieldsOnPage, hubRows } from './page-hub';
  import { BadgeVisibility, Origin as ProblemOrigin, SOURCES, onPage, buttonProblems, checkProblems, driftIgnoredProblems, driftProblems, ignoredEntry, splitIgnored, selectorsOf, copyProblems, designProblems, flagsOf, personaProblems, problemPins, problemsAt, worstFirst, type Problem, type ProblemPin, type Resolved } from './problem-pins';
  import { designFixPrompt } from './design-fix';
  import { ProblemAction } from './problem-actions';
  import { everyMatch, narrowTo, resolveKey, selectorReads } from './selector-match';
  import { copyFindings, copyFixPrompt, type CopyFinding } from './copy-checks';
  import { keepSame, sameContent } from './keep-same';
  import { AuditScope, AuditState, type DesignFinding, type DesignScore } from '../host/design-audit/design-audit';
  import { problemTracking } from './problem-tracking.svelte';
  import { Severity as SiteSeverity } from './site-issues';
  import { IssueKind, type Issue, type PageProblems } from './site-issues';
  import { ACCOUNT_URL, AGENT_FLASH_MS, AGENT_FLASH_SLOT, LOCAL_AGENT_URL, agentOf, lastStepFlash } from './cloud-agent';
  import { cloudAgent, cloudAgentHeard } from './cloud-agent-state.svelte';
  import { browserAlerts, desktopBridge } from './alerts';
  import { alertPortrait } from './face-png';
  import { BRIDGE_GRACE_MS, PREVIEW_STALL_MS, emptyText, loadedPage, LOADING_LINE, Preview, previewOf, serverAfterLoad, stallCause, waitLimitRuns } from './preview-load';
  import { MATCHED_NOTICE, clickMiss, noticeOf } from '../source-missing';
  import { answerAsk, fileAsker } from './agent-ask';
  import MessageSquarePlus from '@lucide/svelte/icons/message-square-plus';
  import { markChanged, previewFresh, addToChat, currentPageSpec } from './preview-state.svelte';
  import { PreviewKind } from '../agents/preview';
  import { ai, aiFar, aiHeard, aiResync, aiRun as runHere, aiSaid, claim as claimChat, RunMode } from './ai-state.svelte';
  aiResync(toHost);
  import { voiceTalk } from './voice-talk.svelte';
  import { backgroundHeard, backgroundPorts } from './background.svelte';
  import { BACKGROUND_KINDS, Destination } from './background-kinds';
  import type { BackgroundItem } from './background-agents';
  import { importHeard } from './import-state.svelte';
  import { artifactHeard, fileRefsHeard } from './file-refs.svelte';
  import { dictationHeard } from './dictation.svelte';
  import { voiceOfferHeard } from './voice-offer.svelte';
  import { liveHeard } from './live-text.svelte';
  import { noteTalk, talk, talkHeard } from './talk.svelte';
  import TalkButton from './TalkButton.svelte';
  import { TalkKind } from '../talk/timeline';
  import { rosterHeard } from './roster.svelte';
  import { agentImport, agentImportHeard } from './agent-import.svelte';
  import type { AgentState } from '../agents/agent-state';
  import AgentImportAsk from './AgentImportAsk.svelte';
  import { branch, branchHeard } from './branch-state.svelte';
  import { git, gitHeard } from './git-state.svelte';
  import CloudSaveBar from './CloudSaveBar.svelte';
  import { settingsHeard } from './settings-state.svelte';
  import { visualHeard } from './visual-state.svelte';
  import { beforeEdit } from './before-edit';
  import { visualShots } from './visual-shots';
  import { downscaledPair } from './shot-scale';
  import { suggestionPrompt } from '../host/visual/verdict';
  import { withImpact } from './ai-context';
  import type { CloudComment, CloudRevisions, CommentDraft } from '../host/cloud-api';
  import { CommentsTab, pinIdOf, pinSlot, pinsOf, seenAfter, sourceOfComment, threadsOf, unreadOf, type PageTarget } from './comments';
  import { HOST_PEER, type Point, type Present } from '../../../packages/share-protocol/src/frame';
  import PeerLayer from './PeerLayer.svelte';
  import PeerAvatars from './PeerAvatars.svelte';
  import { feegoFace } from './feego-face.svelte';
  import { selfAvatar } from './avatars';
  import { peerIdOf, peerSlot, peerSourceOf, strangersOf } from './peers';
  import { jumpToPeer as jumpTo, viewOfState, viewSender, type JumpEnv } from './peer-view';
  import { ViewKind as SharedView, type ViewState } from '../../../packages/share-protocol/src/view';
  import { AddKind, AddPlace } from '@feega/live-edit/add-node';
  import { WrapTag } from '@feega/live-edit/wrap-node';
  import { ADD_DRAG_TYPE, insertSpot, type InsertSpot } from './insert-drop';
  import { ADD_LOOP_ITEM, Command, askItem, menuFor, pickedOf } from './structure-menu';
  import { LIBRARY_ID, insertMenu } from './add-menu';
  import { libraryTarget } from './library-target';
  import { modeOfKey, toolKeyOf } from './modes';
  import { UndoOwner, draftKeeper, undoOwner } from './field-draft';
  import { browseHistory } from './history';
  import { PRESETS, SIZES, Size, Snap, fitOf, frameOf, pageBoxOf, savedSize, sizeKeyOf, SizeSink, snapped } from './sizes';
  import { breakpointOfSize } from './usage-report';
  import { Where } from '@feega/plugin-api/manifest';
  import type { Place as PluginPlace } from '@feega/plugin-api/protocol';
  import PluginSections from './PluginSections.svelte';
  import { toggled } from './section-folds';
  import PluginOverlay from './PluginOverlay.svelte';
  import QuickAsk from './QuickAsk.svelte';
  import { unionOf } from './quick-ask';
  import { createPlugins } from './plugins.svelte';
  import { selectionOf, sourceOfText } from './plugin-editor';
  import { contextMenuItems, parseItemId, pluginDrop, popoverOf } from './plugin-menus';
  import PluginPopover from './PluginPopover.svelte';

  const SETTINGS_LETTER = ',';
  const UNSAFE_IN_NAME = /["{}\r\n]/g;
  const ASK_SHOT_NAME = 'element.png';
  const HTML_TYPE = 'text/html';
  const FIGMA_MARK = '(figma)';
  const SETTLE_MS = 250;
  let settleTimer: ReturnType<typeof setTimeout> | undefined;
  const BAR_DEFAULT_PX = 340;
  const BAR_MIN_PX = 240;
  const BAR_MAX_SHARE = 0.5;

  let url = $state('');
  let previewGeneration = $state(0);
  let frameGeneration = $state<number | null>(null);
  let pendingGo: string | null = null;
  let liveWaiters: (() => void)[] = [];
  let route = $state('/');
  let shownLocale = $state<string | null>(null);
  let chatFocus = $state(0);
  let address = $state('/');
  let localeInfo = $state<LocaleInfo | null>(null);
  const localeCodes = $derived(localeInfo?.locales ?? []);
  const shownRoute = $derived(withoutLocale(route, localeCodes));
  const seed = readSeed();
  let pageFocus = $state<string | null>(seed.place === EditorMode.Design ? '/' : null);
  let pickedCard = $state<string | null>(null);
  let shotFrame = $state<string | null>(null);
  const pageFrame = () => {
    if (shotFrame !== null) {
      return insideFrameOf(shotFrame);
    }
    if (boards.inside !== null) {
      return insideFrameOf(boards.inside);
    }
    if (pageFocus === null || shown !== ViewKind.PagesCanvas) {
      return null;
    }
    const key = cardOf(pageView, pageFocus, pickedCard);
    const card = [...document.querySelectorAll<HTMLElement>('[data-testid=pages-canvas] [data-key]')].find((el) => el.getAttribute('data-key') === key);

    return card?.querySelector('iframe') ?? null;
  };
  let flowsCanvas = $state<PagesCanvas>();
  let canvasFlash = $state<CanvasFlash | null>(null);
  const canvasFrames = () => (shown === ViewKind.PagesCanvas ? [...document.querySelectorAll<HTMLIFrameElement>('[data-testid=pages-canvas] [data-key] iframe')] : []);
  const pagedRoute = () => flowsPages.find((page) => page.route === shownRoute)?.route ?? pageBarOf(listedPages, shownRoute)?.row.route ?? null;
  const closePages = () => (pageFocus = null);
  let seenRoute = shownRoute;
  $effect(() => {
    const now = shownRoute;
    if (now !== seenRoute) {
      seenRoute = now;
      pageFocus = pageFocus !== null ? pagedRoute() ?? pageFocus : pageFocus;
    }
  });
  const goTyped = (path: string) => go(withLocaleOf(path, route, localeCodes), Arrival.Typed);
  let styling = $state(Styling.Tailwind);
  let breakpoints = $state<Breakpoints>(DEFAULT_BREAKPOINTS);
  let scales = $state<Scales | null>(null);
  let themes = $state<Theme[]>([DEFAULT_THEME_ENTRY]);
  let themeName = $state(DEFAULT_THEME);
  const writtenThemeName = $derived(writtenTheme(themeName));
  const homeReach = (of: AppShell) => (chatLayout || writesOf(of) === Writes.Base ? ALL_SIZES : FOLLOW);
  let reach = $state(FOLLOW);
  let server = $state(ServerState.Detecting);
  let serverReason = $state('');
  let serverReach = $state(ServerReach.Any);
  let serverInfo = $state<ServerInfo | null>(null);
  let sign = $state<SignInView | null>(null);
  let dismissedSignIn = $state<DialogKind[]>([]);
  let signInAsked = $state(false);
  const signInKind = $derived(dialogKind(sign));
  const signInOpen = $derived(signInAsked || (signInKind !== null && !dismissedSignIn.includes(signInKind)));
  const signInShown = $derived(signInKind ?? DialogKind.First);

  function skipSignIn() {
    if (skipPersists(signInAsked)) {
      toHost({ kind: ToHost.SignInSkip });
    }
    dismissedSignIn = [...dismissedSignIn, signInShown];
    signInAsked = false;
  }

  $effect(() => {
    if (isLoginPath(shownRoute.split('?')[0])) {
      toHost({ kind: ToHost.SignInLogin });
    }
  });
  let bridged = $state(false);
  let everBridged = $state(false);
  let pageLoaded = $state(false);
  let loaderShown = false;

  function noteLoader(event: MessageEvent) {
    if (event.source === (pageFrame() ?? liveFrame)?.contentWindow && !loadedPage(event.data)) {
      loaderShown = true;
    }
  }
  let loadTick = $state(0);
  let pageSpoke = $state(false);
  const connected = $derived(bridged && pageSpoke);

  function noteBridge(event: MessageEvent) {
    if (event.data?.type === BRIDGE_READY && [liveFrame, ...canvasFrames()].some((frame) => frame?.contentWindow === event.source)) {
      pageSpoke = true;
    }
  }
  const noteLoad = () => ((pageLoaded = !loaderShown), (loaderShown = false), loadTick++);
  let graceOver = $state(false);
  let mode = $state(Mode.Design);
  let editing = $state(false);
  let canvasPointerAt = $state(0);
  let textPending: string | null = null;
  const unanswered = textAnswer((source) => ((textPending = null), bridge.restoreText(source), (problem = { text: NO_ANSWER_NOTE, fades: true })));
  const textSent = (source: string) => ((textPending = source), unanswered.sent(source));
  let afterSave: (() => void) | null = null;

  async function nextKindOf(source: string) {
    const found = await bridge.again(sourceFrom(source));

    return found ? nextKindAfter(found.tag) : null;
  }
  let hover = $state<Pick | null>(null);
  let picked = $state<Pick | null>(null);
  let selection = $state<Selection>(NONE);
  let others = $state<Pick[]>([]);
  const selectedKeys = $derived(new Set(selection.refs.map((r) => sourceText(r.source))));
  const selectionId = $derived(selection.refs.map(keyOf).join(' '));
  const several = $derived(selection.refs.length > 1);
  const pickedFrame = $derived.by(() => {
    const only = boards.selected.length === 1 ? boards.selected[0] : null;
    const item = boardOf(boards.open)?.items.find((one) => one.id === only);

    return boardUp && boards.inside === null && item?.kind === ItemKind.Frame ? item : null;
  });
  const pickedComponent = $derived.by(() => {
    const only = boards.selected.length === 1 ? boards.selected[0] : null;
    const item = boardOf(boards.open)?.items.find((one) => one.id === only);

    return boardUp && item?.kind === ItemKind.Component ? item : null;
  });
  const insideComponent = $derived(picked && boardUp ? componentSpecOf(boardOf(boards.open)?.items.find((one) => one.id === boards.inside)) : null);
  const toolMode = $derived.by(() => (boardUp ? Mode.Design : mode));
  const elementUp = $derived(picked !== null && toolMode === Mode.Design);
  const barShown = $derived(barSelection(toolMode, { picked, several }));

  function putOnBoard(from: { file: string; name: string }, props?: Record<string, unknown>) {
    const content = serializeComponent(blankComponent(from.file, from.name, props));
    void addToBoard(boards.open, { kind: ItemKind.Component, content });
    showToast(`Added ${from.name} to the board`);
  }

  function setSingle(pick: Pick | null) {
    editing = editing && pick !== null && picked !== null && sourceText(pick.source) === sourceText(picked.source);
    picked = pick;
    tab = pick ? Tab.Properties : tab;
    selection = pick ? only(refOf(pick.source, pick.instanceIndex)) : NONE;
    if (phone && pick && mode === Mode.Design) {
      sheets = openSheet(sheets, SheetKind.Element);
      return;
    }
    if (sheets.includes(SheetKind.Element)) {
      sheets = withoutElement();
    }
  }

  function reveal(bottom: number, grew?: number) {
    if (!picked || !liveFrame) {
      return;
    }
    const frameTop = liveFrame.getBoundingClientRect().top;
    const place = editing ? centerFor : scrollFor;
    const span = { top: frameTop + picked.rect.y * fit.scale, bottom: frameTop + (picked.rect.y + picked.rect.height) * fit.scale, visibleTop: frameTop, visibleBottom: bottom };
    const dy = grew === undefined ? place(span) : followFor(grew, span);
    bridge.room((windowH - bottom) / fit.scale);
    if (dy) {
      bridge.scroll(0, dy / fit.scale);
    }
  }

  function writeText(value: string) {
    if (!picked) {
      return;
    }
    beginText();
    bridge.previewText(picked.source, value);
    textSent(sourceText(picked.source));
    toHost({ kind: ToHost.Edit, ask: { ...handoff(picked), at: sourceText(picked.source), prop: LiveProp.Text, value, was: picked.rendered, instance: picked.instanceIndex, locale: localeAsk(), breakpoint: textDeviceOf(insideKind, deviceTarget()) } });
  }

  const TEXT_END_MS = 400;
  const finishText = () => ((pageFrame() ?? liveFrame)?.blur(), setTimeout(() => (editing = false), TEXT_END_MS));

  $effect(() => reportDesk({ editing }));
  $effect(() => reportDesk({ chats: openChats.scene() }));
  $effect(() => reportDesk({ workingChats: ai.chats.filter((chat) => chat.running).map((chat) => chat.id), waitingChats: ai.chats.filter((chat) => chat.waiting).map((chat) => chat.id) }));

  const EDIT_STORED_LOOK_MS = 20;

  async function settleWork() {
    hurryLink();
    if (!editing) {
      return;
    }
    bridge.endText();
    while (editing || textPending !== null) {
      await new Promise((done) => setTimeout(done, EDIT_STORED_LOOK_MS));
    }
  }

  function askFromSheet(text: string) {
    void askAgentAboutSelection(text);
  }

  let panY: number | null = null;
  const panStart = (e: TouchEvent) => (panY = e.touches[0]?.clientY ?? null);
  function panMove(e: TouchEvent) {
    const y = e.touches[0]?.clientY;
    if (panY === null || y === undefined) {
      return;
    }
    bridge.scroll(0, (panY - y) / fit.scale);
    panY = y;
  }

  async function selectInCanvas(next: Selection) {
    const found = (await Promise.all(next.refs.map((ref) => bridge.again(ref.source, ref.instance)))).filter((pick): pick is Pick => pick !== null);
    selection = next;
    picked = found.at(-1) ?? null;
    flowsCanvas?.pickAll(found);
  }

  async function applySelection(next: Selection) {
    if (flowsCanvas && canvasUp) {
      await selectInCanvas(next);
      return;
    }
    selection = next;
    tab = next.refs.length > 0 ? Tab.Properties : tab;
    const head = primary(next);
    picked = head ? ((await bridge.again(head.source, head.instance)) ?? null) : null;
  }

  let othersAsked = 0;
  async function hydrateOthers() {
    const asked = ++othersAsked;
    const found = await Promise.all(selection.refs.slice(0, -1).map((r) => bridge.again(r.source, r.instance)));
    if (asked === othersAsked) {
      others = found.filter((p): p is Pick => p !== null);
    }
  }
  let elementState = $state(ElementState.Default);
  let baseline = $state<Styles | null>(null);
  const writtenState = $derived(elementState === ElementState.Default ? undefined : elementState);
  const TOAST_MS = 2500;
  const UNDO_LOCATE_MS = 120;
  const TREE_RETRY_MS = [1000, 3000, 6000, 10000];
  const TEXT_EDIT_HINT = 'Enter or click outside to save';
  let noSourceDismissed = $state(false);
  const answerEmail = (email: string | null) => {
    toHost({ kind: ToHost.EmailAnswer, email });
    notices = notices && { ...notices, notices: { ...notices.notices, askEmail: false } };
    thanking = email !== null;
  };

  const TOAST_ACTION_MS = 6000;
  const CHAT_GONE = 'That chat is gone';
  const watchedOpens = new Set<string>();
  let toast = $state<string | null>(null);
  let toastAction = $state<{ label: string; run: () => void } | null>(null);
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  function showToast(text: string, action: { label: string; run: () => void } | null = null) {
    toast = text;
    toastAction = action;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast = null), action ? TOAST_ACTION_MS : TOAST_MS);
  }
  $effect(() => {
    const placed = boardToast.placed;
    boardToast.placed = null;
    placed && showToast(`Added to ${boardOf(placed.board)?.title ?? 'board'}`, { label: 'Open', run: () => openBoard(placed.board, placed.item) });
  });
  $effect(() => {
    const clash = boards.conflict;
    boards.conflict = null;
    clash && showToast('This document changed elsewhere while you typed. Both versions are kept.', { label: 'Show', run: () => openBoard(clash.board, clash.item) });
  });
  $effect(() => {
    const kept = boards.kept;
    boards.kept = 0;
    kept && showToast(kept === 1 ? 'Left 1 item alone: someone else changed it.' : `Left ${kept} items alone: someone else changed them.`);
  });
  $effect(() => {
    boards.unsaved && showToast('Could not save the board yet. Your changes are kept and Feega keeps trying.');
  });
  const viewOfPage = () => {
    const frame = document.querySelector<HTMLIFrameElement>('[data-testid=pages-canvas] iframe.shown');

    const lead = opensOf(shell) === Opens.Phone ? Size.Phone : Size.Desktop;

    return captureView({ route: shownRoute, device: pageViewShown ? pageView.device : lead, custom: pageViewShown ? pageView.custom : null, frame });
  };
  let remoteWrite = $state<{ path: string; agent: string } | null>(null);
  let flowBroken = $state<BrokenNotice | null>(null);
  let cloudBarPx = $state(0);
  const undoRemoteWrite = () => {
    toHost({ kind: ToHost.Undo });
    remoteWrite = null;
  };
  let liveFrame = $state<HTMLIFrameElement | null>(null);
  const SAVED_NOTE_MS = 4000;
  let savedTimer: ReturnType<typeof setTimeout> | undefined;
  let saved = $state<Source | null>(null);
  let problem = $state<{ text: string; at?: Source; fades?: boolean } | null>(null);
  const problemFade = problemFading({ problem: () => problem, clear: () => (problem = null), project: () => project });
  let warning = $state('');
  let size = $state(Size.Full);
  let custom = $state<number | null>(null);
  let barClosed = $state(false);
  let barOpenedHere = $state(false);
  let stage = $state({ w: 0, h: 0 });
  let dragging = $state<{ x: number; width: number; side: number } | null>(null);
  let navTick = $state(0);
  let barWidth = $state(BAR_DEFAULT_PX);
  let viewW = $state(0);
  const seat = $derived.by(() => (panelLayout && paneId === null ? deskNow.state?.seat : undefined));
  const guest = $derived(seat?.role === SeatRole.Guest);
  const covered = $derived(seat?.covered === true);
  const seatedKey = $derived(deskNow.state?.projects.find((one) => one.current)?.key);
  const ownPage = $derived(!seat || guest || seat.page === seatedKey);

  function callChat() {
    guest && deskBridge?.act(DeskAct.TakeShell);
  }

  function callPage() {
    ownPage || (seatedKey && deskBridge?.act(DeskAct.Switch, seatedKey));
  }

  let windowW = $state(typeof window === 'undefined' ? 0 : window.innerWidth);
  let windowH = $state(0);
  let coarse = $state(false);
  let sheets = $state<SheetKind[]>([]);
  let projectTab = $state(NavTab.Pages);
  const phone = $derived(windowW > 0 && windowH > 0 && layoutOf({ width: window.innerWidth, height: window.innerHeight, coarse }) === Layout.Phone && !guest);
  const sheetOn = $derived(sheets.at(-1) ?? null);
  const backGesture = sheetBack({ push: () => window.history.pushState({ feegaSheet: true }, ''), go: (steps) => window.history.go(steps) });
  const sheetsClose = () => (sheets = closeTop(sheets));
  const sheetsOpen = (kind: SheetKind) => (sheets = openSheet(sheets, kind));
  let feegoSeen = $state(false);
  const showFeego = () => ((feegoSeen = true), sheetsOpen(SheetKind.Feego));

  $effect(() => backGesture.sync(sheets.length));
  const withoutElement = () => sheets.filter((kind) => kind !== SheetKind.Element);
  let hadElement = false;
  $effect(() => {
    const has = sheets.includes(SheetKind.Element);
    if (hadElement && !has) {
      untrack(() => setSingle(null));
    }
    if (has && !picked) {
      sheets = withoutElement();
    }
    hadElement = has;
  });
  let elementPx = $state(0);
  const pickedKey = $derived(picked ? sourceText(picked.source) : null);
  $effect(() => {
    if (phone && pickedKey && elementPx) {
      untrack(() => reveal(windowH - elementPx));
    }
  });
  const NAV_ROOM_PX = 110;
  $effect(() => {
    phone && bridged && !pickedKey && untrack(() => bridge.room(NAV_ROOM_PX));
  });
  let phoneStarted = false;
  $effect(() => {
    if (phone && !phoneStarted) {
      phoneStarted = true;
      setMode(Mode.Navigate);
    }
  });
  let chatWasOpen = false;
  $effect(() => {
    const open = windowW > 0 && !phone && chatLayout;
    if (phone && chatWasOpen) {
      untrack(showFeego);
    }
    chatWasOpen = open;
  });
  $effect(() => {
    if (phone && active === SwitchMode.Design && canvasShown === CanvasKind.Pages) {
      canvasShown = null;
    }
  });
  $effect(() => {
    const query = window.matchMedia('(pointer: coarse)');
    const note = () => (coarse = query.matches);
    note();
    query.addEventListener('change', note);

    return () => query.removeEventListener('change', note);
  });

  let sizing = $state<{ x: number; width: number } | null>(null);
  const barWantedPx = $derived(barClosed ? 0 : Math.round(Math.min(Math.max(barWidth, BAR_MIN_PX), Math.max(BAR_MIN_PX, viewW * BAR_MAX_SHARE))));
  const barPx = $derived(barYields || barIdle ? 0 : barWantedPx);

  function grabEdge(e: PointerEvent) {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    sizing = { x: e.clientX, width: barPx };
  }

  function dragEdge(e: PointerEvent) {
    if (sizing) {
      barWidth = sizing.width + (sizing.x - e.clientX);
    }
  }

  function dropEdge() {
    if (sizing) {
      sizing = null;
      barWidth = barPx;
      savePrefs();
    }
  }
  let hint = $state<Hint | null>(null);
  let drag = $state<{ x: number; y: number; active: boolean } | null>(null);
  let drop = $state<Drop | null>(null);

  let tab = $state<string>(DEFAULT_TAB);
  let design = $state.raw<DesignItem[] | null>(null);
  let drift = $state.raw<DriftView | null>(null);
  let ignoredEntries = $state<Ignored[]>([]);
  let stageEl = $state<HTMLElement | null>(null);
  let typography = $state<TypeRow[]>([]);
  let textDrift = $state.raw<TextDriftView | null>(null);
  let scaleDrift = $state.raw<DriftView | null>(null);
  let buttons = $state.raw<ButtonReport | null>(null);
  let figma = $state<FigmaView | null>(null);
  let figmaOpen = $state(false);
  let figmaStart = $state<ImportSource | null>(null);
  let penpot = $state<PenpotView | null>(null);
  let penFiles = $state<string[]>([]);
  let handoffError = $state<string | null>(null);
  let replaceAsk = $state<{ id: number; replaced: Replacement[] } | null>(null);

  function handOff(ask: HandoffAsk) {
    handoffError = null;
    toHost({ kind: ToHost.DesignHandoff, ...ask });
  }

  function handedOff(handoff: DesignHandoff) {
    if ('error' in handoff) {
      handoffError = handoff.error;
      return;
    }

    figmaOpen = false;
    toChat((store) => aiRun(handoff.prompt, [], handoff.context, store));
  }

  function answerReplace(id: number, yes: boolean) {
    replaceAsk = null;
    toHost({ kind: ToHost.DesignAnswer, id, yes });
  }

  function openFigma() {
    handoffError = null;
    figmaStart = null;
    figmaOpen = true;
    toHost({ kind: ToHost.FigmaStatus });
  }

  bring.open = (source) => {
    figmaStart = source;
    figmaOpen = true;
    toHost({ kind: ToHost.FigmaStatus });
  };
  bring.link = (link, ids) => (designSeen(link.url), link.source === ImportSource.Figma ? ((figmaStart = ImportSource.Figma), (figmaOpen = true), toHost({ kind: ToHost.FigmaDiff, file: link.url, ids })) : bring.open(link.source));

  wire.send = toHost;

  $effect(() => {
    designsFor(project || 'project');
  });

  $effect(() => {
    const done = figma?.step === FigmaStep.Applied ? figma.applied : undefined;
    done && wroteFiles(done) && untrack(designInCode);
  });

  function openPenpot() {
    penpot = null;
    toHost({ kind: ToHost.PenpotOpen });
  }

  $effect(() => {
    if (figmaOpen && account.state === AccountState.SignedIn && figma?.step === FigmaStep.SignedOut) {
      toHost({ kind: ToHost.FigmaStatus });
    }
  });

  let leftTab = $state<string>(LeftTab.Layers);
  let pagesShare = $state(DEFAULT_PAGES_SHARE);
  let project = $state('');
  let componentsOpen = $state(false);
  const PAGE_MODES = new Set([EditorMode.Design, EditorMode.Flows, EditorMode.Boards]);
  let canvasShown = $state<CanvasKind | null>(PAGE_MODES.has(seed.place) ? CanvasKind.Pages : null);
  let opensOnFlows = $state(PAGE_MODES.has(seed.place));
  let modePicked = false;
  let projectRoutes = $state<PageRoute[]>([]);
  let warmRoute = $state<string | null>(null);
  let projectComponents = $state<ComponentRow[]>([]);
  let componentsListing = $state(Listing.Loading);
  let filesChanged = $state<FilesChange | null>(null);
  let seen = $state<string[]>([]);
  let linked = $state<string[]>([]);
  const foundIn = foundPerProject();
  function enterProject(next: string) {
    foundIn.leave(project, { seen, linked });
    ({ seen, linked } = foundIn.enter(next));
  }
  let manual = $state<Record<string, string[]>>({});
  let chosenExamples = $state<Record<string, string>>({});
  let flowsView = $state<FlowsViewState>(emptyFlowsView());
  let flowsCacheStamp = $state(0);
  let flowsCacheStale = $state<string[]>([]);
  let layoutResets = $state(0);
  const resetFlowsLayout = () => ((layoutResets += 1), flows.setLayout({ ...flows.state.layout, boxes: {}, hidden: [] }));
  let swarmText = $state<string | null>(null);
  const swarmLink = agentLink(toHost);
  const swarmScenario = $derived(swarmText === null ? null : parseScenario(swarmText));
  const listedPages = $derived(pageRows(projectRoutes, { seen, linked, manual }, route));
  const pages = $derived(withErrorPage(listedPages, route));
  let externalOrigins = $state<ExternalOrigin[]>([]);
  let hostedHosts = $state<string[]>([]);
  let externalOffers = $state<ExternalOffer[]>([]);
  const flowsPages = $derived([...withChosen(pages, chosenExamples), ...externalRows(flowsView.externals, externalOrigins)]);
  const pageBar = $derived(pageBarOf(listedPages, shownRoute));
  let share = $state<Extract<ViewMessage, { kind: ToView.Share }> | null>(null);
  let sessionEnded = $state(false);
  onLinkState({ ended: () => (sessionEnded = true) });
  const wayBack = readBack(location.hash);
  let backDue = wayBack;
  let clientPreview = $state<Extract<ViewMessage, { kind: ToView.ClientPreview }> | null>(null);
  let cloud = $state<{ enabled: boolean; comments: CloudComment[]; review: CloudRevisions; error: string }>({ enabled: false, comments: [], review: { status: 'open', revisions: [] }, error: '' });
  let composing = $state(false);
  let commentPage = $state<PageTarget | null>(null);
  let pinRects = $state<Record<string, Pick['rect'] | null>>({});
  let lostSlots = $state<Record<string, boolean>>({});
  let pinned = new Set<string>();
  let peers = $state<Present[]>([]);
  let peerRects = $state<Record<string, Pick['rect'] | null>>({});
  const reviewTrack = reviewTracking((slot, source) => bridge.track(slot, source));
  const reviewPins = $derived(pinsOnRoute(personasShared.notes, shownRoute));
  const hubPage = $derived(pages.find((one) => one.route === shownRoute) ?? pages.find((one) => one.dynamic && matchRoute(one.route, shownRoute)));
  const hubProblems = $derived(siteChecks.problems(pages).find((one) => one.route === (hubPage?.route ?? shownRoute)));
  const nativeLine = $derived(nativeNotice(shell, (hubProblems?.issues ?? []).filter((issue) => issue.kind === IssueKind.Exception).map((issue) => issue.message)));
  const styleLine = $derived(styleNotice(shell));
  const hubIssues = $derived(hubProblems?.issues ?? []);
  let sourcesShown = $state<ProblemOrigin[]>([...SOURCES]);
  let badgeVisibility = $state(BadgeVisibility.Shown);
  let elementTab = $state<ElementTab>(ElementTab.Style);
  let wantIssues = false;
  let designSource = $state<DesignFinding[]>([]);
  let designBrowser = $state<{ route: string; findings: DesignFinding[] } | null>(null);
  let designResolved = $state<Resolved>({});
  let designState = $state(AuditState.Ready);
  let designRunning = $state(false);
  let designScore = $state<DesignScore | null>(null);
  let designNotice = $state<string | null>(null);
  let designBy = $state<string | null>(null);
  let checksOpen = $state(false);
  const fullReport = $derived(projectReport(siteChecks.problems(pages)));
  const liveReport = $derived(partialReport(siteChecks.problems(pages)));
  let prefsHeard = $state(false);
  let ledger: Ledger = { day: '', runs: {}, keys: [] };
  let fixesHeld = $state(false);
  const working = $derived(ai.chats.filter((chat) => chat.running).length);
  let wasWorking = false;

  let firstTurn = $state(false);
  let fromRequest = $state(false);
  $effect(() => {
    document.documentElement.toggleAttribute('data-new-project', fromRequest);
  });

  $effect(() => {
    siteChecks.quiet = firstTurn || working > 0;
    if (wasWorking && working === 0) {
      firstTurn = false;
      untrack(() => flowsCanvas?.refreshAll());
    }
    wasWorking = working > 0;
  });
  const localDay = () => new Date().toLocaleDateString('sv');

  function startFixes(source: ProjectReport | null, start: FixStart) {
    const provider = providerOf(ai.agent, ai.agents);
    if (!source || !prefsHeard || settings === null || role === Role.Client || provider === null || fixesHeld) {
      return;
    }
    const today = localDay();
    const runs = fixBatch(nextRuns(source, ledger, today, roster.defs.map((def) => def.slug)), working);
    if (runs.length === 0) {
      return;
    }
    ledger = ledgerAfter(ledger, runs, today);
    savePrefs();
    fixMessages(runs, start, { provider: provider as AcpId, fileOfRoute }).forEach((message) => toHost(message));
  }

  $effect(() => {
    startFixes(fullReport, FixStart.Ask);
  });

  const VIEWING_BEAT_MS = 30000;
  const lookingNow = () => document.visibilityState === 'visible' && document.hasFocus();
  let windowFocused = $state(lookingNow());

  $effect(() => {
    const refocus = () => (windowFocused = lookingNow());
    window.addEventListener('focus', refocus);
    window.addEventListener('blur', refocus);
    document.addEventListener('visibilitychange', refocus);

    return () => {
      window.removeEventListener('focus', refocus);
      window.removeEventListener('blur', refocus);
      document.removeEventListener('visibilitychange', refocus);
    };
  });

  $effect(() => {
    const report = () => toHost({ kind: ToHost.Viewing, chats: [...wins.visibleChats], focused: windowFocused });
    report();
    const beat = setInterval(report, VIEWING_BEAT_MS);

    return () => clearInterval(beat);
  });

  $effect(() => {
    if (fullReport) {
      const summary = reportSummary(fullReport);
      toHost({ kind: ToHost.ReportSummary, summary });
      desktopShell?.report?.(summary);
    }
  });
  const DRIFT_CHECKS = new Set([Check.StyleDrift, Check.TextDrift, Check.ScaleDrift, Check.DetachedButtons]);
  const DESIGN_SCAN_DEBOUNCE_MS = 1500;
  const DESIGN_READ_DEBOUNCE_MS = 150;
  const personaFolk = $derived(folkOf(personasShared.personas));
  const fileOfRoute = (at: string) => pages.find((row) => row.route === at)?.file ?? null;
  personasShared.connect({
    save: (persona) => toHost({ kind: ToHost.PersonaSave, persona }),
    remove: (slug) => toHost({ kind: ToHost.PersonaRemove, slug }),
    update: (id, patch) => toHost({ kind: ToHost.ReviewUpdate, id, patch }),
    removeNote: (id) => toHost({ kind: ToHost.ReviewRemove, id })
  });
  let agentFlash = $state<{ rect: Pick['rect']; id: string } | null>(null);
  let flashedStep: string | null = null;
  let flashTimer: ReturnType<typeof setTimeout> | undefined;
  let tracking = new Map<string, string>();
  let lastPointAt = 0;
  const COMMENTS_POLL_MS = 15_000;
  const COMMENTS_BADGE_CAP = 9;
  const CURSOR_THROTTLE_MS = 50;
  const PIN_SIZE_PX = 20;
  const PIN_STACK_PX = 22;
  const pins = $derived(pinsOf(threadsOf(cloud.comments, false)));
  let commentsSeenAt = $state<string | null>(null);
  const unreadComments = $derived(unreadOf(cloud.comments, commentsSeenAt));
  const cloudOn = $derived(commentsOn({ shareAvailable: Boolean(share?.available), sessionShared: cloud.enabled }));
  const commentsAccess = $derived(commentsAccessOf(account));
  const mayComment = $derived(cloudOn && commentsAccess !== CommentsAccess.Guest);
  const motionOn = $derived(settings?.[SettingKey.Motion] === true);
  let warningsOn = $state(true);
  const bottomPanel = $derived(shownPanel({ motion: motionOn && motion.open, logs: logs.open }));

  function toggleMotion() {
    toHost({ kind: ToHost.Setting, key: SettingKey.Motion, value: !motionOn });
    openMotion(!motionOn);
  }

  function serverAction(action: ServerAction) {
    if (action === ServerAction.ReloadPage) {
      go(route);
      return;
    }
    if (action === ServerAction.ShowLogs) {
      openLogs(true);
      return;
    }
    toHost({ kind: ToHost.Server, action });
  }

  $effect(() => {
    if (motion.open) {
      logs.open = false;
    }
  });
  let layers = $state.raw<LayerNode[]>([]);
  let palette = $state<Palette>({ document: [], tokens: [], fonts: [], missing: [] });
  let skillHint = $state<string | null>(null);
  let telemetryNotice = $state<string | null>(null);
  let carry = $state<CarryView | null>(null);
  const carryBusy = $derived(mode === Mode.Design || editing || (sheetOn !== null && sheetOn !== SheetKind.Carry));
  const carryPlace = $derived(phone ? carryPlaceOf(carry, carryBusy) : CarryPlace.Hidden);
  const CARRY_AFTER_SHEET_MS = 400;
  let carryClosed: CarryView | null = null;
  let carryWasOpen = false;
  $effect(() => {
    const open = sheetOn === SheetKind.Carry;
    if (carryWasOpen && !open && carry && asksSheet(carry)) {
      carryClosed = carry;
      toHost(notNowOf(carry));
    }
    carryWasOpen = open;
    if (open && !(phone && carry && asksSheet(carry))) {
      sheetsClose();
    }
    if (carryPlace !== CarryPlace.Sheet || sheetOn !== null || carry === carryClosed) {
      return;
    }

    const wait = setTimeout(() => sheetsOpen(SheetKind.Carry), CARRY_AFTER_SHEET_MS);

    return () => clearTimeout(wait);
  });
  const carryActions = {
    onanswer: (consent: Consent) => toHost({ kind: ToHost.CarryAnswer, consent }),
    onbring: () => toHost({ kind: ToHost.CarryBring }),
    onlater: () => toHost({ kind: ToHost.CarryLater }),
    onundo: () => toHost({ kind: ToHost.CarryUndo }),
    onkeep: (path: string, copy: string, keep: Keep) => toHost({ kind: ToHost.CarryKeep, path, copy, keep }),
    onlink: (url: string) => external.link(url),
    ondismiss: () => toHost({ kind: ToHost.CarryDismiss })
  };
  const carryShown = $derived(carry !== null && Boolean(carry.ask || carry.offer || carry.brought || carry.notice));
  let cloudNewer = $state<CloudNewerView | null>(null);
  let notices = $state<{ notices: Notices; updateHow: string | null } | null>(null);
  let contentState = $state<ContentState | null>(null);
  let editorMode = $state<EditorMode>(seed.place);
  PAGE_MODES.has(seed.place) && (boards.open ??= seed.board);
  $effect(() => writeSeed({ place: editorMode, board: boards.open }));
  let sessionView = $state<SessionView | null>(null);
  let version = $state<AgentVersion | null>(null);
  let editView = $state<EditView | null>(null);
  let worktreeEntered = $state<Entered | null>(null);
  let editAsk = $state<{ id: number; confirm: EditConfirm } | null>(null);
  let dataViews = $state<DataSummary[]>([]);
  let dataResults = $state<Record<string, DataResult>>({});
  let dataOpen = $state<string | null>(null);
  let dataBusy = $state(false);
  let dataOutcomes = $state<DataOutcomes>({});
  const outline = $derived(outlineOf(layers));
  let probed = $state<Record<string, Probe>>({});

  const PROBE_QUIET_MS = 150;
  const probeItems = outlineProbes({
    ask: (item) => probe(sourceText(item.source), 1),
    take: (found) => found.filter(([item, now]) => !sameContent(probed[outlineKey(item)], now)).forEach(([item, now]) => (probed[outlineKey(item)] = now))
  });

  $effect(() => {
    const items = outline;
    const project = [filesChanged, changes, route, localeInfo];

    if (!bridged || role === Role.Client) {
      return;
    }
    let stop: (() => void) | undefined;
    const timer = setTimeout(() => (stop = probeItems(items, project)), PROBE_QUIET_MS);

    return () => {
      clearTimeout(timer);
      stop?.();
    };
  });
  const CLIENT_CAN_EDIT = 'Your client can now edit this in the CMS';
  const WRITING_SLOT = 'writing';
  const CMS_HOVER_SLOT = 'cms-hover';
  let cmsHover = $state<Pick['rect'] | null>(null);
  let contentWriting = $state<Pick['rect'] | null>(null);
  $effect(() => {
    if (!editing && contentWriting) {
      contentWriting = null;
      bridge.track(WRITING_SLOT, null);
    }
  });
  let contentFocus = $state<string | null>(null);
  let contentSlash = $state<string | null>(null);
  let contentAdded = false;
  let probeId = 0;
  const probes = new Map<number, (probe: Probe) => void>();
  const shows = (t: Tab) => tabsOfSwitch(editorMode).includes(t);
  let runsSaved = swarmDock.recorded;
  $effect(() => {
    if (swarmDock.recorded === runsSaved) {
      return;
    }
    runsSaved = swarmDock.recorded;
    flowsView = { ...flowsView, runs: $state.snapshot(swarmDock.runs) };
    savePrefs();
  });
  let agentsAsked = swarmDock.asked;
  $effect(() => {
    if (swarmDock.asked === agentsAsked) {
      return;
    }
    agentsAsked = swarmDock.asked;
    pickSwitch(SwitchMode.Flows);
  });
  let thanking = $state(false);
  let savedEdits = $state(0);
  const emailDue = $derived(thanking || emailMoment({ asked: Boolean(notices?.notices.askEmail), edits: savedEdits, busy: editing || held !== null }));
  const dismissedFonts = new SvelteSet<string>();
  const fontNotice = $derived(palette.missing.find((m) => !dismissedFonts.has(m.family)) ?? null);
  const presentNotices = $derived(
    [
      noSource && !noSourceDismissed && CanvasNotice.NoSource,
      skillHint && CanvasNotice.SkillHint,
      telemetryNotice && CanvasNotice.TelemetryNotice,
      fontNotice && CanvasNotice.MissingFont,
      remoteWrite && CanvasNotice.RemoteWrite,
      cloudNewer && CanvasNotice.CloudNewer,
      (problem || saved || warning) && CanvasNotice.Status
    ].filter((id) => id !== null && id !== false && id !== '' && id !== undefined && !chatLayout) as CanvasNotice[]
  );
  let arrived = $state<CanvasNotice[]>([]);
  let noticesExpanded = $state(false);
  let noticeHeights = $state<Partial<Record<CanvasNotice, number>>>({});
  const frontNoticeHeight = $derived(noticeHeights[arrived[arrived.length - 1]] ?? 0);
  $effect(() => {
    const order = arrivalOrder(untrack(() => arrived), presentNotices);
    arrived = order;
  });
  let changes = $state<ChangeRow[]>([]);
  let designAsked = false;
  const readDesign = () => ((designAsked = true), toHost({ kind: ToHost.DesignRead }));
  $effect(() => {
    changes.length;
    if (row.centre === Centre.DesignSystem || visibleTabs.some((id) => tabOf(id)?.kind === SideTab.DesignSystem)) {
      readDesign();
      toHost({ kind: ToHost.Components });
    }
  });
  $effect(() => {
    if (boards.open !== null && componentsListing === Listing.Loading) {
      toHost({ kind: ToHost.Components });
    }
  });
  let canUndo = $state(false);
  let canRedo = $state(false);
  let scope = $state(Scope.Element);
  const classInfo = $derived(classOfKey(classesState.view, classesState.targetKey));
  const classTarget = $derived(classInfo ? editTarget(classInfo) : null);
  let componentFoldersClosed = $state<string[]>([]);
  let pageFolders = $state<string[]>([]);
  let addingWeb = $state(false);
  let layersOpen = $state<Record<string, boolean>>({ '(html):0:0': true, '(page):0:0': true });
  const layerDrag = $state<{ source: Source | null; name: string; component: boolean; parentFile: string | null; hint: { id: string; place: AddPlace } | null }>({ source: null, name: '', component: false, parentFile: null, hint: null });

  let hoverAsked = 0;
  async function hoverLayer(source: Source | null, instance: number) {
    const asked = ++hoverAsked;
    const found = source ? await bridge.again(source, instance) : null;
    if (asked === hoverAsked) {
      hover = found;
    }
  }

  $effect(() => {
    if (!picked) {
      return;
    }
    for (const a of picked.ancestors) {
      layersOpen[sourceText(a.source)] = true;
    }
    const id = sourceText(picked.source);
    (rowsAbove(layers, id) ?? []).forEach((row) => (layersOpen[row] = true));
    queueMicrotask(() => document.querySelector(`[data-layer="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest' }));
  });

  const toggleLeft = () => (chatLayout ? toggleStrip() : ((leftClosed = !leftClosed), savePrefs()));

  const LEFT_DEFAULT_PX = 300;
  const CMS_LEFT_PX = 232;
  const PREVIEW_DEFAULT_SHARE = 0.36;
  const PREVIEW_DEFAULT_MAX_PX = 520;
  const PREVIEW_MAX_SHARE = 0.6;
  let leftWidth = $state(LEFT_DEFAULT_PX);
  let leftClosed = $state(false);
  let leftSizing = $state<{ x: number; width: number } | null>(null);
  const leftPx = $derived(leftClosed ? 0 : Math.round(Math.min(Math.max(leftWidth, BAR_MIN_PX), Math.max(BAR_MIN_PX, viewW * BAR_MAX_SHARE))));
  const layerFlags = layerState({});
  let flagTick = $state(0);
  const hiddenNow = $derived((void flagTick, new Set(layerFlags.of(route).hidden)));
  const lockedNow = $derived((void flagTick, new Set(layerFlags.of(route).locked)));


  const SHOWN = '';

  function setHidden(source: Source, hide: boolean) {
    const display = hide ? 'none' : SHOWN;
    bridge.hide(source, hide);
    toHost({ kind: ToHost.Edit, ask: { at: sourceText(source), prop: LiveProp.Class, family: ClassFamily.Hidden, value: hide ? 'hidden' : '', css: { display }, scope, ...handoff(null) } });
  }

  const SPACING_PROP_MAP: Record<string, { prop: LiveProp; side?: BoxSide }> = {
    'padding-top': { prop: LiveProp.Padding, side: BoxSide.Top },
    'padding-right': { prop: LiveProp.Padding, side: BoxSide.Right },
    'padding-bottom': { prop: LiveProp.Padding, side: BoxSide.Bottom },
    'padding-left': { prop: LiveProp.Padding, side: BoxSide.Left },
    'margin-top': { prop: LiveProp.Margin, side: BoxSide.Top },
    'margin-right': { prop: LiveProp.Margin, side: BoxSide.Right },
    'margin-bottom': { prop: LiveProp.Margin, side: BoxSide.Bottom },
    'margin-left': { prop: LiveProp.Margin, side: BoxSide.Left },
    'row-gap': { prop: LiveProp.Gap, side: BoxSide.Y },
    'column-gap': { prop: LiveProp.Gap, side: BoxSide.X }
  };

  function previewSpacing(pick: Pick, cssProp: string, value: string) {
    bridge.previewActive(pick.source, { [cssProp]: value }, pick.inner);
  }

  function editSpacing(pick: Pick, cssProp: string, value: string) {
    const entry = SPACING_PROP_MAP[cssProp];
    if (!entry) {
      return;
    }
    const scoped = shown === ViewKind.PagesCanvas ? frameTarget(insideKind === ItemKind.View ? FOLLOW : reach, pick.viewport, breakpoints)?.target : deviceTarget();
    const breakpoint = scoped && rangeOf(scoped) ? scoped : undefined;
    bridge.previewActive(pick.source, { [cssProp]: value }, pick.inner);
    toHost({ kind: ToHost.Edit, ask: { ...handoff(null), at: sourceText(pick.source), prop: entry.prop, side: entry.side, value, css: { [cssProp]: value }, rem: pick.rem, scope, breakpoint } });
  }

  const SIZE_ROWS = { width: ROWS.find((r) => r.name === 'width')!, height: ROWS.find((r) => r.name === 'height')! };
  const SIZE_SIDES = ['width', 'height'] as const;

  const sizeValues = (sizes: Sizes): [Row, string][] => SIZE_SIDES.flatMap((side) => (sizes[side] ? [[SIZE_ROWS[side], `${sizes[side]!.px}px`] as [Row, string]] : []));

  function showSizes(pick: Pick, sizes: { width?: Sized | null; height?: Sized | null }) {
    if (picked && sourceText(picked.source) === sourceText(pick.source)) {
      picked = { ...picked, styles: shownSizes(picked.styles, sizes) };
    }
  }

  function previewSize(pick: Pick, sizes: Sizes) {
    showSizes(pick, sizes);
    const css = Object.assign({}, ...sizeValues(sizes).map(([row, value]) => row.preview(value)));
    bridge.previewActive(pick.source, css, pick.inner);
  }

  function writeStyles(pick: Pick, changes: [Row, string][]) {
    const asks = changes.map(([row, value]) => askOfTarget(marked(pick), row, value, undefined, askContext));
    staleUntilReread();
    toHost(asks.length === 1 ? { kind: ToHost.Edit, ask: asks[0] } : { kind: ToHost.EditMany, asks, google: false });
  }

  function editSize(pick: Pick, sizes: Sizes) {
    previewSize(pick, sizes);
    writeStyles(pick, sizeValues(sizes));
  }

  const GRIP_SIDES: Record<SizeGrip, (typeof SIZE_SIDES)[number][]> = { [SizeGrip.Width]: ['width'], [SizeGrip.Height]: ['height'], [SizeGrip.Both]: ['width', 'height'] };

  function hugSize(pick: Pick, grip: SizeGrip) {
    const changes = GRIP_SIDES[grip].map((side): [Row, string] => [SIZE_ROWS[side], '']);
    showSizes(pick, Object.fromEntries(GRIP_SIDES[grip].map((side) => [side, null])));
    bridge.previewActive(pick.source, Object.assign({}, ...changes.map(([row, value]) => row.preview(value))), pick.inner);
    writeStyles(pick, changes);
  }

  const NUDGE_PX = 1;
  const NUDGE_BIG_PX = 8;
  const NUDGE_SETTLE_MS = 400;
  let nudging: { key: string; pick: Pick; side: OffsetSide; px: number; before: string | undefined; timer: ReturnType<typeof setTimeout> } | null = null;
  let nudged: { key: string; side: OffsetSide; px: number; before: string | undefined } | null = null;

  function settleNudge() {
    if (!nudging) {
      return;
    }
    const { pick, side, px, key, before, timer } = nudging;
    clearTimeout(timer);
    nudging = null;
    nudged = { key, side, px, before };
    writeStyles(pick, [[ROWS.find((r) => r.name === side)!, `${px}px`]]);
  }

  function offsetBase(pick: Pick, side: OffsetSide, key: string): number {
    if (nudging?.key === key && nudging.side === side) {
      return nudging.px;
    }
    const raw = pick.styles[side];
    if (nudged?.key === key && nudged.side === side && nudged.before === raw) {
      return nudged.px;
    }

    return Math.round(Number.parseFloat(raw ?? '0') || 0);
  }

  function nudgeOffset(pick: Pick, side: OffsetSide, delta: number) {
    const key = `${sourceText(pick.source)}:${pick.instanceIndex}`;
    if (nudging && (nudging.key !== key || nudging.side !== side)) {
      settleNudge();
    }
    const px = offsetBase(pick, side, key) + delta;
    clearTimeout(nudging?.timer);
    nudging = { key, pick, side, px, before: nudging?.before ?? pick.styles[side], timer: setTimeout(settleNudge, NUDGE_SETTLE_MS) };
    bridge.previewActive(pick.source, { [side]: `${px}px` }, pick.inner);
  }

  const REORDER_BURST_MS = 250;
  let reorders: { pick: Pick; places: Place[]; timer: ReturnType<typeof setTimeout> } | null = null;

  function reorderBy(pick: Pick, place: Place) {
    const places = reorders && sourceText(reorders.pick.source) === sourceText(pick.source) ? reorders.places : [];
    clearTimeout(reorders?.timer);
    reorders = { pick: places.length ? reorders!.pick : pick, places: [...places, place], timer: setTimeout(() => void flushReorder(), REORDER_BURST_MS) };
  }

  async function flushReorder() {
    const burst = reorders;
    reorders = null;
    const step = burst ? netStep(burst.places) : null;
    if (!burst || !step) {
      return;
    }
    let target: Pick | null = burst.pick;
    for (let i = 0; i < step.count && target; i++) {
      target = await bridge.move(target.source, step.place === Place.After ? Move.Next : Move.Previous);
    }
    if (!target) {
      return;
    }
    toHost({ kind: ToHost.Move, from: sourceText(burst.pick.source), to: sourceText(target.source), place: step.place, ...handoff(null) });
  }

  async function nudgeKey(arrow: Arrow, big: boolean) {
    const pick = picked;
    if (!pick) {
      return;
    }
    const authored = wiringState.at === sourceText(pick.source) ? wiringState.wiring?.offsets : undefined;
    const offsets = authored ? offsetsFromHost(authored) : initialOffsets(pick.classes, pick.styles);
    const own = { position: pick.styles['position'] ?? '', offsets };
    const parentStyles = nudgeOf(arrow, { ...own, parent: {} }) ? {} : ((await bridge.move(pick.source, Move.Parent))?.styles ?? {});
    const nudge = nudgeOf(arrow, { ...own, parent: parentStyles });
    if (nudge?.kind === NudgeKind.Offset) {
      nudgeOffset(pick, nudge.side, nudge.sign * (big ? NUDGE_BIG_PX : NUDGE_PX));
    }
    if (nudge?.kind === NudgeKind.Reorder) {
      reorderBy(pick, nudge.place);
    }
  }

  function toggleFlag(flag: LayerFlag, source: Source) {
    const key = sourceText(source);
    if (flag === 'hidden') {
      const on = hiddenAfterToggle(layers, key, layerFlags.of(route).hidden.has(key));
      layerFlags.set(flag, route, key, on);
      setHidden(source, on);
    } else {
      layerFlags.toggle(flag, route, key);
    }
    flagTick++;
    savePrefs();
  }
  let toolbarH = $state(0);
  let rowH = $state(0);
  let tabRow = $state(TabRow.Shown);
  const viewsAt = presentationOf(hostKind);
  const rowShown = $derived(rowShownOf(viewsAt, tabRow, viewTabs, inCloud ? Embedding.Cloud : Embedding.Standalone));
  const rowPx = $derived(rowShown ? rowH : 0);
  let settings = $state<Settings | null>(null);
  saveDetailWith((level) => toHost({ kind: ToHost.Setting, key: SettingKey.ChatDetail, value: level }));
  let facts = $state<ReportFacts | null>(null);
  let shell = $state(AppShell.None);
  let account = $state<AccountView>({ state: AccountState.SignedOut });
  const role = $derived(roleOfVisitor(account.visitor?.role));
  const look = $derived(looksOf(editorMode, role));
  const hides = (part: Part) => look.hidden.includes(part);
  const active = $derived(switchOf(editorMode));
  const row = $derived(MODES[active]);
  const panelLayout = $derived(inChatLayout(settings));
  const skin = $derived(skinOf(settings, phone));
  const chatLayout = $derived(skin === Skin.Chat);

  $effect.pre(() => {
    document.documentElement.dataset.skin = skin;
  });
  camera.steady = untrack(() => chatLayout);
  let sideTab = $state<SideTab>(SideTab.Page);
  let workNow = $state(Date.now());
  let seenFiles = $state<Touched[]>([]);
  let remoteMarks = $state<Mark[]>([]);

  function pickSideTab(next: SideTab) {
    sideTab = next;
    studio.editing = false;
    const mode = TABS[next].mode;
    mode && pickSwitch(mode);
  }

  let workTabs = $state<WorkTab[]>(SHELL.tabs.map((kind) => newTab(kind, null, TABS[kind].label)));
  let workTab = $state(workTabs[0]?.id ?? '');
  let workReady = $state(!hasHome);
  let closedTabs = $state<WorkTab[]>([]);
  let closedAll = $state(false);
  let layout = $state.raw<ViewLayout>(freshLayout(workTab));
  let viewRoom = $state.raw<Room>({ w: window.innerWidth, h: window.innerHeight });
  const noTabs = $derived(closedAll && workTabs.length === 0);
  const tabIds = $derived(workTabs.map((tab) => tab.id));
  const fullLayout = $derived(settled(layout, tabIds, workTab));
  const groupNow = $derived(openGroup(fullLayout));
  const narrow = $derived(groupNow !== null && (phone || !fits(groupNow, viewRoom)));
  const viewsNow = $derived(narrow ? loneView(fullLayout.shown) : openViews(fullLayout));
  const visibleTabs = $derived(membersIn(viewsNow));
  const leadShape = $derived(JSON.stringify(rectsOf(viewsNow).find((one) => one.tab === workTab) ?? null));
  const phoneViews = $derived(phone && groupNow ? membersIn(groupNow).filter((id) => PHONE_KINDS.includes(tabOf(id)!.kind)) : []);
  const groupTitle = (ids: string[]) => `${tabOf(ids[0])?.title} + ${ids.length - 1}`;
  const barTabs = $derived(barEntries(tabIds, fullLayout).map(({ id, group, tabs }): BarTab => (group ? { ...tabOf(tabs[0])!, id, title: groupTitle(tabs), views: group } : tabOf(id)!)));
  const PHONE_KINDS = [SideTab.Page, SideTab.Boards, SideTab.Map];
  const CANVAS_KINDS: Partial<Record<SideTab, (tab: WorkTab) => boolean>> = { [SideTab.Page]: () => true, [SideTab.Studio]: () => true, [SideTab.Boards]: (tab) => tab.arg !== null };
  const tabOf = (id: string) => workTabs.find((tab) => tab.id === id);
  const holdsCanvas = (id: string) => {
    const tab = tabOf(id);

    return tab !== undefined && (CANVAS_KINDS[tab.kind]?.(tab) ?? false);
  };

  const framable = !inVscode && !inCloud && paneId === null;
  const framesIn = (views: PaneViews, lead: string) => (framable ? framesOf(views, holdsCanvas, lead) : []);
  const framed = $derived(narrow || !drawsProject(home.place) ? [] : framesIn(viewsNow, workTab));
  const usedFrame = $derived(framed.find((id) => id === fullLayout.shown) ?? null);
  const leadIn = (views: PaneViews, asked: string) => (framesIn(views, workTab).includes(asked) ? workTab : leadOf(views, holdsCanvas, workTab, asked));

  function followLead(asked: string) {
    const lead = tabOf(leadIn(narrow ? loneView(asked) : openViews(fullLayout), asked));
    lead && lead.id !== workTab && leadWork(lead);
  }

  function arrange(next: ViewLayout) {
    layout = settled(next, tabIds, workTab);
    followLead(layout.shown);
  }

  const placeWork = (id: string, beside: string, drop: ViewDrop) => arrange(joined(fullLayout, id, beside, drop));
  const canPlace = (id: string, beside: string, drop: ViewDrop) => !narrow && id !== beside && tabOf(id) !== undefined && hasRoom(fullLayout, { beside, drop }, viewRoom, id);
  const membersOf = (id: string): string[] => barEntries(tabIds, fullLayout).find((one) => one.id === id)?.tabs ?? [id];

  function detachWork(id: string) {
    groupOf(fullLayout, id) && arrange(separated(fullLayout, id));
  }

  function barMove(from: string, onto: string) {
    detachWork(from);
    const next = tabMoved(barTabs, from, onto);
    workTabs = next.flatMap((entry) => membersOf(entry.id).map((id) => ({ ...tabOf(id)!, pinned: entry.pinned })));
  }

  function pinWork(id: string) {
    const members = membersOf(id);
    const pinned = !tabOf(members[0])?.pinned;
    workTabs = tabOrdered(workTabs.map((tab) => (members.includes(tab.id) ? { ...tab, pinned } : tab)));
  }

  $effect.pre(() => {
    void leadShape;
    void (groupNow !== null && [windowW, windowH, viewRoom?.w].join());
    untrack(() => camera.docks++);
  });

  $effect(() => {
    void narrow;
    untrack(() => followLead(workTab));
  });

  let tabsLoaded = $state(false);
  let tabsProject = $state('');

  const TABS_RESTORE_MS = 600;
  const TABS_KEY = 'feega.tabs.v1';
  const tabsKey = $derived(`${TABS_KEY}.${project}`);

  function savedTabs(): TabSaved | null {
    try {
      return tabParsed(localStorage.getItem(tabsKey));
    } catch {
      return null;
    }
  }

  function applySavedTabs(saved: TabSaved) {
    workTabs = saved.tabs;
    closedTabs = saved.closed;
    workTab = saved.active;
    layout = savedLayout(saved.layout) ?? layout;
    restoreBar(saved.bar);
    closedAll = saved.tabs.length === 0;
    if (saved.tabs.length === 0) {
      firstBoardShown = true;
      return;
    }
    const here = saved.tabs.find((tab) => tab.id === saved.active);
    if (here?.kind === SideTab.Boards) {
      sideTab = here.kind;
      workBack = here;
      return;
    }
    here && setTimeout(() => leadWork(here), TABS_RESTORE_MS);
  }

  const tabPageEntries = (row: PageRow): TabEntry[] => {
    const name = slugPrefixOf(row.route);
    if (!row.dynamic) {
      return [{ key: row.route, label: titleByRoute[row.route] ?? labelOfRoute(row.route), title: titleByRoute[row.route], hint: row.route }];
    }
    if (row.examples.length === 0) {
      return [{ key: row.route, label: name || row.route, hint: 'type a value' }];
    }

    return row.examples.map((example) => ({ key: example.path, label: name ? `${name}: ${example.label}` : example.label, hint: example.path }));
  };

  const tabEntries = (kind: SideTab): TabEntry[] | null => {
    if (kind === SideTab.Page) {
      return listedPages.filter((row) => row.route !== NOT_FOUND_PATH).flatMap(tabPageEntries);
    }
    if (kind === SideTab.Data) {
      const own = [...dataLists.tables.map((one) => ({ key: viewKey(DataKind.Table, one.id), label: one.title })), ...dataLists.views.map((one) => ({ key: viewKey(one.kind, one.id), label: one.title }))];

      return own.length === 0 ? null : [...own, { key: NEW_VIEW, label: 'New view' }];
    }
    if (kind === SideTab.Boards) {
      return boardEntries(boards.list);
    }

    return null;
  };

  const patternOf = (path: string | null): PageRow | null => {
    if (path === null || listedPages.some((row) => !row.dynamic && row.route === path)) {
      return null;
    }
    const owner = listedPages.find((row) => row.dynamic && row.examples.some((example) => example.path === path));
    const best = owner?.route ?? bestOf(listedPages.filter((row) => row.dynamic).map((row) => row.route), path);

    return listedPages.find((row) => row.route === best) ?? null;
  };

  const slugList = (tab: WorkTab): TabList | null => {
    const row = patternOf(tab.arg);

    return row ? { name: slugPrefixOf(row.route) || row.route, items: row.examples.map((example) => ({ key: localized(example.path, tab.locale ?? localeNow ?? undefined).path, label: example.label })), typed: true, extra: null } : null;
  };

  const ownList = (): TabList => ({
    name: 'views',
    items: [...dataLists.tables.map((one) => ({ key: viewKey(DataKind.Table, one.id), label: one.title })), ...dataLists.views.map((one) => ({ key: viewKey(one.kind, one.id), label: one.title }))],
    typed: false,
    extra: { key: NEW_VIEW, label: 'new view' }
  });

  const boardsList = (tab: WorkTab): TabList | null => {
    const at = boardAt(tab.arg);

    return at?.frame ? siblingFrames(boards.list, at) : { name: 'boards', items: boards.list.map((one) => ({ key: one.id, label: one.title })), typed: false, extra: { key: NEW_BOARD, label: 'new board' } };
  };

  const TAB_LISTS: Record<SideTab, (tab: WorkTab) => TabList | null> = {
    [SideTab.Page]: slugList,
    [SideTab.Map]: () => null,
    [SideTab.Boards]: boardsList,
    [SideTab.DesignSystem]: () => null,
    [SideTab.Data]: ownList,
    [SideTab.Document]: () => null,
    [SideTab.Changes]: () => null,
    [SideTab.Compare]: () => null,
    [SideTab.Designs]: () => null,
    [SideTab.Studio]: () => null,
    [SideTab.Plugin]: () => null
  };

  const tabLists = (tab: WorkTab): TabList | null => {
    const list = TAB_LISTS[tab.kind](tab);

    return list && (list.items.length > 0 || list.typed) ? list : null;
  };

  template.of = (route) => {
    const plain = withoutLocale(route, localeCodes);

    return patternOf(plain)?.route ?? plain;
  };

  const slugPrefixOf = (pattern: string): string => pattern.split('/').find((part) => part !== '' && !part.startsWith('[') && !part.startsWith('(')) ?? '';

  const tabTitleOf = (path: string): string => {
    const row = patternOf(path);
    if (!row) {
      return titleByRoute[path] ?? labelOfRoute(path);
    }

    return row.examples.find((example) => example.path === path)?.label ?? path.split('/').filter(Boolean).pop() ?? path;
  };

  const dataTitleOf = (key: string): string | null => {
    const own = viewOfKey(key);

    return own ? ([...dataLists.tables, ...dataLists.views].find((one) => one.id === own.id)?.title ?? null) : null;
  };

  function activateWork(tab: WorkTab) {
    if (!kindShown(tab.kind)) {
      return;
    }
    const next = shownTab(fullLayout, tab.id);
    const lead = narrow ? tab.id : leadIn(openViews(next), tab.id);
    layout = next;
    if (lead === tab.id || lead !== workTab) {
      leadWork(tabOf(lead)!);
    }
  }

  function leadWork(tab: WorkTab) {
    workTab = tab.id;
    pickSideTab(tab.kind);
    tab.kind === SideTab.Page && tab.arg && workOpenIn(tab);
    tab.kind === SideTab.Boards && openBoard(boardAt(tab.arg)?.board ?? null);
    const own = tab.kind === SideTab.Data && tab.arg ? viewOfKey(tab.arg) : null;
    own && pickData(own);
  }

  function workOpenIn(tab: WorkTab) {
    const at = localized(tab.arg!, tab.locale);
    shownLocale = tab.locale ?? null;
    at.cookie && bridge.setCookie(at.cookie.name, at.cookie.value);
    workOpen(at.path);
  }

  const landWork = (tab: WorkTab, spot?: ViewSpot) => {
    spot ? placeWork(tab.id, spot.beside, spot.drop) : activateWork(tab);
  };

  async function openWork(kind: SideTab, entry: TabEntry | null, spot?: ViewSpot) {
    if (!kindShown(kind)) {
      return;
    }
    if (entry?.key === ALL_BOARDS) {
      const grid = workTabs.find((tab) => tab.kind === kind && tab.arg === null) ?? newTab(kind, null, TABS[kind].label);
      workTabs.some((tab) => tab.id === grid.id) || (workTabs = [...workTabs, grid]);
      landWork(grid, spot);
      return;
    }
    const open = entry === null ? workTabs.find((tab) => tab.kind === kind) : entry.key !== NEW_VIEW && entry.key !== NEW_BOARD ? workTabs.find((tab) => tab.kind === kind && tab.arg === entry.key) : null;
    if (open) {
      landWork(open, spot);
      return;
    }
    if (entry?.key === NEW_VIEW) {
      draftForAgent(NEW_VIEW_REQUEST);
      return;
    }
    if (entry?.key === NEW_BOARD) {
      const id = await newBoard();
      id && openWork(kind, { key: id, label: boardOf(id)?.title ?? 'board' }, spot);
      return;
    }
    const title = kind === SideTab.Page && entry ? tabTitleOf(entry.key) : (entry?.label ?? TABS[kind].label);
    const tab = newTab(kind, entry?.key ?? null, title);
    workTabs = [...workTabs, tab];
    landWork(tab, spot);
  }

  function paneRows(tab: WorkTab): MenuGroup[] {
    const list = tabLists(tab);
    const choices: MenuRow[] = list ? [{ id: 'pane-list', label: list.name, kind: RowKind.Page, search: true, groups: [[...list.items, ...(list.extra ? [list.extra] : [])].map((one) => ({ id: one.key, label: one.label, kind: RowKind.Pick, on: one.key === tab.arg, run: () => void listWork(tab, one.key, TabPick.Same) }))] }] : [];
    const actions = tab.kind === SideTab.Page && tab.id === workTab ? slugActions.map((one): MenuRow => (one.rows ? { id: one.id, label: one.label, kind: RowKind.Page, groups: [one.rows.map((row) => ({ ...row, kind: RowKind.Action }))] } : { id: one.id, label: one.label, kind: RowKind.Action, run: one.run })) : [];
    const own: MenuRow[] = [
      { id: 'pane-own', label: 'move to its own tab', kind: RowKind.Action, run: () => detachWork(tab.id) },
      { id: 'pane-close', label: 'close', kind: RowKind.Action, run: () => closeWork(tab.id) }
    ];

    return [[...choices, ...actions], own].filter((group) => group.length > 0);
  }

  function boardInTab(id: string, at = workTab) {
    workTabs = workTabs.map((tab) => (tab.id === at ? { ...tab, arg: id, title: boardOf(id)?.title ?? 'board' } : tab));
    at === workTab ? openBoard(id) : activateWork(tabOf(at)!);
  }

  function boardsBack() {
    workTabs = workTabs.map((tab) => (tab.id === workTab ? { ...tab, arg: null, title: TABS[SideTab.Boards].label } : tab));
    openBoard(null);
    followLead(workTab);
  }

  const boardTab = $derived(chatLayout && sideTab === SideTab.Boards ? boardAt(workTabs.find((tab) => tab.id === workTab)?.arg ?? null) : null);
  const soloFrame = $derived(boardTab?.frame ?? null);
  const chatBoard = () => boards.open && addToChat(soloFrame ? { kind: PreviewKind.Frame, target: boards.open, extra: soloFrame } : { kind: PreviewKind.Board, target: boards.open });
  const boardGone = $derived(boardTab && boards.loaded ? goneOf(boards.list, boardTab) : null);
  const GONE: Record<Gone, { line: string; action: string; run: () => void }> = {
    [Gone.Frame]: { line: 'this frame was deleted.', action: 'open the board', run: () => boardTab && wholeBoard(boardTab.board) },
    [Gone.Board]: { line: 'this board was deleted.', action: 'all boards', run: boardsBack }
  };

  function wholeBoard(id: string) {
    const here = workTabs.find((tab) => tab.id === workTab);
    const open = workTabs.some((tab) => tab.kind === SideTab.Boards && tab.arg === id);
    if (!open && here?.kind === SideTab.Boards && (here.arg === null || boardAt(here.arg)?.board === id)) {
      boardInTab(id);
      return;
    }
    void openWork(SideTab.Boards, { key: id, label: boardOf(id)?.title ?? 'board' });
  }

  function openFrame(board: string, frame: string) {
    const key = frameKey(board, frame);
    void openWork(SideTab.Boards, { key, label: boardTitleOf(boards.list, key) ?? 'frame' });
  }

  function duplicateOnBoard(board: string, id: string) {
    duplicateItems(board, [id]);
    soloFrame && boards.selected[0] && openFrame(board, boards.selected[0]);
  }

  $effect(() => {
    const named = workTabs.map((tab) => (tab.kind === SideTab.Boards ? { ...tab, title: boardTitleOf(boards.list, tab.arg) ?? tab.title } : tab));
    named.some((tab, at) => tab.title !== workTabs[at].title) && untrack(() => (workTabs = named));
  });

  function closeTabs(ids: string[]) {
    const gone = workTabs.filter((tab) => ids.includes(tab.id));
    const rest = workTabs.filter((tab) => !ids.includes(tab.id));
    if (gone.length === 0) {
      return;
    }
    const next = rest.length > 0 ? rest[Math.min(workTabs.indexOf(gone[0]), rest.length - 1)].id : '';
    const remaining = ids.reduce((now, id) => closedTab(now, id, next), fullLayout);
    layout = rest.length > 0 ? remaining : { ...remaining, shown: '' };
    workTabs = rest;
    closedTabs = gone.reduce(tabRemembered, closedTabs);
    if (rest.length === 0) {
      workTab = '';
      closedAll = true;
      sideTab = SideTab.Page;
      openBoard(null);
    }
    followLead(layout.shown);
  }

  function closeWork(id: string) {
    const members = membersOf(id);
    if (treesState.compare && members.some((one) => tabOf(one)?.kind === SideTab.Compare)) {
      closeCompare();
    }
    closeTabs(members);
  }

  $effect(() => {
    if (!chatLayout) {
      return;
    }
    const wanted = treesState.compare !== null;
    untrack(() => {
      const tab = workTabs.find((one) => one.kind === SideTab.Compare);
      if (wanted && !tab) {
        void openWork(SideTab.Compare, null);
      }
      if (!wanted && tab) {
        closeWork(tab.id);
      }
    });
  });

  const blankBoard = () => boards.open ?? boards.list.at(-1)?.id ?? draftBoard();

  function boardTabOf(id: string): WorkTab {
    return newTab(SideTab.Boards, id, boardOf(id)?.title ?? TABS[SideTab.Boards].label);
  }

  const lostTab = (tab: WorkTab) => !kindShown(tab.kind) || (tab.kind === SideTab.Boards && tab.arg !== null && boardOf(boardAt(tab.arg)!.board) === null);

  $effect(() => {
    const ready = !pagesShown() && boards.loaded && project !== '';
    const wrong = chatLayout ? workTabs.some(lostTab) : !modeShown(switchOf(editorMode)) || (editorMode === EditorMode.Boards && boards.open === null);
    if (!ready || !wrong || (chatLayout && !hasHome && !tabsLoaded)) {
      return;
    }
    untrack(() => {
      if (!chatLayout) {
        pickSwitch(SwitchMode.Boards);
        openBoard(blankBoard());
        return;
      }
      workBack = null;
      closedTabs = closedTabs.filter((tab) => !lostTab(tab));
      const kept = workTabs.filter((tab) => !lostTab(tab));
      workTabs = kept.length > 0 ? kept : fromRequest || closedAll ? [] : [boardTabOf(blankBoard())];
      if (workTabs.length === 0) {
        workTab = '';
        return;
      }
      sideTab = SideTab.Boards;
      const next = workTabs.find((tab) => tab.id === workTab) ?? workTabs.at(-1);
      next && activateWork(next);
    });
  });

  let firstBoardShown = false;

  $effect(() => {
    if (!fromRequest || !chatLayout || pagesShown() || firstBoardShown || closedAll) {
      return;
    }
    if (workTabs.some((tab) => tab.kind === SideTab.Boards && tab.arg !== null && !lostTab(tab))) {
      firstBoardShown = true;
      return;
    }
    const board = workTabs.length === 0 ? boards.list.find((one) => one.items.length > 0) : undefined;
    if (!board) {
      return;
    }
    firstBoardShown = true;
    untrack(() => {
      const tab = boardTabOf(board.id);
      workTabs = [tab];
      activateWork(tab);
    });
  });

  function pagesArrived() {
    if (!chatLayout) {
      return;
    }
    const blank = boardTab && boardTab.board === boards.draft ? workTab : null;
    blank && deleteBoard(boards.draft!);
    const home = newTab(SideTab.Page, '/', labelOfRoute('/').toLowerCase());
    const kept = workTabs.filter((tab) => tab.id !== blank);
    if (kept.length === 0) {
      if (closedAll) {
        return;
      }
      workTabs = [home];
      activateWork(home);
      return;
    }
    const flows = newTab(SideTab.Map, null, TABS[SideTab.Map].label);
    workTabs = [...kept, home, flows];
    shownByAgent.fresh = [...shownByAgent.fresh, home.id, flows.id];
  }

  function presenceNow(m: { presence: AppPresence; line: string | null }) {
    const arrived = app.heard && !pagesShown() && showsPages(m.presence);
    presenceHeard(m.presence, m.line);
    arrived && pagesArrived();
  }

  $effect(() => {
    void app.answers;
    syncAsk('app', !pagesShown() && app.line ? [{ id: 'app', text: app.line, actions: [{ label: APP_READY, run: lookAgain }], dismiss: { label: 'not now', run: () => undefined } }] : null);
  });

  function reopenWork() {
    const next = tabReopened(workTabs, closedTabs);
    workTabs = next.tabs;
    closedTabs = next.stack;
    next.back && activateWork(next.back);
  }

  function restoreWork(id: string) {
    const old = closedTabs.find((tab) => tab.id === id);
    if (!old) {
      return;
    }
    closedTabs = closedTabs.filter((tab) => tab.id !== id);
    const back = newTab(old.kind, old.arg, old.title);
    workTabs = [...workTabs, back];
    activateWork(back);
  }

  function duplicateWork(id: string) {
    const next = tabDuplicated(workTabs, id);
    workTabs = next.tabs;
    next.copy && activateWork(next.copy);
  }

  function othersWork(id: string) {
    const members = membersOf(id);
    const here = tabOf(members.includes(fullLayout.shown) ? fullLayout.shown : members[0]);
    here && activateWork(here);
    workTabs = workTabs.filter((tab) => tab.pinned || members.includes(tab.id));
  }

  async function listWork(tab: WorkTab, key: string, how: TabPick) {
    if (key === NEW_VIEW) {
      draftForAgent(NEW_VIEW_REQUEST);
      return;
    }
    const row = tab.kind === SideTab.Page ? patternOf(tab.arg) : null;
    const param = row ? paramsOf(row.route)[0]?.name : undefined;
    const typed = how === TabPick.Typed && row && param ? (fillRoute(row.route, { [param]: key }) ?? key) : key;
    const made = key === NEW_BOARD ? await newBoard() : null;
    const arg = made ?? (tab.kind === SideTab.Page ? localized(typed, tab.locale).path : typed);
    const found = tabLists(tab)?.items.find((one) => one.key === arg);
    const title = tab.kind === SideTab.Page ? tabTitleOf(arg) : (found?.label ?? (made ? (boardOf(made)?.title ?? 'board') : tab.title));
    if (how === TabPick.New) {
      openWork(tab.kind, { key: arg, label: title });
      return;
    }
    const next = { ...tab, arg, title };
    workTabs = workTabs.map((one) => (one.id === tab.id ? next : one));
    activateWork(next);
  }

  $effect(() => {
    if (paneId !== null || hasHome || !chatLayout || tabsLoaded || !project) {
      return;
    }
    untrack(() => {
      const saved = savedTabs();
      tabsLoaded = true;
      tabsProject = project;
      closedAll = false;
      if (!saved) {
        return;
      }
      applySavedTabs(saved);
    });
  });

  $effect(() => {
    const next = project;
    if (paneId !== null || hasHome || !chatLayout || !tabsLoaded || !next) {
      return;
    }
    if (tabsProject === '') {
      tabsProject = next;
      return;
    }
    if (tabsProject === next) {
      return;
    }
    tabsProject = next;
    untrack(() => {
      const saved = savedTabs();
      if (saved) {
        applySavedTabs(saved);
        return;
      }
      const fresh = SHELL.tabs.map((kind) => newTab(kind, null, TABS[kind].label));
      workTabs = fresh;
      workTab = fresh[0].id;
      closedTabs = [];
      closedAll = false;
      workBack = null;
      layout = freshLayout(workTab, fullLayout.chat);
    });
  });

  let wide = $state(false);
  let chatPx = $state(0);
  let chatFloat = $state.raw<Rect | null>(null);
  let shellLeft = $state(0);
  let paneTab = '';
  let panelsUp = $state(0);
  paneId !== null && watchPanels((count) => (panelsUp = count));
  const paneState = $derived<Omit<PaneState, 'used'>>({ tabs: workTabs, layout: fullLayout, mode, chatPx, left: shellLeft, floating: wide, live: [workTab, ...framed] });
  const inUse = $derived(paneId === null ? usedFrame === null : (paneNow.state?.used ?? false));

  function paneMoved(tab: WorkTab) {
    workTabs = workTabs.map((one) => (one.id === tab.id ? { ...one, arg: tab.arg, title: tab.title, locale: tab.locale } : one));
  }

  function placedHere(route: string | undefined): boolean {
    if (noTabs || !tabOf(workTab)) {
      return false;
    }
    const live = paneNow.state?.live ?? [workTab, ...framed];
    const pages = live.map((id) => tabOf(id)).filter((tab) => tab?.kind === SideTab.Page) as WorkTab[];

    return placeFor(route, pages, inUse ? workTab : (live.find((id) => id === fullLayout.shown) ?? '')) === workTab;
  }

  function dropPicked() {
    picked && editing && window.focus();
    setSingle(null);
    boards.selected = [];
  }

  $effect(() => {
    if (paneId !== null) {
      return;
    }
    const used = usedFrame;
    untrack(() => (voice.quiet(used !== null), used !== null && dropPicked()));
  });

  $effect(() => {
    const chosen = picked !== null || boards.selected.length > 0;
    chosen && untrack(() => paneId === null ? usedFrame !== null && (layout = shownTab(fullLayout, workTab)) : paneSays({ says: Says.Focus }));
  });

  $effect(() => {
    if (paneId === null) {
      return;
    }
    const stop = hearMain();
    const focus = () => paneSays({ says: Says.Focus });
    window.addEventListener('pointerdown', focus, true);

    return () => (stop(), window.removeEventListener('pointerdown', focus, true));
  });

  $effect(() => {
    paneId !== null && chatLayout && project && url && untrack(() => paneSays({ says: Says.Ready }));
  });

  $effect(() => {
    const said = paneNow.state;
    if (!said) {
      return;
    }
    untrack(() => {
      workTabs = said.tabs;
      layout = said.layout;
      wide = said.floating;
      workTab = paneId!;
      said.used || dropPicked();
      said.mode !== mode && setMode(said.mode);
      const own = tabOf(paneId!);
      const place = own ? `${own.arg}|${own.locale ?? ''}` : '';
      if (own && place !== paneTab) {
        paneTab = place;
        tabsLoaded ? leadWork(own) : setTimeout(() => ((tabsLoaded = true), leadWork(own)), TABS_RESTORE_MS);
      }
    });
  });

  $effect(() => {
    const own = tabsLoaded && paneId !== null ? tabOf(paneId) : null;
    const place = own ? `${own.arg}|${own.locale ?? ''}` : '';
    const title = own?.title;
    untrack(() => {
      const said = paneNow.state?.tabs.find((tab) => tab.id === paneId);
      own && (place !== paneTab || title !== said?.title) && ((paneTab = place), paneSays({ says: Says.Tab, tab: own }));
    });
  });

  $effect(() => {
    const now = mode;
    untrack(() => tabsLoaded && paneId !== null && now !== paneNow.state?.mode && paneSays({ says: Says.Tool, mode: now }));
  });

  $effect(() => {
    paneId !== null && paneNow.state && paneSays({ says: Says.Seen, context: chatContext });
  });

  $effect(() => {
    const frame = window.frameElement as HTMLElement | null;
    const all = panelsUp > 0;
    if (paneId === null || !frame || !paneNow.state) {
      return;
    }
    const stage = document.querySelector<HTMLElement>('[data-testid=chat-stage]');
    if (!stage) {
      return;
    }
    document.documentElement.classList.add('page-pane');
    const draw = () => openWindow(frame, stage, all);
    const sizes = new ResizeObserver(draw);
    void JSON.stringify(rectsOf(viewsNow));
    void chatPx;
    draw();
    sizes.observe(stage);
    const settled = setTimeout(draw, TABS_RESTORE_MS);

    return () => (sizes.disconnect(), clearTimeout(settled));
  });

  $effect(() => {
    const snapshot = JSON.stringify({ tabs: workTabs, active: workTab, closed: closedTabs, layout: fullLayout, bar: topBar.items });
    if (paneId !== null || hasHome || !tabsLoaded || tabsProject !== project) {
      return;
    }
    try {
      localStorage.setItem(tabsKey, snapshot);
    } catch {
      return;
    }
  });

  $effect(() => {
    if (!chatLayout || sideTab !== SideTab.Data || !dataAt) {
      return;
    }
    const key = viewKey(dataAt.kind, dataAt.id);
    const title = dataTitleOf(key);
    if (!title) {
      return;
    }
    untrack(() => {
      const here = workTabs.find((tab) => tab.id === workTab);
      if (!here || here.kind !== SideTab.Data || (here.arg === key && here.title === title)) {
        return;
      }
      workTabs = workTabs.map((tab) => (tab.id === here.id ? { ...tab, arg: key, title } : tab));
    });
  });

  let lastShown = '';

  $effect(() => {
    if (!chatLayout || sideTab !== SideTab.Page) {
      return;
    }
    const route = shownRoute;
    const title = tabTitleOf(route);
    if (`${route}|${title}` === lastShown) {
      return;
    }
    lastShown = `${route}|${title}`;
    untrack(() => {
      const here = workTabs.find((tab) => tab.id === workTab);
      if (!here || here.kind !== SideTab.Page) {
        return;
      }
      const named = titleByRoute[route] ?? keptTitles[route] ?? title;
      workTabs = workTabs.map((tab) => (tab.id === here.id ? { ...tab, arg: route, title: named } : tab));
    });
  });

  $effect(() => {
    camera.steady = chatLayout;
  });

  $effect(() => {
    if (!chatLayout || sideTab !== SideTab.Page) {
      return;
    }
    const at = playNav.active ? playNav.route : shownRoute;
    const title = titleByRoute[at] ?? keptTitles[at] ?? tabTitleOf(at);
    untrack(() => {
      const here = workTabs.find((tab) => tab.id === workTab);
      here && here.kind === SideTab.Page && here.title !== title && (workTabs = workTabs.map((tab) => (tab.id === here.id ? { ...tab, title } : tab)));
    });
  });

  $effect(() => {
    work.tabs = workTabs;
    work.active = workTab;
    work.wide = wide;
  });

  function pageInTab(route: string) {
    const open = workTabs.find((tab) => tab.kind === SideTab.Page && tab.arg === route);
    open ? activateWork(open) : void openWork(SideTab.Page, { key: route, label: route });
  }

  bindWork({
    go: (kind) => {
      const open = workTabs.find((tab) => tab.kind === kind);
      open ? activateWork(open) : void openWork(kind, null);
    },
    page: pageInTab,
    board: (id, item) => (chatLayout && item && loneFrameOf(boards.list, id, item) ? openFrame(id, item) : openBoard(id, item)),
    widen: () => toggleWide()
  });

  async function pointOut(selector: string): Promise<Pick | null> {
    const found = await bridge.find(selector);
    if (!found) {
      return null;
    }
    bridge.reveal(found.source);
    clearTimeout(flashTimer);
    agentFlash = { rect: found.rect, id: `show-${Date.now()}` };
    flashTimer = setTimeout(() => (agentFlash = null), AGENT_FLASH_MS);

    return found;
  }

  const cardKey = (at: string, size: string | null) => `${listedPages.find((page) => page.examples.some((example) => example.path === at))?.route ?? at}::${size ?? ''}`;

  mountShow({
    tabs: () => workTabs,
    active: () => fullLayout.shown,
    layout: () => fullLayout,
    room: () => viewRoom,
    live: (id) => id === workTab || framed.includes(id) || !holdsCanvas(id),
    arrange,
    open: openWork,
    activate: (id) => {
      const tab = workTabs.find((one) => one.id === id);
      tab && activateWork(tab);
    },
    close: closeWork,
    device: pickDevice,
    theme: chooseTheme,
    language: pickLocale,
    outline: async (at, selector, size, ms) => {
      const reached = await flowsCanvas?.bringIn(selector, cardKey(at, size));
      if (!reached) {
        return null;
      }
      canvasFlash = { key: reached.key, rect: reached.rect, selector, id: `show-${Date.now()}`, show: true };
      clearTimeout(flashTimer);
      flashTimer = setTimeout(() => (canvasFlash = null), ms);

      return reached;
    },
    select: async (at, selector, size) => {
      const reached = await flowsCanvas?.bringIn(selector, cardKey(at, size));
      reached && (await flowsCanvas?.pickSelector(selector, cardKey(at, size)));

      return reached ?? null;
    },
    compare: async () => {
      if (!mainTarget) {
        return false;
      }
      await openCompare(mainTarget);

      return true;
    },
    known: (route) => route === '/' || listedPages.some((page) => page.route === route || page.examples.some((example) => example.path === route)),
    play: () => pageCommand.play++,
    facts: () => ({ page: route, device: pageCommand.device?.size ?? null, theme: themeName, language: localeNow, selection: picked?.name ?? null })
  });

  const chatLead = $derived(roster.defs.find((def) => def.slug === QUICK_ASK_SLUG) ?? null);

  const TOOL_KEY = 'feega-canvas-tool';

  function chooseTool(next: Mode) {
    setMode(next);
    try {
      localStorage.setItem(TOOL_KEY, next);
    } catch {}
  }

  let toolSet = false;

  $effect(() => {
    if (!chatLayout || toolSet) {
      return;
    }
    toolSet = true;
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(TOOL_KEY);
    } catch {}
    setMode(saved === Mode.Design ? Mode.Design : Mode.Navigate);
  });

  let reachSet = false;

  $effect(() => {
    chatLayout && !reachSet && ((reachSet = true), (reach = ALL_SIZES));
  });

  $effect(() => {
    if (!chatLayout) {
      return;
    }
    const onBoard = sideTab === SideTab.Boards && boards.open !== null;
    const selected = (elementUp && (sideTab === SideTab.Page || onBoard)) || (onBoard && boards.selected.length > 0);
    untrack(() => {
      selected && column.face === Face.Chat && showFace(Face.Controls);
      !selected && column.face === Face.Controls && showFace(Face.Chat);
    });
  });
  const workMarks = $derived<Mark[]>([
    ...Object.values(treeActivity.latest).flatMap((one) => (one.file ? [{ worker: Doer.Feego, name: 'Agent', what: one.what, file: one.file, at: one.at }] : [])),
    ...changes.flatMap((one) => one.files.map((file) => ({ worker: one.agent ? Doer.Agent : Doer.You, name: one.by ?? AGENT_LABEL, what: one.agent ? 'editing' : 'you edited', file, at: one.time }))),
    ...remoteMarks
  ]);
  const pageTitles = $derived(titlesOf(siteChecks.reports));
  const titleByRoute = $derived(tabNamesOf(pageTitles));
  const workFolders = $derived(foldersOf({ pages: listedPages, marks: workMarks, seen: seenFiles, titles: titleByRoute, now: workNow }));
  const mismatch = $derived(mismatchLine(pageTitles));
  const chatOfferHere = $derived(chatOffer ?? { line: EMPTY_LINE, asks: mismatch ? [`${mismatch}. Make them one`] : [] });
  const workOpen = (path: string) => openPage(listedPages.find((page) => page.route === path)?.examples[0]?.path ?? path);
  flowMapHooks.open = pageInTab;
  flowMapHooks.ask = (route, about = `About the ${route} page: `) => toChat((store) => aiDraft(about, store));
  flowMapHooks.signIn = () => (signInAsked = true);
  flowMapHooks.capture = (job, signal) => capturer(url, bridge.appearance, desktopShell?.snapPage)(job, signal);
  flowMapHooks.targetOf = (route) => {
    const row = flowsPages.find((page) => page.route === route);

    return row ? (row.dynamic ? (row.examples[0]?.path ?? null) : row.route) : route;
  };

  $effect(() => {
    if (!chatLayout) {
      return;
    }
    const tick = setInterval(() => (workNow = Date.now()), WORK_TICK_MS);
    return () => clearInterval(tick);
  });

  const RAIL_KEY = 'feega.rail.open';
  const readRailOpen = () => {
    try {
      return localStorage.getItem(RAIL_KEY) === '1';
    } catch {
      return false;
    }
  };
  let localRailOpen = $state(readRailOpen());
  const railOpen = $derived(deskBridge ? (deskNow.state?.railOpen ?? false) : localRailOpen);
  const railData = $derived(deskBridge ? (deskNow.state?.chatRail ?? emptyRail()) : localRail());
  const RAIL_WIDTH_KEY = 'feega.rail.width';
  const readRailWidth = () => {
    try {
      return railWidthFrom(localStorage.getItem(RAIL_WIDTH_KEY));
    } catch {
      return RAIL_DEFAULT_PX;
    }
  };
  let railWidth = $state(readRailWidth());
  let railOwned = $state(false);
  let railDragging = $state(false);
  const railWidthNow = $derived(clampRail(railWidth, windowW));

  $effect(() => {
    if (!deskBridge || railDragging) {
      return;
    }
    const next = railWidthFrom(deskNow.state?.railWidth);
    if (railOwned && next !== railWidth) {
      return;
    }
    railOwned = false;
    railWidth = next;
  });
  const railOn = $derived(chatLayout && !phone);
  const railShown = $derived(railOn && paneId === null && !guest);
  const barred = $derived(chatLayout && !phone && paneId === null);
  let chatList = $state(false);
  const CHATS_LABEL = 'chats';
  let chatListAnchor = $state<HTMLElement | null>(null);
  const headerLogo = $derived(railOn ? undefined : logoBlock);
  let usageReport = $state<UsageReport>(EMPTY_REPORT);
  let usageOpen = $state(false);
  let usageBy = $state(UseGroup.Day);
  const usageRing = $derived(ringOf(ai.credits, ai.agents, usageReport, Date.now()));
  function openUsage() {
    usageOpen = true;
    toHost({ kind: ToHost.UsageOpen, period: usageBy });
  }
  function usagePeriod(by: UseGroup) {
    usageBy = by;
    openUsage();
  }
  function buyCredits() {
    const credits = ai.credits;
    const url = creditsUsedPercent(credits) !== null ? (credits?.buyUrl ?? PLAN_URL) : (creditsOfferOf(credits)?.url ?? PLAN_URL);
    buyVia(inApp, url, (link) => external.link(link));
  }
  $effect(() => desktopShell?.usage?.(usageRing.percent));
  let logoSummon = $state(0);
  desktopShell?.onLogoMenu?.(() => (logoSummon += 1));
  let phoneSummon = $state(0);
  desktopShell?.onPhoneMenu?.(() => (phoneSummon += 1));
  desktopShell?.onNotice?.((text) => showToast(text, { label: 'ok', run: () => undefined }));
  const railProjects = $derived<MenuProject[]>(deskNow.state?.projects ?? [{ key: projectName, kind: ProjectKind.Open, name: projectName, status: ProjectStatus.Ready, working: false, waiting: 0, current: true, at: 0, icon: null }]);

  function railShortcut(event: KeyboardEvent) {
    if (!chatLayout) {
      return;
    }
    if (event.key === '.') {
      if (!(event.metaKey || event.ctrlKey)) {
        return;
      }
      event.preventDefault();
      toggleRail();
      return;
    }
    if (event.key.toLowerCase() !== 'b' || event.shiftKey || event.altKey) {
      return;
    }
    const mac = deskNow.state?.platform ? deskNow.state.platform === 'darwin' : /Mac/i.test(navigator.platform ?? '');
    if (!(mac ? event.metaKey : event.ctrlKey)) {
      return;
    }
    const target = event.target;
    if (target instanceof Element && target.closest('input, textarea, [contenteditable]:not([contenteditable="false"])')) {
      return;
    }
    event.preventDefault();
    toggleRail();
  }

  function toggleRail() {
    if (deskBridge) {
      deskBridge.act(DeskAct.ToggleRail);
      return;
    }
    localRailOpen = !localRailOpen;
    try {
      localStorage.setItem(RAIL_KEY, localRailOpen ? '1' : '0');
    } catch {
      return;
    }
  }

  function saveRailWidth(px: number) {
    railOwned = true;
    if (deskBridge) {
      deskBridge.act(DeskAct.SetRailWidth, String(px));
      return;
    }
    try {
      localStorage.setItem(RAIL_WIDTH_KEY, String(px));
    } catch {
      return;
    }
  }

  function railDragState(on: boolean) {
    railDragging = on;
    if (on) {
      railOwned = true;
    }
  }

  $effect(startDesk);
  $effect(() => {
    const rows = farRowsOf(deskNow.state?.chats ?? []);
    untrack(() => aiFar(rows));
  });
  const currentProject = $derived(deskNow.state?.projects.find((one) => one.current));
  const currentKey = $derived(currentProject?.key);
  const waitingForHost = $derived(boot.active && !boot.ready);
  const openingProblem = $derived(waitingForHost ? boot.problem : null);
  const projectName = $derived(project || boot.name || home.arrival?.name || currentProject?.name || 'project');
  $effect(() => startOpening());
  const widthKey = $derived(currentKey ?? (project || home.arrival?.name || currentProject?.name || null));

  const localChats = $derived(localChatsOf(ai.chats, currentKey ?? projectName, projectName, account.userId));
  const railChats = $derived(deskNow.state?.chats ?? localChats);
  let wantedChat = $state<string | null>(null);
  let asksTaken = false;
  const chatTaken = takeOnce();
  let tabTaken = false;
  let tabsApplied = $state(false);

  deskBridge?.onChat?.((chat) => (wantedChat = chat));
  let wantedAdd = $state<string | null>(null);
  deskBridge?.onAddChat?.((chat) => (wantedAdd = chat));
  deskBridge?.onShowTab?.((tab) => showDeskTab(tab));
  deskBridge?.onCloseTab?.((tab) => closeDeskTab(tab));
  deskBridge?.onProjectMenu?.((part) => applyMenuPart(part));

  const MENU_PARTS: Partial<Record<MenuPart, () => void>> = {
    [MenuPart.Publish]: () => openPublishRow(),
    [MenuPart.Chat]: () => newRailChat(),
    [MenuPart.Share]: () => sharePane?.reveal()
  };

  function applyMenuPart(part: string | null) {
    const [kind, x] = (part ?? '').split(PART_AT);
    const own = MENU_PARTS[kind as MenuPart];
    if (own) {
      own();
      return;
    }
    askGroupMenu(kind === MenuPart.Add, x ? Number(x) : undefined);
  }

  function applyTabAsk(ask: DeskTabAsk) {
    if (ask.act === DeskAct.AddChat) {
      wantedAdd = ask.tab;
      return;
    }
    if (ask.act === DeskAct.ProjectMenu) {
      applyMenuPart(ask.tab);
      return;
    }
    if (ask.act === DeskAct.ShowTab) {
      showDeskTab(ask.tab);
      return;
    }
    closeDeskTab(ask.tab);
  }

  function showDeskTab(id: string) {
    const entry = barTabs.find((one) => one.id === id);
    if (!entry) {
      return;
    }
    const target = entry.views ? tabOf(entry.views.focus) : tabOf(entry.id);
    target && selectWork(target);
  }

  function closeDeskTab(id: string) {
    barTabs.some((one) => one.id === id) && closeWork(id);
  }

  $effect(() => {
    if (!chatLayout || !workReady || tabTaken) {
      return;
    }
    tabTaken = true;
    if (!deskBridge?.takeTab) {
      tabsApplied = true;
      return;
    }
    void deskBridge.takeTab().then((asks) => {
      asks.forEach(applyTabAsk);
      tabsApplied = true;
    });
  });

  $effect(() => {
    if (!chatLayout || !chatLead || asksTaken || !deskBridge) {
      return;
    }
    asksTaken = true;
    const deliver = hasHome ? holdAsk : sendFromHome;
    void deskBridge.takeAsks?.().then((asks) => asks.forEach(deliver));
    deskBridge.onAsk?.(deliver);
  });

  $effect(() => {
    const projectDir = home.place === HomePlace.Project ? (home.arrival?.dir ?? null) : null;
    if (!chatLayout || !chatReady || !deskBridge?.takeChat || !chatTaken(projectDir)) {
      return;
    }
    void deskBridge.takeChat().then((chat) => {
      if (chat) {
        wantedChat = chat;
      }
    });
  });

  function railAct(act: DeskAct, key?: string, chat?: string) {
    if (act === DeskAct.ChatRail) {
      if (!key) {
        return;
      }
      if (deskBridge) {
        deskBridge.act(act, key);
        return;
      }
      const change = railChangeOf(key);
      change && sendRail(change);
      return;
    }
    if (act === DeskAct.AddChat && chat && (!deskBridge || key === (currentKey ?? projectName))) {
      mainColumn?.addChat(chat);
      return;
    }
    if (act === DeskAct.Switch && chat) {
      const far = farSwitchOf(deskNow.state?.chats ?? [], key, chat);
      if (far !== null) {
        const id = farRowId(far);
        id !== null && showChat(id);
        return;
      }
      if (!deskBridge || !key) {
        showChat(chat);
        return;
      }
      deskBridge.act(act, key, chat);
      return;
    }
    deskBridge?.act(act, key, chat);
  }

  let mainColumn = $state<ReturnType<typeof ChatColumn> | null>(null);

  function newRailChat() {
    if (!ownPage) {
      deskBridge?.act(DeskAct.ProjectMenu, seat!.page, undefined, MenuPart.Chat);
      return;
    }
    if (mainColumn) {
      mainColumn.newChat();
      return;
    }
    const agent = startingAgent(leadStore.agent ?? ai.agent ?? '', ai.agents);
    agent && toHost({ kind: ToHost.AiStart, agent: agent as never, newChat: true });
  }
  const controlsPanel = $derived(controlsKindOf(pointerOf(coarse)) === ControlsKind.Panel);
  const columnWidth = ColumnWidth.Wanted;

  function pickDevice(size: string) {
    pageCommand.device = { size, n: (pageCommand.device?.n ?? 0) + 1 };
  }

  let chatWidth = $state<number | null>(null);
  let resumedWidth = $state<number | null>(null);
  let workLoaded: WorkMemory | null = null;
  let workFloat = $state<Float | null>(null);
  let savedWorkFloat = $state<Float | null>(null);
  let sceneRestored = $state(false);
  let sceneOldKept = $state(false);
  let sceneWritten = false;
  let workBack = $state<WorkTab | null>(null);
  let keptTitles: Record<string, string> = {};

  function resumeWork(work: WorkMemory | null) {
    workReady = true;
    workLoaded = work;
    resumedWidth = work?.chatWidth ?? null;
    workFloat = work?.float ?? null;
    savedWorkFloat = work?.float ?? null;
    if (prefsHeard && work) {
      work.panels && chatPanels.restore(work.panels, saveKept);
      work.wins && wins.restoreFrom(work.wins);
    }
    if (!work) {
      if (workTabs.length > 0) {
        return;
      }
      const fresh = SHELL.tabs.map((kind) => newTab(kind, null, TABS[kind].label));
      workTabs = fresh;
      workTab = fresh[0].id;
      layout = freshLayout(workTab, fullLayout.chat);
      closedAll = false;
      return;
    }
    wide = work.wide;
    chatWidth = work.chatWidth ?? chatWidth;
    shownLocale = work.locale;
    seedCameras(work.cameras);
    if (!work.tabs) {
      return;
    }
    workTabs = work.tabs.tabs;
    closedTabs = work.tabs.closed;
    workTab = work.tabs.active;
    keptTitles = Object.fromEntries(workTabs.flatMap((tab) => (tab.kind === SideTab.Page && tab.arg ? [[tab.arg, tab.title]] : [])));
    layout = work.layout ?? layout;
    restoreBar(work.bar);
    const here = workTabs.find((tab) => tab.id === workTab) ?? null;
    workBack = here;
    if (!here) {
      closedAll = workTabs.length === 0;
      if (closedAll) {
        firstBoardShown = true;
        sideTab = SideTab.Page;
      }
      return;
    }
    closedAll = false;
    if (here.kind === SideTab.Page) {
      pageFocus = here.arg ?? pageFocus;
      route = here.arg ?? route;
      return;
    }
    sideTab = here.kind;
  }

  $effect(() => {
    const siteReady = url && prefsHeard;
    const boardReady = workBack?.kind === SideTab.Boards && (prefsHeard || server === ServerState.Stopped);
    if (!workBack || !(siteReady || boardReady)) {
      return;
    }
    const back = workBack;
    untrack(() => {
      workBack = null;
      if (back.kind === SideTab.Page && back.arg === shownRoute) {
        return;
      }
      setTimeout(() => leadWork(back), back.kind === SideTab.Page ? TABS_RESTORE_MS : 0);
    });
  });

  const STAGE_FADE_MS = 150;
  const STAGE_LOOK_MS = 50;
  const STAGE_GIVE_UP_MS = 12_000;
  let stageSeen = $state(false);

  $effect(() => {
    if (!hasHome || !url || stageSeen) {
      return;
    }
    const since = Date.now();
    const look = setInterval(() => {
      if (stageLive(document) || Date.now() - since > STAGE_GIVE_UP_MS) {
        clearInterval(look);
        stageSeen = true;
        workKept.pictureSoon();
      }
    }, STAGE_LOOK_MS);

    return () => clearInterval(look);
  });

  $effect(() => {
    filesChanged && untrack(workKept.pictureSoon);
  });

  const pageBack = () => (workBack?.kind === SideTab.Page ? workBack.arg : null);

  const chatScroller = () => document.querySelector<HTMLElement>('[data-testid=chat-column] [data-chat-scroller]');

  const workNowOf = (): WorkMemory => ({
    v: WORK_VERSION,
    tabs: { tabs: $state.snapshot(workTabs), active: workTab, closed: $state.snapshot(closedTabs) },
    layout: fullLayout,
    bar: topBar.items,
    wide,
    chatWidth,
    chat: leadStore.chat,
    float: savedWorkFloat,
    wins: sceneRestored ? wins.saved() : (workLoaded?.wins ?? null),
    panels: sceneRestored ? $state.snapshot(chatPanels.layout) : (workLoaded?.panels ?? null),
    scroll: chatScroller()?.scrollTop ?? null,
    draft: leadStore.typed,
    locale: shownLocale,
    cameras: camerasSaved()
  });

  const stageKeyFor = (stage: { w: number; h: number }) => stageKey(shownRoute, camerasSaved()[template.of(shownRoute)], stage);
  const stageNow = () => stageKeyFor(stageSize(document));

  const workTabsText = $derived(JSON.stringify(workTabs));
  const workKept = keepWork({ ready: () => home.place === HomePlace.Project, now: workNowOf, send: (kept) => toHost({ kind: ToHost.WorkSave, work: kept }), stage: stageNow, settle: settleWork, bridge: desktopShell?.home });

  function writeScene() {
    if (!sceneOldKept || sceneWritten || home.place !== HomePlace.Project) {
      return;
    }
    sceneWritten = true;
    workKept.saveNow();
  }

  $effect(() => {
    void [workTabsText, workTab, closedTabs.length, fullLayout, topBar.items, wide, chatWidth, leadStore.chat, leadStore.typed, shownLocale, shownRoute, flowsView, savedWorkFloat];
    untrack(workKept.changed);
  });

  $effect(() => {
    void [sceneOldKept, home.place];
    untrack(writeScene);
  });

  const draftKept = hasHome ? null : keepDraft({ store: () => leadStore, send: (text) => toHost({ kind: ToHost.DraftSave, text }) });

  $effect(() => {
    void [leadStore.typed, leadStore.draft];
    untrack(() => draftKept?.changed());
  });

  function toggleWide() {
    if (chatAlone) {
      return;
    }
    wide = !wide;
    !wide && chatPanels.set(leadRedocked(chatPanels.layout));
    const shell = document.querySelector('[data-testid=chat-shell]');
    if (!wide && shell) {
      chatWidth = dockedWidth(shell.clientWidth);
      widthKey && saveChatWidth(widthKey, chatWidth);
      camera.docks++;
    }
    chatLayout || setTimeout(() => pickDevice(wide ? ALL_DEVICES : Size.Desktop), WIDE_SETTLE_MS);
  }

  let canvasForced = false;

  $effect(() => {
    chatLayout && prefsHeard && !canvasForced && ((canvasForced = true), (pageView.mode = PageMode.Canvas));
  });

  $effect(() => {
    if (chatLayout && chatLead) {
      untrack(() => wins.list.some((one) => one.slug === chatLead.slug) || wins.open(chatLead));
    }
  });
  const cms = $derived(active === SwitchMode.Cms);
  const dataMode = $derived(active === SwitchMode.Data);
  const listed = $derived(cms || dataMode);
  const boardBar = $derived(boardUp);
  const bottom = $derived(boardBar ? BOARD_ITEMS : shown === ViewKind.PagesCanvas && pageFocus !== null ? PAGE_VIEW_ITEMS : bottomItemsOf(editorMode));
  const chatNow = $derived({ open: wins.visible.length > 0, recording: talk.state === TalkState.Recording });
  const barItems = $derived(staysBeside(bottom, chatNow));
  const inBottom = (item: BottomItem) => barItems.includes(item);
  let changesPanel = $state(false);
  $effect(() => {
    toHost({ kind: ToHost.Trees });
  });
  const LEFT_COLUMN: Record<LeftPanel, () => number> = {
    [LeftPanel.Collections]: () => (cmsLeftClosed ? 0 : CMS_LEFT_PX),
    [LeftPanel.Tables]: () => (cmsLeftClosed ? 0 : CMS_LEFT_PX),
    [LeftPanel.Boards]: () => leftPx,
    [LeftPanel.Flows]: () => leftPx,
    [LeftPanel.Editor]: () => (bare && !beside ? 0 : leftPx),
    [LeftPanel.Changes]: () => (bare && !beside ? 0 : leftPx),
    [LeftPanel.None]: () => 0
  };
  const RIGHT_COLUMN: Record<RightPanel, () => number> = {
    [RightPanel.Style]: () => (bare && !beside ? 0 : barPx),
    [RightPanel.Preview]: () => previewPx,
    [RightPanel.None]: () => 0
  };
  const boardsBar = $derived(row.left === LeftPanel.Boards);
  const flowsBar = $derived(row.left === LeftPanel.Flows);
  const RAIL_PX = 48;
  const RESULTS_PX = 380;
  const resultsOn = $derived(swarmDock.panel && shown === ViewKind.PagesCanvas);
  const rightPx = $derived(resultsOn ? RESULTS_PX : RIGHT_COLUMN[row.right]());
  let newSlug = $state<string | null>(null);
  let askSlug = $state(QUICK_ASK_SLUG);
  const askDefs = $derived([...roster.defs].sort((a, b) => Number(b.slug === QUICK_ASK_SLUG) - Number(a.slug === QUICK_ASK_SLUG)));
  let settingsSlug = $state<string | null>(null);
  let winArea = $state<Rect>({ x: 0, y: 0, w: 0, h: 0 });
  const firstStore = firstStoreOf(landed?.first ?? null);
  const greeter = homeTalk(firstStore, takeProject, (text) => aiDraft(text, firstStore));

  function takeProject(arrival: HomeArrival) {
    arrival.first && takeFirst(firstStore, arrival.first, home.talked);
    resumeWork(workOf(arrival.work));
    void tick().then(() => (chatFocus += 1));
    const at = home.talked ? null : (arrival.first?.scroll ?? null);
    at !== null && void tick().then(() => chatScroller()?.scrollTo(0, at));
  }

  landed && takeProject(landed);
  greeter.listen();
  onDestroy(openChats.hold(() => (chatLayout && !phone ? chatPanels.layout.panels.map((panel) => ({ chat: panel.chat, front: () => chatPanels.set(front(chatPanels.layout, panel.key)) })) : [])));
  const wins = chatWindows({ first: { slug: QUICK_ASK_SLUG, store: firstStore }, tohost: (message) => toHost(message), chats: () => ai.chats, listed: () => ai.listed, area: () => winArea, avoid: () => rightPx, changed: () => saveKept() });
  $effect(() => {
    roster.defs;
    wins.progress;
    ai.listed;
    void ai.chats.length;
    untrack(() => wins.sync(roster.defs));
  });
  $effect(() => {
    const front = wins.front;
    if (front) {
      untrack(() => agentSeen(front));
    }
  });
  let leftAutoClosed = $state(false);
  let barHeld = $state(false);
  const barYieldsNow = $derived(rightYields({ viewport: windowW, rail: RAIL_PX, left: leftClosed ? 0 : leftPx, right: barWantedPx, chat: wins.insets.left + wins.insets.right, leftOpen: !leftClosed, autoClosed: leftAutoClosed }));
  const barYields = $derived(barYieldsNow && !barHeld);
  const barIdle = $derived(rightIdle({ place: editorMode, selected: flowsContext !== null || picked !== null || pickedFrame !== null || pickedComponent !== null, opened: barOpenedHere }));
  $effect(() => {
    editorMode;
    untrack(() => (barOpenedHere = false));
  });

  $effect(() => {
    barYieldsNow || (barHeld = false);
  });

  $effect(() => {
    const plan = roomPlan({ viewport: windowW, rail: RAIL_PX, left: Math.max(leftWidth, BAR_MIN_PX), right: rightPx, chat: wins.insets.left + wins.insets.right, leftOpen: !leftClosed, autoClosed: untrack(() => leftAutoClosed) });
    if (plan === RoomPlan.Keep) {
      return;
    }
    untrack(() => {
      leftClosed = plan === RoomPlan.CloseLeft;
      leftAutoClosed = plan === RoomPlan.CloseLeft;
    });
  });

  $effect(() => track(ai.chats, wins.visible));

  $effect(() => {
    JSON.stringify(agentFocus.unread);
    untrack(savePrefs);
  });

  $effect(() => {
    const created = roster.defs.find((def) => def.slug === newSlug);
    if (created) {
      newSlug = null;
      wins.open(created);
    }
  });

  const importAgents = (refs: string[]) => toHost({ kind: ToHost.AgentImportAdd, refs });
  const ignoreAgents = (refs: string[]) => toHost({ kind: ToHost.AgentImportIgnore, refs });
  const restoreAgents = (refs: string[]) => toHost({ kind: ToHost.AgentImportRestore, refs });
  const setAgentState = (slug: string, state: AgentState) => toHost({ kind: ToHost.AgentStateSet, slug, state });
  const scanAgents = () => toHost({ kind: ToHost.AgentImportRescan });

  onMount(() => remoteMedia(document).destroy);
  onMount(() => {
    inApp && Object.assign(window, { [OPEN_CHAT]: showChat, [FROM_CHAT]: (chat: string) => (cameFrom = chat) });
    inApp?.ready();
    toHost({ kind: ToHost.AiList });
    toHost({ kind: ToHost.AgentDefsList });
    toHost({ kind: ToHost.GitRefresh });

    return startLease(window, () => toHost({ kind: ToHost.Active }));
  });

  onMount(() => watchSession(() => ({ route: canvasShown === CanvasKind.Pages && pageFocus !== null ? pageFocus : route, board: boardUp ? boards.open : null, boardUnsaved: boards.unsaved })));

  const cloudMember = $derived(account.visitor?.role === 'editor' && account.visitor.kind === VisitorKind.Member);

  $effect(() => (cloudMember ? untrack(watchCloud) : undefined));

  $effect(() => {
    const due = backDue;
    if (!due || !url) {
      return;
    }

    backDue = null;
    window.history.replaceState(window.history.state, '', window.location.pathname);
    untrack(() => (due.board ? showBoardItem(due.board, undefined) : go(due.route, Arrival.Typed)));
  });

  onMount(() => {
    const moveTo = () => {
      const due = readBack(location.hash);
      if (!due) {
        return;
      }

      window.history.replaceState(window.history.state, '', window.location.pathname);
      due.board ? showBoardItem(due.board, undefined) : go(due.route, Arrival.Typed);
    };

    window.addEventListener('hashchange', moveTo);

    return () => window.removeEventListener('hashchange', moveTo);
  });

  function pickRailAgent(def: AgentDef) {
    agentFocus.slug = def.slug;
    settingsSlug = null;
    if (wins.front === def.slug && wins.marks[def.slug] === RailMark.Open) {
      wins.minimise(def.slug);
      return;
    }
    wins.open(def);
  }

  function newRailAgent() {
    const added = newAgent(roster.defs.map((def) => def.slug));
    toHost({ kind: ToHost.AgentDefSave, agent: added });
    agentFocus.slug = added.slug;
    settingsSlug = added.slug;
    newSlug = added.slug;
  }
  const contentPages = $derived(pageEntries(listedPages, linked, route, localeCodes));
  const tagAt = $derived(new Map(outline.map((item) => [outlineKey(item), item.tag])));
  const entries = $derived(changes.map((row) => ({ id: row.id, time: row.time, text: humanChange(row, { pageOf: (file) => { const found = pageOfFile(file); return found ? pageTitle(found.route, localeCodes) : null; }, tagAt: (at) => tagAt.get(at) ?? null, here: pageTitle(route, localeCodes) }) })));
  let cmsAt = $state<CmsSelection>({ kind: CollectionKind.Pages, route: '/' });
  let collectionSets = $state<CollectionView[]>([]);
  let dashboards = $state<DashboardRow[]>([]);
  let nav = $state<Nav>(EMPTY_NAV);
  let dashboardControls = $state<Record<string, ControlState>>({});
  let dashboardResults = $state<Record<string, DashboardResult>>({});
  let actionPreview = $state<ActionPreview | null>(null);
  let actionNote = $state<ActionNote | null>(null);
  let dataAt = $state<DataSelection | null>(null);
  let collectionsListed = $state(false);
  const mdEntries = entriesPort({ send: (message) => toHost(message), encode: (file) => readAsBase64(file), refusal: (file) => imageRefusal(file.name, file.size) });
  const openSet = $derived(collectionSets.find((set) => cmsAt.kind === CollectionKind.Entries && set.id === cmsAt.id));
  let previewChoice = $state<PreviewChoice>({});
  let cmsLeftClosed = $state(false);
  let inviteOpen = $state(false);
  let moreOpen = $state(false);

  $effect(() => {
    if (!moreOpen) {
      return;
    }

    return holdOpen({ close: () => (moreOpen = false) });
  });

  $effect(() => {
    void [sideTab, workTab, project, shownRoute];
    closeAllPanels();
  });

  $effect(() => {
    if (chatLayout && project) {
      toHost({ kind: ToHost.Content });
      toHost({ kind: ToHost.CollectionsList });
    }
  });

  $effect(() => {
    studio.present = collectionSets.length > 0 || Boolean(contentState?.team);
    studio.pages = contentPages;
    studio.views = dataViews;
    studio.sets = collectionSets;
    studio.dots = pageDotsNow;
    studio.selection = cmsAt;
    studio.changes = contentState?.changed.length ?? 0;
    studio.team = Boolean(contentState?.team);
    studio.invite = role !== Role.Client;
    studio.finishLabel = look.finish ?? null;
    studio.canFinish = !finished && (role === Role.Client || contentState?.team ? studio.changes > 0 : entries.length > 0);
    studio.open = (selection) => {
      cmsAt = selection;
      selection.kind === CollectionKind.Pages && pickPage(selection.route);
      studio.editing = true;
    };
    studio.openView = (id) => (openView(id), (studio.editing = true));
    studio.link = (link) => external.link(link);
    studio.inviteClient = () => (inviteOpen = true);
    studio.schedule = (runAt) => toHost({ kind: ToHost.ContentSchedule, runAt });
    studio.finish = finishContent;
  });
  let inviteRequest = $state<{ site: string; emails: string[]; uploadKeys: boolean } | null>(null);
  let handoffFacts = $state<HandoffFacts | null>(null);
  function draftForAgent(prompt: string) {
    toChat((store) => aiDraft(prompt, store));
  }
  const BAR_COMMANDS: Record<BarCommand, () => void> = {
    [BarCommand.Undo]: () => toHost({ kind: ToHost.Undo }),
    [BarCommand.Redo]: () => toHost({ kind: ToHost.Redo }),
    [BarCommand.Comments]: () => openComments(),
    [BarCommand.FullScreen]: () => toggleWide(),
    [BarCommand.Reload]: () => reloadPage()
  };

  async function runBar({ steps, ask, link, command }: BarDo) {
    ask && draftForAgent(ask);
    link && external.link(link);
    command && BAR_COMMANDS[command]();
    const missing = steps ? await showSteps(steps) : null;
    missing && (problem = { text: `This button cannot do it now: ${missing}`, fades: true });
  }

  function sendFromHome(prompt: string) {
    toChat((store) => {
      if (agentRoute(sendBlock({ agent: store.agent, detected: ai.agents.filter((one) => one.installed).length, state: store.state })) === AgentRoute.Connect) {
        aiDraft(prompt, store);
        return;
      }
      aiSaid(prompt, null, store);
      toHost({ kind: ToHost.AiSend, text: prompt, context: null, images: [], chat: store.chat ?? undefined });
    });
  }

  const HOME_TITLE = 'what are we making?';
  const PRODUCT_TITLE = 'new project';
  const leadStore = $derived(wins.store(QUICK_ASK_SLUG) ?? firstStore);
  const chatProject = $derived((leadStore.chat ? ai.chats.find((one) => one.id === leadStore.chat)?.place : undefined) ?? projectName);
  const openInMainChat = (chat: string) => {
    if (openChats.bring(chat, leadStore.chat ?? null)) {
      return;
    }
    openIn(leadStore, chatToHost, chat);
  };
  const chatReady = $derived(home.place === HomePlace.Project && ai.listed && (ai.agents.every((one) => !one.installed) || (chatLead !== null && leadStore.shown && leadStore.chat !== null && leadStore.agent !== null)));
  const atHome = $derived(home.place === HomePlace.Home);
  const chatAlone = $derived(atHome && home.talked && !product.flow);
  const chatSolo = $derived(chatAlone || noTabs);
  const chatOnly = $derived(chatSolo && ownPage && !guest);
  const chatFloats = $derived(wide && !chatSolo && !guest);

  $effect(() => {
    chatSolo && guest && seat?.page === seatedKey && callChat();
  });
  const projectDrawn = $derived(drawsProject(home.place));

  $effect(() => {
    if (home.place !== HomePlace.Project && home.view) {
      account = homeAccount(home.view);
      if (!ai.agentsHeard && home.view.agents.length + home.view.moreAgents.length > 0) {
        ai.agents = homeAgentsFromView(home.view);
      }
    }
  });

  let homeEmail: string | null | undefined;

  $effect(() => {
    if (!atHome || !home.view) {
      return;
    }
    const was = homeEmail;
    homeEmail = home.view.email;
    if (was !== undefined && was !== homeEmail) {
      toHost({ kind: ToHost.AiList });
    }
  });

  function sendAtHome(text: string, held: HeldFiles): boolean {
    if (atHome) {
      greeter.converse(text, held);
      return true;
    }
    if (chatReady) {
      return false;
    }
    holdAsk(text);

    return true;
  }

  function holdAsk(text: string) {
    home.held = [...home.held, text];
  }

  $effect(() => {
    void product.flow;
    void home.glows;
    atHome && untrack(() => (chatFocus += 1));
  });

  const HOME_ROWS = ['provider'];
  const FRESH_ROWS = ['photos', 'files', ...HOME_ROWS];

  const homeChat = $derived<HomeChat | undefined>(hasHome ? { send: sendAtHome, fresh: atHome && home.fresh, glows: atHome && home.glows, face: atHome && product.flow ? () => greeter.maker()?.showOptions() : null, rows: atHome ? (home.fresh ? FRESH_ROWS : HOME_ROWS) : undefined, head: homeHead, quiet: home.place !== HomePlace.Project, settling: !chatReady, agent: home.view?.agent ?? null, onprovider: atHome ? (id) => desktopShell?.home?.chooseAgent(id) : undefined } : undefined);

  $effect(() => {
    if (!chatReady || home.held.length === 0) {
      return;
    }
    untrack(() => {
      const waiting = home.held;
      home.held = [];
      waiting.forEach(sendFromHome);
    });
  });

  function askAgentToHandoff(prompt: string) {
    toChat((store) => {
      if (agentRoute(sendBlock({ agent: store.agent, detected: ai.agents.filter((one) => one.installed).length, state: store.state })) === AgentRoute.Connect) {
        return;
      }
      aiSaid(prompt, null, store);
      toHost({ kind: ToHost.AiSend, text: prompt, context: null, images: [], chat: store.chat ?? undefined });
    });
  }
  let publishing = $state.raw<Publish>(NO_PUBLISH);
  let publishSummon = $state(0);
  const publishMark = $derived(publishMarkOf(publishing));
  $effect(() => reportDesk({ publishMark, publishDisabled: waitingForHost, canPublish: !account.visitor && !atHome, hasGit: projectDrawn && treesState.view?.state !== GitState.Off }));
  let fieldHolds = $state.raw<Set<string>>(new Set());
  const access = $derived({ viewer: role === Role.Client ? Viewer.Client : Viewer.Developer, held: fieldHolds });

  function holdField(item: FormItem, hold: Hold) {
    const next = new Set(fieldHolds);
    hold === Hold.Held ? next.add(item.at) : next.delete(item.at);
    fieldHolds = next;
    toHost({ kind: ToHost.FieldHold, at: item.at, hold });
  }

  function copyLink(text: string) {
    if (inVscode) {
      toHost({ kind: ToHost.Copy, text });
    } else {
      void navigator.clipboard?.writeText(text);
    }
    showToast('Link copied');
  }

  function copyPrompt(text: string) {
    if (inVscode) {
      toHost({ kind: ToHost.Copy, text });
    } else {
      void navigator.clipboard?.writeText(text);
    }
    showToast('Copied for your agent');
  }
  const handoffMenu = $derived(menuOf({ account: account.state, visitor: role, facts: handoffFacts }));
  let previewWidth = $state(0);
  let previewSizing = $state<{ x: number; width: number } | null>(null);
  let changesOpen = $state(false);
  let dataDone = $state<Entry[]>([]);
  const showPreview = $derived(cms && cmsPreviewOf(cmsAt, previewChoice) && previewFits({ width: viewW, left: cmsLeftClosed ? 0 : CMS_LEFT_PX }));
  const previewPx = $derived(showPreview ? Math.round(Math.min(Math.max(previewWidth || Math.min(viewW * PREVIEW_DEFAULT_SHARE, PREVIEW_DEFAULT_MAX_PX), PREVIEW_MIN_PX), Math.max(PREVIEW_MIN_PX, viewW * PREVIEW_MAX_SHARE))) : 0);
  const allEntries = $derived(inOrder(entries, dataDone));
  const customDeploy = $derived(contentState && contentState.deploy !== contentState.base ? contentState.deploy : undefined);
  const draftEntries = $derived(role === Role.Client && contentState !== null && contentState.changed.length === 0 ? [] : allEntries);
  const changeCount = $derived(draftEntries.length + (contentState?.entries.length ?? 0));
  const formSections = $derived(
    sectionsOf(
      role === Role.Client
        ? fieldItems(contentState?.fields ?? [], (file) => cmsAt.kind === CollectionKind.Pages && pageOfFile(file)?.route === cmsAt.route)
        : [...overlayDrafts(formItems(outline, probed, access), contentState?.drafts ?? []), ...formMessageItems(formMessages)]
    )
  );
  const finished = $derived(role === Role.Client && contentState !== null && sendState(contentState) === SendState.Sent);

  $effect(() => {
    if (!contentState?.team) {
      return;
    }
    const timer = setInterval(() => toHost({ kind: ToHost.Content }), TEAM_POLL_MS);

    return () => clearInterval(timer);
  });

  function finishContent() {
    if (role === Role.Client || contentState?.team) {
      return request({ kind: ToHost.ContentSubmit }, [ToView.ContentState]);
    }
    toHost({ kind: ToHost.SourceControl });
  }

  const pageDotsNow = $derived(contentState ? pageDots(contentState, (file) => pageOfFile(file)?.route ?? null) : {});
  const historyNow = $derived(contentState ? historyRows(contentState, (file) => cmsAt.kind === CollectionKind.Pages && pageOfFile(file)?.route === cmsAt.route) : []);
  const fieldIdOf = (item: FormItem) => item.field ?? contentState?.fields.find((f) => f.at === item.at)?.id ?? null;
  const trailFor = (item: FormItem) => (contentState && fieldIdOf(item) ? trailOf(contentState, fieldIdOf(item)!) : null);

  function restorePreview(id: string) {
    const field = contentState?.fields.find((f) => f.id === id);
    if (!field || field.input === Input.Url) {
      return;
    }
    field.input === Input.Image ? bridge.previewSrc(sourceFrom(field.at), field.value) : bridge.previewText(sourceFrom(field.at), field.value);
  }

  let seo = $state<Seo | null>(null);
  let liveHead = $state<Rendered>({});
  const seoShown = $derived(renderedInto(seo, liveHead));
  const seoRoute = $derived(cms ? (cmsAt.kind === CollectionKind.Pages ? cmsAt.route : null) : shownRoute);

  $effect(() => {
    seoRoute !== null && toHost({ kind: ToHost.SeoRead, route: seoRoute, locale: localeAsk() });
    seoRoute !== null && bridged && bridge.head();
  });

  let auditPaths = $state<string[]>([]);
  const headings = $derived(h1Of(layers));
  const findings = $derived(findingsOf({ seo, h1: headings, paths: auditPaths, drift: unlinkedTotal(drift), textDrift: unlinkedTotal(textDrift), scaleDrift: unlinkedTotal(scaleDrift), detached: buttons?.detached.length ?? 0 }));
  const keptCopy = keepSame<CopyFinding[]>();
  const keptPalette = keepSame<Palette>();
  const copyList = $derived(keptCopy(copyFindings(formItems(outline, probed).filter((one) => (one.kind === FormKind.Short || one.kind === FormKind.Long) && !one.locked && one.patch === Patch.Text).map((one) => ({ at: one.at, tag: one.tag, text: one.source ?? one.value })))));
  const detected = $derived(siteChecks.quiet ? [] : [...checkProblems(hubIssues), ...copyProblems(copyList), ...driftProblems(DriftScope.Colour, drift, designResolved), ...driftProblems(DriftScope.Text, textDrift, designResolved), ...driftProblems(DriftScope.Scale, scaleDrift, designResolved), ...buttonProblems(buttons?.detached ?? []), ...personaProblems(personasShared.notes, shownRoute), ...designProblems([...designSource, ...(designBrowser?.route === shownRoute ? designBrowser.findings : [])], designResolved)]);
  const ignoredSplit = $derived(splitIgnored(detected, ignoredEntries));
  const allProblems = $derived(ignoredSplit.live);
  const ignoredProblemList = $derived([...ignoredSplit.ignored, ...driftIgnoredProblems(DriftScope.Colour, drift), ...driftIgnoredProblems(DriftScope.Text, textDrift), ...driftIgnoredProblems(DriftScope.Scale, scaleDrift)]);
  const shownProblems = $derived(onPage(allProblems, sourcesShown, badgeVisibility));
  const problemList = $derived(problemPins(shownProblems));
  const badgePins = $derived(phone ? problemList.filter((pin) => selectedKeys.has(sourceText(pin.source))) : problemList);
  const problemFlags = $derived(flagsOf(shownProblems));
  const pickedIgnored = $derived(picked ? worstFirst(problemsAt(picked.source, ignoredProblemList)) : []);
  const pickedProblems = $derived(picked ? worstFirst(problemsAt(picked.source, allProblems)) : []);
  const problemTrack = problemTracking((slot, source) => bridge.track(slot, source));
  const hubFacts = $derived({
    route: hubPage?.route ?? shownRoute,
    pages,
    findings: siteChecks.quiet ? 0 : findings.filter((one) => !DRIFT_CHECKS.has(one.check)).length,
    issues: { errors: allProblems.filter((one) => one.origin !== ProblemOrigin.Persona && one.severity === SiteSeverity.Error).length, total: allProblems.filter((one) => one.origin !== ProblemOrigin.Persona).length, checked: hubProblems?.checked ?? false },
    fields: fieldsOnPage((contentState?.fields ?? []).map((field) => ({ at: field.at, value: field.value })), hubPage?.file),
    changes
  });
  $effect(() => {
    void seoRoute;
    toHost({ kind: ToHost.AuditPaths });
  });

  function saveSeo(changes: SeoChanges) {
    seoRoute !== null && toHost({ kind: ToHost.SeoWrite, route: seoRoute, changes, locale: localeAsk() });
  }

  async function uploadSeoImage(file: File) {
    const refusal = imageRefusal(file.name, file.size);
    refusal ? showToast(refusal) : toHost({ kind: ToHost.SeoUpload, name: file.name, data: await readAsBase64(file) });
  }

  async function uploadImage(at: string, file: File) {
    const refusal = imageRefusal(file.name, file.size);
    if (refusal) {
      showToast(refusal);
      return;
    }
    toHost({ kind: ToHost.ContentUpload, at, name: file.name, data: await readAsBase64(file) });
  }
  let cloudState = $state<CloudState>(CLOUD_STARTING);
  let teams = $state<Team[]>([]);
  let teamsUrl = $state<string | null>(null);
  const cloudPresent = $derived(inCloud || account.visitor !== undefined || cloudAgent.feed.present.length > 0 || cloudAgent.feed.steps.length > 0);
  const cloudAgentView = $derived(agentOf(cloudAgent.feed, project));
  const external = $derived(externalOf(surfaceOf({ inCloud, visitor: account.visitor }), { toHost, open: openTab, copy: copyToClipboard }));
  const cloudNow = () => (inCloud ? cloudState : sandboxCloudOf({ cloudProject: share?.cloudProject ?? cloudWork.work?.project, visitorRole: account.visitor?.role }));

  function runCloud(action: CloudAction) {
    const project = share?.cloudProject ?? cloudWork.work?.project;
    if (!inCloud && action === CloudAction.EnvVars && project) {
      window.open(envPageUrlOf(project), '_blank', 'noopener');
      return;
    }
    toHost({ kind: ToHost.CloudAction, action });
  }

  const openGithub = () => external.page(github?.settingsUrl, { kind: ToHost.ManageGithub });
  const manageTeam = () => external.page(teamsUrl, { kind: ToHost.ManageTeam });
  let github = $state<GithubMenu | null>(null);
  let profileView = $state<ProfileView | null>(null);
  let teamInvited = $state<InviteResult[] | null>(null);
  let welcome = $state.raw<Welcome>({ ...FRESH, phase: WelcomePhase.Closed });
  let welcomed = $state(false);
  function accountAction(kind: ToHost.SignIn | ToHost.CancelSignIn | ToHost.SignOut) {
    if (home.place !== HomePlace.Project) {
      homeAccountAct(kind);
      return;
    }
    const route = accountRouteOf(account);
    if (route.via === AccountVia.Web) {
      window.open(route.url, '_blank', 'noopener');
      return;
    }
    toHost({ kind });
  }

  let shareMenu: { reveal: () => void } | undefined = $state();
  let handoffPopover: { reveal: () => void } | undefined = $state();
  let shareAnchor = $state<HTMLElement | null>(null);
  let pairing = $state<Extract<ViewMessage, { kind: ToView.Pair }> | null>(null);
  let sharePane = $state<SharePanel>();
  let yourPhoneOpen = $state(false);
  const shareItems = $derived([...(pairing && !account.visitor ? [ShareItem.Phone] : []), ...(canShare(account) ? [ShareItem.Share, ShareItem.Invite] : []), ...(account.visitor ? [] : [ShareItem.Handoff])]);
  const SHARE_ACTION: Record<ShareItem, () => void> = {
    [ShareItem.Share]: () => shareMenu?.reveal(),
    [ShareItem.Invite]: () => shareMenu?.reveal(),
    [ShareItem.Handoff]: () => handoffPopover?.reveal(),
    [ShareItem.Phone]: () => ((yourPhoneOpen = true), toHost({ kind: ToHost.PairShow }))
  };

  const sharePopover: SharePopoverProps = $derived({
    share,
    account: account.state,
    onshow: () => toHost({ kind: ToHost.ShareShow }),
    onhandoff: () => handoffPopover?.reveal(),
    onstart: (name, visibility) => request({ kind: ToHost.ShareStart, name, visibility }, [ToView.Share], { done: (reply) => reply.kind === ToView.Share && reply.state !== ShareState.Starting }),
    onstop: () => request({ kind: ToHost.ShareStop }, [ToView.Share]),
    onkick: (userId) => toHost({ kind: ToHost.ShareKick, userId }),
    onrole: (userId, role) => toHost({ kind: ToHost.ShareRole, userId, role }),
    onsignin: () => toHost({ kind: ToHost.SignIn }),
    onopen: (link) => external.link(link),
    cloud: inCloud,
    previewLocked: inCloud && previewLockedOf(cloudState),
    preview: clientPreview,
    onpreview: (days) => ((clientPreview = null), toHost({ kind: ToHost.ClientPreview, days })),
    onrevoke: (id) => ((clientPreview = null), toHost({ kind: ToHost.ClientPreviewRevoke, id }))
  });
  const sharePanel: Omit<SharePanelProps, 'look' | 'anchor'> = $derived({
    share,
    account: account.state,
    pairing,
    canInvite: Boolean(profileView?.canInvite),
    roles: profileView?.roles ?? [],
    invited: teamInvited,
    teams,
    onchooseteam: (id) => toHost({ kind: ToHost.ChooseTeam, id }),
    onmanageteam: () => toHost({ kind: ToHost.ManageTeam }),
    onshow: () => toHost({ kind: ToHost.ShareShow }),
    onpair: () => toHost({ kind: ToHost.PairShow }),
    onpairremove: (id) => toHost({ kind: ToHost.PairRemove, id }),
    onstart: (name) => request({ kind: ToHost.ShareStart, name, visibility: 'link' }, [ToView.Share], { done: (reply) => reply.kind === ToView.Share && reply.state !== ShareState.Starting }),
    onstop: () => request({ kind: ToHost.ShareStop }, [ToView.Share]),
    onkick: (userId) => toHost({ kind: ToHost.ShareKick, userId }),
    onrole: (userId, role) => toHost({ kind: ToHost.ShareRole, userId, role }),
    oninvite: (emails, role) => toHost({ kind: ToHost.TeamInvite, emails, role }),
    onsignin: () => toHost({ kind: ToHost.SignIn })
  });
  let support = $state<SupportItem[]>([]);
  let agents = $state<AgentId[]>([]);
  let adapters = $state<AdapterRow[]>([]);

  let reopened = $state(false);

  function openDesigner() {
    const designer = roster.defs.find((def) => def.slug === QUICK_ASK_SLUG);
    if (designer) {
      pickRailAgent(designer);
    }
  }

  function askAgentFromBar() {
    if (picked) {
      void askAgentAboutSelection();
      return;
    }
    openDesigner();
  }

  const TALK_NO_AGENT = 'Your words were heard, but no agent is available to send them to. Install or sign in to an agent';

  function sendTalk(text: string) {
    const provider = providerOf(ai.agent, ai.agents);
    if (provider === null) {
      showToast(TALK_NO_AGENT);
      return;
    }
    toHost({ kind: ToHost.AiSend, text, context: null, images: [], run: provider as AcpId, slug: QUICK_ASK_SLUG });
    openDesigner();
  }

  $effect(() => {
    const now = picked;
    untrack(() => now && noteTalk({ kind: TalkKind.Select, source: sourceText(now.source), label: `${now.tag}${now.rendered ? ` "${now.rendered.slice(0, TALK_LABEL_CHARS)}"` : ''}` }));
  });

  $effect(() => {
    const route = shownRoute;
    untrack(() => noteTalk({ kind: TalkKind.Route, route }));
  });

  $effect(() => {
    const device = pickedCard ?? size;
    untrack(() => noteTalk({ kind: TalkKind.Device, device }));
  });

  $effect(() => {
    const view = flowsView.view;
    untrack(() => view && noteTalk({ kind: TalkKind.Camera, x: view.x, y: view.y, zoom: view.scale }));
  });

  $effect(() => {
    if (talk.state !== TalkState.Recording) {
      return;
    }
    const click = (e: PointerEvent) => (e.target as Element | null)?.closest('[data-testid="pages-canvas"]') && noteTalk({ kind: TalkKind.Click, x: e.clientX, y: e.clientY });
    window.addEventListener('pointerdown', click, true);

    return () => window.removeEventListener('pointerdown', click, true);
  });

  const FACTS_WAIT_MS = 1500;
  let factsDue = $state(false);

  const welcomeFacts = $derived.by<Facts | null>(() => {
    if (!factsDue && !(welcome.scanned && listedPages.length > 0)) {
      return null;
    }

    return { framework: frameworkName(serverInfo?.framework) || null, pages: listedPages.filter((page) => !page.dynamic).map((page) => page.route), components: welcome.components, colours: palette.tokens.map(({ name, value }) => `${name} ${value}`), fonts: palette.fonts, dataFiles: welcome.dataFiles, running: server === ServerState.Running };
  });
  const setupAgent = $derived(ai.agents.find((agent) => agent.installed && agent.id === roster.defs.find((def) => def.slug === QUICK_ASK_SLUG)?.provider) ?? ai.agents.find((agent) => agent.installed) ?? null);

  function heardWelcome(next: Welcome) {
    const first = welcome.phase !== next.phase && next.phase === WelcomePhase.New;
    welcomed ||= (welcome.phase === WelcomePhase.Ready || welcome.phase === WelcomePhase.Partial) && next.phase === WelcomePhase.Closed;
    welcome = next;
    fixesHeld = next.phase !== WelcomePhase.Closed;
    first && setTimeout(() => (factsDue = true), FACTS_WAIT_MS);
  }

  $effect(() => {
    const lead = roster.defs.find((def) => def.slug === QUICK_ASK_SLUG);
    prefsHeard;
    if (welcome.phase !== WelcomePhase.New || !lead) {
      return;
    }
    untrack(() => wins.open(lead));
  });

  let ownAppShown = false;

  $effect(() => {
    if (ownAppShown || !prefsHeard || welcome.phase !== WelcomePhase.New || modePicked) {
      return;
    }
    ownAppShown = true;
    untrack(() => pickSwitch(SwitchMode.Design));
  });

  $effect(() => {
    if (welcomeDismissed({ chatLayout, phase: welcome.phase, prefsHeard, defs: roster.defs, windows: wins.list })) {
      toHost({ kind: ToHost.WelcomeClose });
    }
  });

  const MODE_OF_PLACE: Record<WorkPlace, SwitchMode> = { [WorkPlace.Design]: SwitchMode.Design, [WorkPlace.Flows]: SwitchMode.Flows, [WorkPlace.Board]: SwitchMode.Boards, [WorkPlace.Data]: SwitchMode.Data };
  const placeNow = $derived((Object.keys(MODE_OF_PLACE) as WorkPlace[]).find((place) => MODE_OF_PLACE[place] === active));

  const onBoardNow = (id: string | undefined): boolean => active === SwitchMode.Boards && boards.open !== null && (id === undefined || boards.open === id);
  const seesOnBoard = (id: string, item: string | null | undefined): boolean => onBoardNow(id) && (soloFrame === null || soloFrame === item);

  const HERE: Record<WorkPlace, (point: AgentPoint) => boolean> = {
    [WorkPlace.Design]: () => active === SwitchMode.Design || active === SwitchMode.Flows,
    [WorkPlace.Flows]: () => active === SwitchMode.Flows,
    [WorkPlace.Board]: ({ id, item }) => (id !== undefined && item !== undefined ? seesOnBoard(id, item) : onBoardNow(id)),
    [WorkPlace.Data]: ({ id }) => active === SwitchMode.Data && (id === undefined || dataAt?.id === id)
  };

  const GO: Record<WorkPlace, (point: AgentPoint) => void> = {
    [WorkPlace.Design]: ({ route: next }) => (active === SwitchMode.Design ? next && next !== shownRoute && go(next) : pickSwitch(SwitchMode.Design)),
    [WorkPlace.Flows]: () => pickSwitch(SwitchMode.Flows),
    [WorkPlace.Board]: ({ id, item }) => ((id === undefined ? onBoardNow(id) : seesOnBoard(id, item ?? soloFrame)) ? item && revealHidden(id, item) : id && showBoardItem(id, boards.shown?.board === id ? undefined : item)),
    [WorkPlace.Data]: ({ id }) => (active !== SwitchMode.Data && pickSwitch(SwitchMode.Data), id && (loadData(), pickData({ kind: DataKind.Dashboard, id })))
  };

  const seedOf = (agent: string): string => whoIs(agent, roster.defs).seed;
  const goTo = (seen: Seen | null) => seen && !HERE[seen.place](seen.point) ? GO[seen.place](seen.point) : seen?.point.item && GO[seen.place](seen.point);

  const revealHidden = (board: string | undefined, item: string) => isShown(boards.shown, board ?? '', boardOf(board ?? '')?.items.find((one) => one.id === item)) || revealItem(item);

  function heardPoint(point: AgentPoint) {
    point.place === WorkPlace.Board && (boards.shown = shownAfter(boards.shown, point));
    const located = point.place !== undefined || point.route !== undefined || point.file !== undefined;
    spots.heard(located ? point : { ...follows.state.last[seedOf(point.agent)]?.point, ...point });
    const place = point.place ?? WorkPlace.Design;
    if (!located) {
      return;
    }
    const step = trail.pointed(follows.state, { agent: seedOf(point.agent), point, place }, HERE[place](point));
    follows.state = step.state;
    goTo(step.go);
  }

  function showBoardItem(board: string, item: string | undefined) {
    pickSwitch(SwitchMode.Boards);
    chatLayout ? wholeBoard(board) : openBoard(board);
    item && void tick().then(() => revealItem(item));
  }

  function showAgentBoard(board: string, item: string | null) {
    if (follows.state.mode === Following.On && !seesOnBoard(board, item)) {
      showBoardItem(board, item ?? undefined);
    }
  }

  function startSetup(ask: SetupAsk) {
    toHost({ kind: ToHost.WelcomeStart, ask });
    ask.steps.length === 0 && pickSwitch(SwitchMode.Design);
  }

  function followAgent(agent: string) {
    const step = trail.followed(follows.state, agent);
    follows.state = step.state;
    goTo(step.go);
  }

  const runningSeeds = $derived([...new Set(ai.chats.filter((chat) => chat.running && chat.slug).map((chat) => chat.slug!))]);
  const busySeeds = $derived([...new Set([...runningSeeds, ...spots.list.map((spot) => seedOf(spot.agent))])]);
  const followable = $derived(busySeeds.filter((seed) => follows.state.last[seed] || follows.state.agent === seed).map((seed) => whoIs(seed, roster.defs)));

  $effect(() => spots.works(runningSeeds.flatMap((seed) => [seed, whoIs(seed, roster.defs).name])));

  $effect(() => {
    const busy = busySeeds;
    untrack(() => {
      const { agent, last } = follows.state;
      follows.state = [...new Set([...Object.keys(last), ...(agent ? [agent] : [])])].filter((seed) => !busy.includes(seed)).reduce(trail.ended, follows.state);
    });
  });

  let ranBefore: string[] = [];

  $effect(() => {
    const running = runningSeeds;
    untrack(() => (follows.state = ranBefore.filter((seed) => !running.includes(seed)).reduce(trail.ended, follows.state)));
    ranBefore = running;
  });

  $effect(() => {
    if (welcome.phase === WelcomePhase.Working && runningSeeds.includes(QUICK_ASK_SLUG)) {
      untrack(() => (follows.state = trail.asked(follows.state, QUICK_ASK_SLUG)));
    }
  });

  $effect(() => {
    const place = placeNow;
    place && untrack(() => (follows.state = trail.visited(follows.state, [place])));
  });

  const FOLLOW_UI = '[data-testid="follow-pill"], [data-testid="chat-windows"]';

  function tookControl(event: Event) {
    if (follows.state.mode === Following.On && event.isTrusted && !(event.target as Element | null)?.closest?.(FOLLOW_UI)) {
      follows.state = trail.taken(follows.state);
    }
  }

  $effect(() => {
    window.addEventListener('pointerdown', tookControl, true);
    window.addEventListener('wheel', tookControl, { capture: true, passive: true });

    return () => {
      window.removeEventListener('pointerdown', tookControl, true);
      window.removeEventListener('wheel', tookControl, true);
    };
  });

  const PLACES: Record<WorkPlace, (made: string | undefined) => void> = {
    [WorkPlace.Design]: () => pickSwitch(SwitchMode.Design),
    [WorkPlace.Flows]: (made) => (pickSwitch(SwitchMode.Flows), made && (landing = { kind: FocusKind.Flow, slug: made })),
    [WorkPlace.Board]: (made) => (made && forgetView(made), made ? showBoardItem(made, undefined) : pickSwitch(SwitchMode.Boards)),
    [WorkPlace.Data]: (made) => (pickSwitch(SwitchMode.Data), made && pickData({ kind: DataKind.Dashboard, id: made }))
  };

  let stalled = $state(false);
  let stallReported = false;
  let waitRound = $state(0);
  const waitCounts = $derived(waitLimitRuns({ bridged: connected, server }));
  $effect(() => {
    url;
    pageFocus;
    waitRound;
    stalled = false;
    if (!waitCounts) {
      return;
    }
    const timer = setTimeout(() => (stalled = true), PREVIEW_STALL_MS);
    return () => clearTimeout(timer);
  });
  const previewState = $derived(previewOf({ bridged: connected, pageLoaded, graceOver, stalled }));
  const retryPage = () => (waitRound++, (pageLoaded = false), reloadPage());
  $effect(() => {
    server = serverAfterLoad(server, previewState);
  });
  $effect(() => {
    const cause = stalled && url ? stallCause(previewState) : null;
    if (cause && !stallReported) {
      stallReported = true;
      toHost({ kind: ToHost.PreviewStalled, cause });
    }
  });
  const guessed = $derived(guessedOnly(layers));
  const attachedGuess = $derived(guessed && Boolean(serverInfo?.attached));
  const matchedGuess = $derived(matchedByText(guessed, serverInfo));
  const noSource = $derived(bridged && graceOver && !hasSourceInfo(layers) && (attachedGuess || matchedGuess || !guessed));
  $effect(() => toHost({ kind: ToHost.Tags, guessed }));
  let noSourceReported = false;
  $effect(() => {
    if (noSource && !noSourceReported) {
      noSourceReported = true;
      toHost({ kind: ToHost.NoSource });
    }
  });
  $effect(() => {
    loadTick;
    graceOver = false;
    const timer = setTimeout(() => (graceOver = true), BRIDGE_GRACE_MS);
    return () => clearTimeout(timer);
  });

  const history = browseHistory();
  let savedPrefs = false;
  const fit = $derived(fitOf(phone ? Size.Full : size, custom, stage));
  const deviceFrame = $derived(phone ? null : frameOf(size));
  const pageBox = $derived(pageBoxOf(deviceFrame, fit));

  const AGENT_CORNER_PX = 36;
  const agentCursorsScaled = $derived(agentCursors.map((c) => ({ ...c, point: { x: c.point.x * fit.scale, y: c.point.y * fit.scale } })));
  let agentCursors = $state.raw<AgentCursorView[]>([]);

  async function agentWhere(spot: Spot) {
    if ((spot.place && spot.place !== WorkPlace.Design) || (spot.route && spot.route !== route)) {
      return null;
    }
    const selector = targetSelector(spot);
    const rect = liveFrame && selector ? (await replayOnFrame(liveFrame, LOCATE_IN_VIEW(selector))).rect : undefined;

    return rect ? { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 } : { x: pageBox.width - AGENT_CORNER_PX, y: AGENT_CORNER_PX };
  }

  $effect(() => {
    const heard = spots.list;
    let current = true;
    void untrack(() => placeSpots(heard, agentWhere, (agent) => whoIs(agent, roster.defs), (seed) => lookBook.lookOf(seed).color)).then((placed) => current && (agentCursors = placed));

    return () => (current = false);
  });
  const treeNow = $derived(treesState.view?.trees.find((tree) => tree.current)?.path ?? null);
  const treeItem = $derived(treeNow ? (treeActivity.latest[treeNow] ?? null) : null);
  const barCompare = $derived(barCompareOf(treesState.view, treeActivity.latest));
  const mainTarget = $derived(barCompare.kind === BarCompare.Direct && barCompare.target.tree.current ? barCompare.target : null);
  const STRIP_EDGE_PX = 12;
  const NARROW_BAR_PX = 480;
  const TINY_BAR_PX = 400;
  const COMPARE_PROBE_MS = 250;
  let liveScrollY = 0;
  let scrollProbe: ((y: number) => void) | null = null;

  const probeScroll = () =>
    new Promise<number>((resolve) => {
      const timer = setTimeout(() => ((scrollProbe = null), resolve(liveScrollY)), COMPARE_PROBE_MS);
      scrollProbe = (y) => (clearTimeout(timer), (scrollProbe = null), resolve(y));
      bridge.scroll(0, 0);
    });

  async function openCompare(target: CompareTarget, component?: ComponentCompare) {
    const scrollY = await probeScroll();
    treesState.compare = { ...target, ...(component && { component }), route: shownRoute, scrollY, was: { mode: editorMode, route: shownRoute, scrollY } };
  }

  function closeCompare() {
    const was = treesState.compare?.was;
    treesState.compare = null;
    if (!was) {
      return;
    }

    const moved = restoreOf(was, { mode: editorMode, route: shownRoute, scrollY: liveScrollY });
    moved.mode && setEditorMode(moved.mode as EditorMode);
    moved.scrollY !== undefined && bridge.scroll(0, moved.scrollY - liveScrollY);
  }

  function toggleCompare() {
    if (treesState.compare) {
      closeCompare();
      return;
    }
    const target = defaultCompare();
    target && void openCompare(target);
  }

  function defaultCompare(): CompareTarget | null {
    if (barCompare.kind === BarCompare.Direct) {
      return barCompare.target;
    }

    const here = treesState.view?.trees.find((row) => row.current);

    return barCompare.kind === BarCompare.Menu && here ? pairOf(here, barCompare.rows[0]) : null;
  }

  function compareSpecOf(row: ComponentRow): ComponentCompare {
    const controls = componentProps.controls[keyOfComponent(row)] ?? null;

    return { file: row.file, name: row.name, props: componentProps.propsOf(row), variants: componentProps.variantsFor(row).map((variant) => ({ label: variant.label, props: propsFor(row, variant.id ?? undefined, {}, controls) })) };
  }

  function compareComponent(row: ComponentRow) {
    const target = defaultCompare();
    target && void openCompare(target, compareSpecOf(row));
  }

  const selectedComponent = $derived(picked?.component ? projectComponents.find((row) => row.file === picked!.source.file) : undefined);

  const compareSelected = () => selectedComponent && compareComponent(selectedComponent);

  function compareWith(row: TreeRow) {
    const here = treesState.view?.trees.find((each) => each.current);
    const target = here ? pairOf(here, row) : null;
    target && void openCompare(target);
  }

  const stripRoom = $derived(viewW - leftPx - barPx);
  const narrowBar = $derived(stripRoom < NARROW_BAR_PX);
  const tinyBar = $derived(stripRoom < TINY_BAR_PX);
  const boardRoom = $derived(stripRoom - 2 * STRIP_EDGE_PX);
  const STRIP_CLEARANCE_PX = 56;
  let pageHeightShown = $state(false);
  const hasMore = $derived(inBottom(BottomItem.Motion) || inBottom(BottomItem.Warnings) || inBottom(BottomItem.Logs) || compareInMore || pageHeightShown);
  let heightAnswered = $state(false);
  const heavyPages = $derived(pageHeightShown && noticeDue({ choice: pageView.height, bytes: pageView.bytes, done: heightAnswered }));
  const heavyInStack = $derived(heavyPages && !chatLayout);
  const answerHeight = (fixed: boolean) => ((heightAnswered = true), fixed && (pageView.height = PageHeight.Device), savePrefs());
  const stripHolds = $derived([BottomItem.Talk, BottomItem.AskAgent, BottomItem.DesignSwitch, BottomItem.Undo, BottomItem.Redo].some(inBottom) || boardBar || (inBottom(BottomItem.Compare) && !narrowBar && barCompare.kind !== BarCompare.Hidden));
  const loneMore = $derived(hasMore && !stripHolds);
  const compareInMore = $derived(inBottom(BottomItem.Compare) && narrowBar && barCompare.kind !== BarCompare.Hidden);
  const othersLive = $derived(switchable(treesState.view).some((row) => !row.current && isLive(row, ai.chats)));
  const HMR_SETTLE_MS = 700;
  let changeSeen = 0;
  let followSeen = 0;

  async function flashOnCanvas(selector: string): Promise<boolean> {
    const found = await flowsCanvas?.locate(selector);
    if (!found) {
      return false;
    }

    canvasFlash = { ...found, selector, id: `tree-${Date.now()}` };
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => (canvasFlash = null), AGENT_FLASH_MS);

    return true;
  }

  const SEE_TOP_PX = 120;

  const seeChange = (diffs: DiffView[]) => toHost({ kind: ToHost.ChangeSpot, diff: diffs[0] });

  async function showSpot(file: string, line: number | null) {
    const selector = targetSelector({ agent: '', file, line: line ?? undefined });
    if (!selector || (shown === ViewKind.PagesCanvas && (await flashOnCanvas(selector)))) {
      return;
    }

    const found = liveFrame ? (await replayOnFrame(liveFrame, LOCATE_IN_VIEW(selector))).rect : undefined;
    found && bridge.scroll(0, found.y - SEE_TOP_PX);
  }

  async function flashChange(file: string) {
    await new Promise((done) => setTimeout(done, HMR_SETTLE_MS));
    const selector = targetSelector({ agent: '', file });
    if (!selector) {
      return;
    }
    if (shown === ViewKind.PagesCanvas && (await flashOnCanvas(selector))) {
      return;
    }

    const found = liveFrame ? (await replayOnFrame(liveFrame, LOCATE_IN_VIEW(selector))).rect : undefined;
    if (!found) {
      return;
    }

    agentFlash = { rect: { x: found.x, y: found.y, width: found.w, height: found.h }, id: `tree-${Date.now()}` };
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => (agentFlash = null), AGENT_FLASH_MS);
  }

  $effect(() => {
    const item = treeItem;
    if (!item?.file || !item.done || !(bridged || shown === ViewKind.PagesCanvas) || item.at <= changeSeen) {
      return;
    }

    changeSeen = item.at;
    const file = item.file;
    untrack(() => void flashChange(file));
  });

  $effect(() => {
    const next = followed(treeItem, worktrees.follow, followSeen);
    if (!next) {
      return;
    }

    followSeen = next.at;
    untrack(() => next.route !== route && go(next.route));
  });
  const insideKind = $derived(!boardUp || boards.inside === null ? null : (boardOf(boards.open)?.items.find((item) => item.id === boards.inside)?.kind ?? null));
  const frameScope = $derived(shown === ViewKind.PagesCanvas ? frameTarget(insideKind === ItemKind.View ? FOLLOW : reach, picked?.viewport ?? null, breakpoints) : null);
  const target = $derived(insideTarget(insideKind, frameScope?.target ?? writeTarget(reach, size !== Size.Full, breakpoints, fit.width)));
  const reachBadge = $derived(badgeText(breakpoints, target, fit.width, frameScope?.device));
  const TREE_QUIET_MS = 120;
  const deviceTarget = () => (frameScope && rangeOf(frameScope.target) ? frameScope.target : undefined);
  $effect(() => {
    fit.width;
    const timer = setTimeout(() => {
      if (bridged) {
        bridge.tree();
        refresh();
      }
    }, TREE_QUIET_MS);

    return () => clearTimeout(timer);
  });
  const canBack = $derived((void navTick, history.canBack()));
  const canForward = $derived((void navTick, history.canForward()));

  $effect(() => {
    const step = lastStepFlash(cloudAgentView);
    if (!bridged || !step?.flash || step.id === flashedStep) {
      return;
    }
    flashedStep = step.id;
    bridge.track(AGENT_FLASH_SLOT, step.flash);
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => (bridge.track(AGENT_FLASH_SLOT, null), (agentFlash = null)), AGENT_FLASH_MS);
  });

  const externalShots = externalPictures((ask) => toHost({ kind: ToHost.ExternalShot, ...ask }));
  const flows = flowsState({
    shot: () => (liveFrame ? shotOf(liveFrame) : Promise.resolve(null)),
    convert: webpOf,
    usable: isUsablePicture,
    record: (on) => bridge.record(on),
    save: (flow, images, store) => toHost({ kind: ToHost.FlowSave, flow, images, store }),
    saveLayout: (layout) => toHost({ kind: ToHost.LayoutSave, layout }),
    driver: (viewport) => hiddenDriver(url, viewport, externalShots.of(viewport)),
    pageDriver: () => frameDriver(liveFrame as HTMLIFrameElement, url),
    signIn: async (account) => {
      const login = loginRouteOf(projectRoutes.map((r) => r.route));

      return login ? accountLogin(url, login, account) : false;
    }
  });
  const flowMarks = $derived(marksOf(flows.state.flows.map((f) => f.flow), flows.state.results, new Set(flows.state.stale)));
  const brokenFlows = $derived(
    flows.state.flows
      .filter((entry) => flowMarks[entry.flow.slug] === FlowMark.Broken)
      .map((entry) => {
        const index = entry.flow.steps.findIndex((_, i) => flows.state.results[stepKey(entry.flow.slug, i)]?.status === StepStatus.Broken);
        return { slug: entry.flow.slug, name: entry.flow.name, step: index >= 0 ? index + 1 : null };
      })
  );
  const autoReplayOn = $derived(settings?.[SettingKey.AutoReplayFlows] !== false);
  const pictures = pictureFiller({ flows: () => flows.state.flows, replay: flows.fill, ready: () => url !== '' && flows.state.phase === RecordPhase.Idle });
  const missingPictures = $derived(pictures.missing());

  $effect(() => {
    flowList.rows = flows.state.flows.map((entry) => ({ slug: entry.flow.slug, name: entry.flow.name, mark: flowMarks[entry.flow.slug] ?? FlowMark.None, urls: entry.flow.steps.map((step) => step.url) }));
    flowList.missing = missingPictures;
    flowList.record = () => void recordFlow();
    flowList.find = () => askAiAbout(FLOWS_PROMPT);
    flowList.agents = () => askAiAbout(AGENT_FLOWS_PROMPT);
    flowList.fill = () => void pictures.poke();
    flowList.replay = (slug) => void flows.replay(slug);
    flowList.retake = (slug, step) => void flows.retake(slug, step);
    flowList.branch = (slug, step) => void branchFrom(slug, step);
  });

  $effect(() => {
    Object.assign(journeys, { flows: flows.state.flows, results: flows.state.results, marks: flowMarks, replaying: flows.state.replaying, account: flows.state.account !== null, analyzing: ai.state === AiState.Busy, signinIcon: sign ? sign.icons[sign.defaultBrowser ?? sign.installed[0]] : undefined, landing, ask: askAiAbout, open: pageInTab, signIn: () => (signInAsked = true) });
  });
  const replayFirst = $derived([
    ...(landing?.kind === FocusKind.Flow ? [landing.slug] : []),
    ...flows.state.flows.filter((one) => hostedOrigins([one.flow], hostedHosts).length > 0).map((one) => one.flow.slug)
  ]);
  const autoFlows = autoReplay({ flows, enabled: () => autoReplayOn, paused: () => server !== ServerState.Running || hostedPending, first: () => replayFirst, notify: (notice) => (flowBroken = notice) });
  $effect(() => {
    const idle = server === ServerState.Running && flows.state.phase === RecordPhase.Idle && autoReplayOn;
    untrack(() => idle && autoFlows.poke());
  });
  const showBrokenFlow = (slug: string) => {
    pickSwitch(SwitchMode.Flows);
    landing = { kind: FocusKind.Flow, slug };
  };
  let lastPath = '/';
  let pendingExternal = $state<{ url: string; host: string } | null>(null);

  function askExternal(next: string) {
    try {
      pendingExternal = { url: next, host: new URL(next).hostname };
    } catch {
      pendingExternal = null;
    }
  }

  function openPendingExternal() {
    if (!pendingExternal) {
      return;
    }
    const target = pendingExternal.url;
    pendingExternal = null;
    external.link(target);
  }

  let textSession: TextSession | null = null;
  const editPicture = beforeEdit();
  const beginText = () => (editPicture.now(), (textSession = textSessionIn(boards.inside)));

  const bridge = pageBridge(() => pageFrame() ?? liveFrame, {
    step: (step) => flows.step(step),
    stepQuiet: (at, size, scroll) => void flows.quiet(at, size, scroll),
    ready: pageReady,
    adopted: (path) => (bridged ? frameAdopted(path) : pageReady(path, false)),
    focusReady: () => untrack(() => (viewing === View.Focus && syncView(), selectPending())),
    motion: motionLiveHeard,
    moved: (path) => ((lastPath = path), visited(routeOf(path, url)), askLocales(), bridge.tree(), bridge.head()),
    openExternal: (next) => external.link(next),
    externalLink: askExternal,
    links: (paths) => (linked = linkedRoutes(linked, paths)),
    tree: (tree) => ((layers = tree), askPalette(), untrack(pickFocusRoot)),
    head: (head) => (liveHead = renderedOf(head)),
    mounted: (status) => {
      if (thumbing) {
        thumbStatus ??= status;
        return;
      }
      mount = { controls: controlsOf(status.controls, status.props), values: status.props, touched: mount?.touched ?? [], dynamic: mount?.dynamic ?? [] };
      untrack(() => focus && (componentProps.controls[keyOfFocus(focus)] = status.controls));
      mountSeed = status.props;
      untrack(showChosenProps);
      sendProps();
      askUsageProps();
      applyInitialProps();
    },
    zoomed: (zoom) => ((zoomNow = zoom), moved()),
    focused: (count, mode) => {
      if (thumbing) {
        thumbFocused?.(count > 0 && mode === FocusMode.Mount);
        return;
      }
      if (mode === FocusMode.Snapshot) {
        mount = null;
      }
      if (count > 0) {
        reportFocusOpened(mode);
        askFocusRoot();
        reopening = false;
        return;
      }
      if (!reopening) {
        exitFocus();
      }
    },
    tracked: (slot, rect) => {
      if (slot === AGENT_FLASH_SLOT) {
        agentFlash = rect && flashedStep ? { rect, id: flashedStep } : null;
        return;
      }
      if (reviewTrack.rect(slot, rect) || problemTrack.rect(slot, rect)) {
        return;
      }
      const peer = peerIdOf(slot);
      if (peer) {
        peerRects[peer] = rect;
        return;
      }
      if (slot === WRITING_SLOT) {
        contentWriting = rect;
        return;
      }
      if (slot === CMS_HOVER_SLOT) {
        cmsHover = rect;
        return;
      }
      const pin = pinIdOf(slot);
      if (pin) {
        pinRects[pin] = rect;
        return;
      }
      lostSlots[slot] = rect === null;
      const target = slot === Slot.Selected ? picked : hover;
      if (target && rect) {
        target.rect = rect;
      }
    },
    palette: (p) => (palette = keptPalette(p)),
    scrolled: (y) => {
      liveScrollY = y;
      scrollProbe?.(y);
      hover = null;
      refresh();
    },
    settled: (_source, unapplied) => {
      warning = unapplied.length ? `Saved, but ${unapplied.join(', ')} has no effect on this page` : '';
      void refresh().then(reread);
      bridge.tree();
    },
    textEnded: () => (editing = false),
    slash: (source) => ((editing = false), (contentSlash = source)),
    removed: (source) => ((editing = false), toHost({ kind: ToHost.Structure, op: StructureOp.Delete, at: source, ...handoff(null) })),
    text: async (source, text, was, next) => {
      editing = false;
      const session = textSession;
      textSession = null;
      if (textFateOf(session, boards.inside) === TextFate.Moved) {
        showToast(TEXT_MOVED_NOTICE);
        return;
      }
      const typedPick = pickOfText(picked, source);
      noteTalk({ kind: TalkKind.Edit, source, text });
      const kind = next && editorMode === EditorMode.Cms ? await nextKindOf(source) : null;
      if (editorMode === EditorMode.Cms && text === was) {
        kind && insertBlock(source, kind, Placement.After);
        return;
      }
      textSent(source);
      afterSave = kind ? () => insertBlock(source, kind, Placement.After) : null;
      toHost({ kind: ToHost.Edit, ask: { ...handoff(typedPick), at: source, prop: LiveProp.Text, value: text, was, instance: typedPick?.instanceIndex, locale: localeAsk(), breakpoint: textDeviceOf(insideKind, deviceTarget()) } });
    }
  }, Hearing.ActiveFrameOnly, canvasFrames);

  function frameAdopted(path: string) {
    lastPath = path;
    bridge.mode(mode);
    bridge.tree();
    untrack(() => picked && elementState !== ElementState.Default && bridge.force(picked.source, elementState));
    refresh();
    untrack(rebindPage);
  }

  function pageReady(path: string, restored: boolean) {
    lastPath = path;
    if (pendingPath) {
      const steps = pendingPath;
      setTimeout(() => bridge.openPath(steps), PATH_SETTLE_MS);
      pendingPath = null;
    }
    if (pendingState) {
      bridge.pageState(pendingState);
      pendingState = null;
    }
    flows.resume();
    if (restored && !quietReload && !phone && !chatLayout) {
      showToast('Page reloaded · scroll and selection kept');
    }
    quietReload = false;
    const reloaded = bridged;
    bridged = true;
    liveWaiters.splice(0).forEach((resolve) => resolve());
    if (reloaded && viewing !== View.Page) {
      rebindPage();
    }
    everBridged = true;
    if (injected) {
      bridge.preview(injected.source, injected.css, injected.inner, injected.state);
    }
    toHost({ kind: ToHost.PreviewReady });
    untrack(() => motion.open && (toHost({ kind: ToHost.MotionScan }), bridge.motionRead(motion.focus)));
    server = ServerState.Running;
    visited(routeOf(path, url));
    askLocales();
    untrack(() => focus && ((reopening = true), bridge.focus(focus.source, viewing === View.Focus, focus.index, focus.alone)));
    untrack(() => viewing === View.Page && syncView());
    untrack(selectPending);
  }

  const plugins = createPlugins({
    pick: () => picked,
    preview: (source, css) => (css ? bridge.preview(source, css) : bridge.clear(source)),
    notify: showToast,
    send: toHost
  });

  $effect(() => {
    pickedAt;
    changes;
    filesChanged;
    untrack(() => picked && toHost({ kind: ToHost.Wiring, at: sourceText(picked.source), instance: picked.instanceIndex }));
  });

  $effect(() => {
    const selection = picked ? selectionOf(picked) : null;
    untrack(() => plugins.host.selectionChanged(selection));
  });

  function runPluginItem(id: string, target: Source | null, place: PluginPlace | null = null) {
    const item = parseItemId(id);
    if (item) {
      plugins.host.menu(item.plugin, item.item, target, place);
    }
    return item !== null;
  }

  function trackPins() {
    const wanted = new Set(pins.map((pin) => pin.id));
    for (const pin of pins) {
      if (!pinned.has(pin.id)) {
        bridge.track(pinSlot(pin.id), pin.source);
      }
    }
    for (const id of pinned) {
      if (!wanted.has(id)) {
        bridge.track(pinSlot(id), null);
        delete pinRects[id];
      }
    }
    pinned = wanted;
  }

  $effect(() => {
    pins;
    if (bridged) {
      untrack(trackPins);
    }
  });

  $effect(() => {
    reviewPins;
    if (bridged) {
      untrack(() => reviewTrack.sync(reviewPins));
    }
  });

  $effect(() => {
    problemList;
    if (bridged) {
      untrack(() => problemTrack.sync(problemList));
    }
  });

  function trackPeers() {
    const wanted = new Map(peers.filter((peer) => peer.selection).map((peer) => [peer.userId, peer.selection!]));
    for (const [id, selection] of wanted) {
      const source = peerSourceOf(selection);
      if (source && tracking.get(id) !== selection) {
        bridge.track(peerSlot(id), source);
      }
    }
    for (const id of tracking.keys()) {
      if (!wanted.has(id)) {
        bridge.track(peerSlot(id), null);
        delete peerRects[id];
      }
    }
    tracking = wanted;
  }

  function rebindPage() {
    problemTrack.drop();
    reviewTrack.drop();
    pinned = new Set();
    tracking = new Map();
    problemTrack.sync(problemList);
    reviewTrack.sync(reviewPins);
    trackPins();
    trackPeers();
    bridge.track(Slot.Selected, picked?.source ?? null, picked?.instanceIndex);
    bridge.track(Slot.Hovered, hover?.source ?? null, hover?.instanceIndex);
  }

  $effect(() => {
    peers;
    if (bridged) {
      untrack(trackPeers);
    }
  });

  function point(e: PointerEvent): Point | null {
    const now = Date.now();
    if (now - lastPointAt < CURSOR_THROTTLE_MS) {
      return null;
    }
    lastPointAt = now;
    return pagePoint(e);
  }

  function pointed(e: PointerEvent) {
    const at = point(e);
    at && toHost({ kind: ToHost.Cursor, at });
  }

  $effect(() => {
    if (!cloud.enabled) {
      return;
    }
    const timer = setInterval(() => toHost({ kind: ToHost.Comments }), COMMENTS_POLL_MS);
    return () => clearInterval(timer);
  });

  const commentsUp = $derived(chatLayout ? column.face === Face.Comments : leftTab === LeftTab.Comments);

  function showComments() {
    if (chatLayout) {
      showFace(Face.Comments);
      return;
    }
    leftClosed = false;
    leftTab = LeftTab.Comments;
  }

  function closeComments() {
    cancelComment();
    showFace(elementUp ? Face.Controls : Face.Chat);
  }

  $effect(() => {
    const next = seenAfter(commentsSeenAt, cloud.comments, commentsUp ? CommentsTab.Open : CommentsTab.Closed);
    if (next === commentsSeenAt) {
      return;
    }
    commentsSeenAt = next;
    untrack(savePrefs);
  });

  function startComment() {
    if (!picked) {
      return;
    }
    if (!cloud.enabled) {
      showToast('Comments need a shared session');
      return;
    }
    commentPage = null;
    showComments();
    composing = true;
  }

  function sendComment(draft: CommentDraft) {
    toHost({ kind: ToHost.CommentAdd, draft });
    composing = false;
    commentPage = null;
  }

  function cancelComment() {
    composing = false;
    commentPage = null;
  }

  let activePin = $state<string | null>(null);

  function openSnapThread(id: string, target: SnapTarget) {
    activePin = id;
    pickSwitch(SwitchMode.Flows);
    landing = { kind: FocusKind.Card, key: target.card };
  }

  function commentOnPage(page: PageTarget) {
    if (!cloud.enabled) {
      showToast('Comments need a shared session');
      return;
    }
    showView(ViewKind.Editor);
    go(page.route);
    commentPage = page;
    showComments();
    composing = true;
  }

  function sendCommentToAgent(comment: CloudComment, replies: CloudComment[]) {
    chatLayout && showFace(Face.Chat);
    askAgentToHandoff(commentPrompt(comment, replies));
  }

  function heardStep(step: OnboardingStep) {
    toHost({ kind: ToHost.OnboardingStep, step });
    if (step === OnboardingStep.LocalAgents) {
      toHost({ kind: ToHost.AiList });
    }
  }

  function copyText(text: string) {
    toHost({ kind: ToHost.Copy, text });
    if (!inVscode) {
      void navigator.clipboard?.writeText(text);
    }
  }

  function copyComment(comment: CloudComment, replies: CloudComment[]) {
    const text = commentContext(comment, replies);
    if (inVscode) {
      toHost({ kind: ToHost.Copy, text });
    } else {
      void navigator.clipboard?.writeText(text);
    }
    showToast('Copied for your agent');
  }

  function openPin(id: string) {
    const thread = threadsOf(cloud.comments, true).find((t) => t.root.id === id);
    if (thread) {
      select(sourceOfComment(thread.root));
    }
    showComments();
  }

  function visited(path: string) {
    if (isExternal(path)) {
      address = externalLabel(path);
      history.visited(path);
      navTick++;
      return;
    }
    route = path;
    address = withoutLocale(path, localeCodes);
    history.visited(path);
    seen = seenRoutes(seen, path);
    navTick++;
    savePrefs();
  }

  function reloadFramesOf(route: string) {
    for (const frame of document.querySelectorAll<HTMLIFrameElement>('[data-testid=pages-canvas] [data-key] iframe')) {
      if (!URL.canParse(frame.src) || new URL(frame.src).pathname !== speak(route)) {
        continue;
      }

      frame.src = frame.src;
    }
  }

  function reloadAfterRestart() {
    if (!url || !liveFrame) {
      return;
    }
    pageLoaded = false;
    liveFrame.src = pageUrlOf(speak(route), url);
  }

  let injected: { source: Source; css: Record<string, string>; inner?: string; state?: ElementState } | null = null;

  function injectWritten(css: Record<string, string>) {
    if (!picked) {
      reloadAfterRestart();
      return;
    }
    injected = { source: picked.source, css, inner: picked.inner, state: writtenState };
    bridge.preview(injected.source, css, injected.inner, injected.state);
  }

  function openCanvas(kind: CanvasKind) {
    toHost({ kind: kind === CanvasKind.Pages ? ToHost.Routes : ToHost.Components });
    componentsOpen ||= kind === CanvasKind.Components;
    canvasShown = kind;
  }

  function closeCanvas(kind: CanvasKind) {
    componentsOpen &&= kind !== CanvasKind.Components;
    canvasShown = canvasShown === kind ? null : canvasShown;
  }

  const THUMB_MOUNT_WAIT_MS = 6000;
  const THUMB_SETTLE_MS = 400;
  const COMPONENT_ROOT = 'body [data-feega-src]';
  const THUMB_FIT = { width: 640, height: 480 };
  const THUMB_STATUS_WAIT_MS = 2000;
  const THUMB_POLL_MS = 100;
  const PNG_DATA_URL = 'data:image/png;base64,';

  let initialProps: Record<string, PropValue> | null = null;
  let thumbing = $state(false);
  let thumbFocused: ((mounted: boolean) => void) | null = null;
  let thumbStatus: MountStatus | null = null;

  const mountedAlone = (row: ComponentRow) =>
    new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => resolve(false), THUMB_MOUNT_WAIT_MS);
      thumbFocused = (mounted) => (clearTimeout(timer), resolve(mounted));
      bridge.focus(componentFocus(row).source, true, 0, true);
    });

  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  async function statusOfThumb(): Promise<MountStatus | null> {
    for (let waited = 0; waited < THUMB_STATUS_WAIT_MS && !thumbStatus; waited += THUMB_POLL_MS) {
      await pause(THUMB_POLL_MS);
    }

    return thumbStatus;
  }

  async function shootComponent(row: ComponentRow, variant: Variant | null): Promise<Shot> {
    thumbing = true;
    thumbStatus = null;
    bridge.useFocus(true);
    const mountedOk = await mountedAlone(row);
    const status = mountedOk ? await statusOfThumb() : null;
    const found = status ? differentFrom(variantsOf(controlsOf(status.controls, status.props)).variants ?? [], status.props) : [];
    variant && status && bridge.mountProps({ ...status.props, ...variant.props }, null);
    await pause(THUMB_SETTLE_MS);
    const png = mountedOk ? await bridge.capture(null, 0, { selector: COMPONENT_ROOT, fit: THUMB_FIT }) : null;
    thumbFocused = null;
    bridge.focus(null);
    bridge.useFocus(false);
    thumbing = false;

    return { png: png ? `${PNG_DATA_URL}${png}` : null, variants: found };
  }

  const savedPreview = (row: ComponentRow, entry: Saved): Parameters<typeof toHost>[0] =>
    'variant' in entry ? { kind: ToHost.ComponentPreviewSave, file: row.file, png: entry.png, label: entry.variant.label } : { kind: ToHost.ComponentPreviewSave, file: row.file, png: entry.png, variants: entry.variants };

  const shots = componentPreviews({ shoot: shootComponent, save: (row, entry) => toHost(savedPreview(row, entry)), paused: () => focus !== null || (row.centre !== Centre.DesignSystem && !(chatLayout && add.open)) });

  $effect(() => {
    focus;
    row.centre;
    shots.resume();
  });

  function openComponent(row: ComponentRow, props?: Record<string, PropValue>) {
    enterFocus(componentFocus(row, props));
  }

  function chooseExample(pattern: string, path: string) {
    chosenExamples = { ...chosenExamples, [pattern]: path };
    savePrefs();
  }

  function openPicked(path: string) {
    if (shown === ViewKind.PagesCanvas && pageBar) {
      chooseExample(pageBar.row.route, path);
      return;
    }
    goTyped(path);
  }

  function typedExample(pattern: string, path: string) {
    manual = addExample(manual, pattern, path);
    savePrefs();
  }

  const showLivePage = () => {
    chatLayout && pageInTab(routeOf(lastPath, url));
    showView(ViewKind.Editor);
  };

  async function recordFlow() {
    showLivePage();
    setMode(Mode.Navigate);
    await liveReady();
    flows.start(routeOf(lastPath, url), { w: pageBox.width, h: pageBox.height });
  }

  async function branchFrom(slug: string, step: number) {
    const refusal = flows.refusal(slug, step);
    if (refusal) {
      showToast(refusal);

      return;
    }
    showLivePage();
    setMode(Mode.Navigate);
    await liveReady();
    const failed = await flows.branch(slug, step);
    if (failed) {
      showToast(failed);
      pickSwitch(SwitchMode.Flows);
    }
  }

  function saveFlowAs(name: string) {
    const slug = uniqueSlug(name, flows.state.flows.map((f) => f.flow.slug));
    if (flows.save(name)) {
      chatLayout ? void openWork(SideTab.Map, null) : pickSwitch(SwitchMode.Flows);
      landing = { kind: FocusKind.Flow, slug };
    }
  }

  $effect(() => {
    if (shown === ViewKind.PagesCanvas) {
      toHost({ kind: ToHost.FlowsShow });
    }
  });

  let flowsHintDismissed = $state(false);
  let starAllowed = $state(false);
  let starDone = $state(false);
  let starEdited = $state(false);
  const starShown = $derived(starVisible({ allowed: starAllowed, done: starDone, edited: starEdited }));

  $effect(() => {
    starShown && toHost({ kind: ToHost.Usage, event: WebviewUsage.StarPromptShown });
  });

  function closeStar(clicked: boolean) {
    starDone = true;
    clicked && (toHost({ kind: ToHost.Usage, event: WebviewUsage.StarPromptClicked }), external.link(STAR_URL));
    savePrefs();
  }
  let landing = $state<FlowsFocus | null>(null);

  let selectionBar = $state<{ top: number; height: number } | null>(null);

  $effect(() => {
    void picked?.rect;
    void fit.scale;
    void tick().then(() => {
      const tag = stageEl?.querySelector('.outline.picked .tags');
      const layer = tag?.closest('.overlay');
      if (!tag || !layer) {
        selectionBar = null;
        return;
      }
      const bar = tag.getBoundingClientRect();
      const host = layer.getBoundingClientRect();
      selectionBar = { top: bar.top - host.top, height: bar.height };
    });
  });

  const TALK_LABEL_CHARS = 40;

  const pillAt = $derived(
    picked && !lostSlots[Slot.Selected] && !editing && !drag?.active && !dragging && !(viewing === View.Focus && showGrid) && !hides(Part.Agent)
      ? pillPlace({ x: picked.rect.x * fit.scale, y: picked.rect.y * fit.scale, width: picked.rect.width * fit.scale, height: picked.rect.height * fit.scale }, { w: fit.width * fit.scale, h: fit.height * fit.scale }, selectionBar ?? undefined)
      : null
  );

  function askAgentToFix(prompt: string) {
    toChat((store) => aiRun(prompt, [], null, store));
  }

  async function askAgentAboutSelection(spoken?: string) {
    if (!picked) {
      return;
    }
    const text = several ? await agentText() : askAgentContext(picked, agentView(), scope);
    const shot = await shoot(true);
    toChat((store) => aiRun(spoken ?? '', shot ? [{ name: ASK_SHOT_NAME, data: shot }] : [], text, store, spoken ? RunMode.Send : RunMode.Draft));
  }

  function askOpenChat(text: string, context: string | null): boolean {
    if (askTargetOf(chatNow.open) !== AskTarget.Chat) {
      return false;
    }
    toChat((store) => aiRun(text, [], context, store));

    return true;
  }

  function askAiAbout(prompt: string) {
    toChat((store) => aiDraft(prompt, store));
  }

  let beforeFlows: { leftClosed: boolean } | null = null;

  $effect(() => {
    const on = beside;
    untrack(() => {
      if (on) {
        beforeFlows ??= { leftClosed };
        leftClosed = false;
        return;
      }
      if (beforeFlows) {
        ({ leftClosed } = beforeFlows);
        beforeFlows = null;
      }
    });
  });

  let pendingPath: PathStep[] | null = null;

  let pendingState: PageStateChoice | null = null;

  function act(problem: Problem, action: ProblemAction) {
    const run: Record<ProblemAction, () => void> = {
      [ProblemAction.Agent]: () => askAboutProblem(problem),
      [ProblemAction.Text]: () => applyCopy(problem),
      [ProblemAction.Link]: () => problem.drift && toHost({ kind: ToHost.DriftLink, ...problem.drift }),
      [ProblemAction.Ignore]: () => ignore(problem),
      [ProblemAction.Restore]: () => restoreProblem(problem)
    };
    run[action]();
  }

  function ignore(problem: Problem) {
    if (problem.drift) {
      toHost({ kind: ToHost.DriftExcept, ...problem.drift });
      return;
    }
    if (problem.button) {
      toHost({ kind: ToHost.ButtonExcept, at: { file: problem.button.file, line: problem.button.line, col: problem.button.col } });
      return;
    }
    toHost({ kind: ToHost.IgnoreProblems, op: IgnoreOp.Add, entries: [ignoredEntry(problem)] });
  }

  function restoreProblem(problem: Problem) {
    if (problem.drift) {
      toHost({ kind: ToHost.DriftRestore, ...problem.drift });
      return;
    }
    toHost({ kind: ToHost.IgnoreProblems, op: IgnoreOp.Restore, entries: [ignoredEntry(problem)] });
  }

  function applyCopy(problem: Problem) {
    const found = problem.copy;
    if (!found?.fixed) {
      return;
    }
    toHost({ kind: ToHost.Edit, ask: { ...handoff(null), at: found.at, prop: LiveProp.Text, value: found.fixed, was: found.was, locale: localeAsk(Origin.Page) } });
  }

  function askAboutProblem(problem: Problem) {
    if (problem.origin === ProblemOrigin.Persona && problem.note) {
      askAgentToFix(fixNotePrompt(problem.note, fileOfRoute(problem.note.route)));
      return;
    }
    if (problem.origin === ProblemOrigin.Copy && problem.copy) {
      askAgentToFix(copyFixPrompt(problem.copy, shownRoute));
      return;
    }
    if (problem.origin === ProblemOrigin.Drift) {
      askAgentToFix(driftFixPrompt(problem, shownRoute, hubPage?.file ?? null));
      return;
    }
    if (problem.origin === ProblemOrigin.Design) {
      askAgentToFix(designFixPrompt(problem, shownRoute, hubPage?.file ?? null));
      return;
    }
    problem.issue && askAgentToFix(fixPrompt(hubProblems ?? { route: shownRoute, path: shownRoute, issues: [problem.issue], count: 1, worst: problem.issue.severity, checked: true, changed: false }, hubPage?.file ?? null, problem.issue));
  }

  const matchesOf = selectorReads({ find: (selector, index) => bridge.find(selector, index), rest: calm.rest });

  async function sourcesOf(selectors: string[]): Promise<Record<string, string>> {
    const found = await Promise.all(selectors.map(async (selector) => [selector, (await matchesOf(selector))[0]?.source] as const));

    return Object.fromEntries(found.filter(([, source]) => source));
  }

  async function resolveSelectors(wanted: { selector: string; snippet?: string }[]) {
    const found: Resolved = {};
    for (const { selector, snippet } of wanted) {
      const key = resolveKey(selector, snippet);
      if (key in found) {
        continue;
      }
      const matches = await matchesOf(selector);
      found[key] = snippet === undefined ? everyMatch(matches) : narrowTo(matches, snippet);
    }
    designResolved = { ...designResolved, ...found };
  }

  function designFound(m: { scope: AuditScope; state: AuditState; findings: DesignFinding[]; score?: DesignScore; notice?: string; by?: string; route?: string }) {
    designState = m.state;
    designRunning = false;
    if (m.scope === AuditScope.Source) {
      designSource = m.findings;
      return;
    }
    designBrowser = { route: m.route ?? shownRoute, findings: m.findings };
    designBy = m.by ?? null;
    designScore = m.score ?? null;
    designNotice = m.notice ?? null;
    void resolveSelectors(m.findings.flatMap((one) => (one.selector ? [{ selector: one.selector, snippet: one.snippet }] : [])));
  }

  $effect(() => {
    shownRoute;
    const wanted = [...selectorsOf(drift), ...selectorsOf(textDrift), ...selectorsOf(scaleDrift)];
    if (!bridged || wanted.length === 0) {
      return;
    }
    untrack(() => void resolveSelectors(wanted.map((selector) => ({ selector }))));
  });

  function auditDesign() {
    designRunning = true;
    toHost({ kind: ToHost.DesignAudit, scope: AuditScope.Browser, url: url ? pageUrlOf(shownRoute, url) : undefined });
  }

  $effect(() => {
    filesChanged;
    if (!bridged) {
      return;
    }
    const audit = setTimeout(() => toHost({ kind: ToHost.DesignAudit, scope: AuditScope.Source }), DESIGN_SCAN_DEBOUNCE_MS);
    const read = filesChanged || !designAsked ? setTimeout(readDesign, DESIGN_READ_DEBOUNCE_MS) : undefined;

    return () => (clearTimeout(audit), clearTimeout(read));
  });

  $effect(() => {
    picked?.source.file;
    picked?.source.line;
    untrack(() => {
      elementTab = wantIssues ? ElementTab.Issues : elementTab === ElementTab.Changes ? ElementTab.Changes : ElementTab.Style;
      wantIssues = false;
    });
  });


  const HUB_OPEN: Record<HubSection, () => void> = {
    [HubSection.Flow]: () => (pickSwitch(SwitchMode.Flows), (landing = { kind: FocusKind.Card, key: `${hubFacts.route}::${Size.Desktop}` })),
    [HubSection.Checks]: () => ((checksOpen = true), toHost({ kind: ToHost.AuditPaths })),
    [HubSection.Content]: () => (pickSwitch(SwitchMode.Cms), (cmsAt = { kind: CollectionKind.Pages, route: hubFacts.route })),
    [HubSection.Changes]: openChanges
  };

  function openChanges() {
    if (chatLayout) {
      void openWork(SideTab.Changes, null);
      return;
    }
    barClosed = false;
    elementTab = ElementTab.Changes;
    savePrefs();
  }

  function openBranches() {
    openChanges();
    changesPanel = true;
  }

  const openHub = (section: HubSection) => HUB_OPEN[section]();

  function openIssue(page: PageProblems, issue: Issue) {
    siteChecks.seen(page.route);
    openFromCanvas(openOfIssue(page, issue));
  }

  function openFromCanvas(target: CanvasOpen) {
    const state = target.state ?? PageStateChoice.Default;
    const staged = state !== PageStateChoice.Default;
    pageFocus = staged ? null : target.route;
    showView(staged ? ViewKind.Editor : ViewKind.PagesCanvas);
    target.select && selectText(target.select, (source) => (pendingSelect = source));
    pickSize(target.size);
    if (!staged) {
      pickedCard = null;
      visited(target.route);
      void tick().then(() => pageFrame()?.getAttribute('data-ready') === 'true' && selectPending());
      return;
    }
    pendingPath = target.path ?? null;
    pageState = state;
    if (wayOf(state) === Way.Visit) {
      routeBeforeVisit = target.route;
      go(NOT_FOUND_ROUTE);
      return;
    }
    pendingState = state;
    go(target.route);
  }

  function openFromComponentsCanvas(row: ComponentRow) {
    openComponent(row);
  }

  function openMade(target: OpenTarget) {
    if (target.route) {
      pickSwitch(SwitchMode.Design);
      openFromCanvas({ route: target.route, size });
      return;
    }
    pickSwitch(SwitchMode.Boards);
    openBoard(target.board!);
  }

  function openPage(path: string) {
    exitFocus();
    if (PAGE_MODES.has(editorMode) && flowsPages.some((page) => page.route === path)) {
      openFromCanvas({ route: path, size });
      return;
    }
    go(path);
  }

  function mountLive(node: HTMLIFrameElement) {
    untrack(() => {
      frameGeneration = previewGeneration;
      bridged = false;
      pageLoaded = false;
      node.src = pageUrlOf(speak(pendingGo ?? route), url);
      pendingGo = null;
    });
  }

  const liveReady = () => (liveFrame && bridged ? Promise.resolve() : new Promise<void>((resolve) => liveWaiters.push(resolve)));

  function goOnCanvas(path: string, arrival = Arrival.Followed) {
    const unlocalised = withoutLocale(path, localeCodes);
    const dynamic = pageBarOf(listedPages, unlocalised);
    const target = canvasTarget(dynamic?.row.route ?? flowsPages.find((page) => page.route === unlocalised)?.route ?? null, unlocalised, arrival);
    if (target === null) {
      return;
    }
    dynamic && chooseExample(target, unlocalised);
    pageFocus = target;
    pickedCard = null;
  }

  function reloadPage() {
    if (canvasShown !== null || !frameUp) {
      flowsCanvas?.refreshAll();
      reloadFramesOf(route);
      return;
    }
    go(route);
  }

  function go(path: string | null, arrival = Arrival.Followed) {
    if (path === null || !url) {
      return;
    }
    if (canvasShown !== null || !frameUp) {
      goOnCanvas(path, arrival);
      return;
    }
    bridge.leave();
    bridged = false;
    pageLoaded = false;
    server = ServerState.Reloading;
    pendingGo = path;
    if (liveFrame) {
      liveFrame.src = pageUrlOf(path, url);
    }
  }

  $effect(() => {
    pickedAt;
    changes.length;
    const current = untrack(() => picked);
    const at = pickedAt;
    translation = null;
    format = null;
    formatHint = null;
    if (!current || !isContentTag(current.tag)) {
      return;
    }
    void probe(sourceText(current.source), current.instances, current.rendered).then((found) => {
      translation = pickedAt === at ? (found.translation ?? null) : translation;
      format = pickedAt === at ? (found.format ?? null) : format;
      formatHint = pickedAt === at ? (found.formatHint ?? null) : formatHint;
    });
  });

  $effect(() => {
    hoverAt;
    changes.length;
    const current = untrack(() => hover);
    const at = hoverAt;
    hoverTranslation = null;
    if (!current || !isContentTag(current.tag) || at === pickedAt) {
      return;
    }
    void probe(sourceText(current.source), current.instances, current.rendered).then((found) => {
      hoverTranslation = hoverAt === at ? (found.translation ?? null) : hoverTranslation;
    });
  });

  const pickedAt = $derived(picked ? `${sourceText(picked.source)}#${picked.instanceIndex}` : null);
  const hoverAt = $derived(hover ? `${sourceText(hover.source)}#${hover.instanceIndex}` : null);
  $effect(() => {
    if (bridged) {
      bridge.track(Slot.Selected, pickedAt === null ? null : untrack(() => picked!.source), untrack(() => picked?.instanceIndex));
    }
  });
  $effect(() => {
    pickedAt;
    toHost({ kind: ToHost.Selected, at: untrack(() => picked?.source) ?? null });
  });
  $effect(() => {
    if (bridged) {
      bridge.track(Slot.Hovered, hoverAt === null ? null : untrack(() => hover!.source), untrack(() => hover?.instanceIndex));
    }
  });

  $effect(() => {
    pickedAt;
    untrack(() => {
      if (elementState !== ElementState.Default) {
        elementState = ElementState.Default;
        baseline = null;
        bridge.force(null, ElementState.Default);
      }
    });
  });

  async function chooseState(next: ElementState) {
    if (!picked || next === elementState) {
      return;
    }
    toHost({ kind: ToHost.Usage, event: WebviewUsage.StateSwitch, dims: { state: next } });
    baseline = elementState === ElementState.Default ? { ...picked.styles } : baseline;
    elementState = next;
    bridge.force(picked.source, next);
    baseline = next === ElementState.Default ? null : baseline;
    picked = (await bridge.again(picked.source, picked.instanceIndex)) ?? picked;
  }

  function showTheme() {
    const plain = $state.snapshot(themes);
    bridge.theme(allWaysOf(plain), userScheme === null ? appliesOf(plain, themeName) : schemeAppliesOf(plain, userScheme));
    bridge.canvas(canvasSchemeOf(userScheme), transparentCanvas, canvasSurface());
  }

  let userScheme = $state<Scheme | null>(null);
  let transparentCanvas = $state(false);
  let zoomNow = $state(REAL_SIZE);
  const darkThemeName = $derived(themeOfScheme(themes, Scheme.Dark));
  const extraChosen = $derived(extraThemesOf(themes).some((theme) => theme.name === themeName));
  const shownScheme = $derived(shownSchemeOf(themes, userScheme, themeName));

  function switchScheme(next: Scheme) {
    userScheme = next;
    savePrefs();
    const name = themeOfScheme(themes, next);
    if (darkThemeName && name) {
      chooseTheme(name);
      return;
    }
    showTheme();
  }

  const MOVE_QUIET_MS = 200;
  let moving = $state(false);
  let movingTimer: ReturnType<typeof setTimeout> | undefined;

  function moved() {
    moving = true;
    clearTimeout(movingTimer);
    movingTimer = setTimeout(() => (moving = false), MOVE_QUIET_MS);
  }

  function wheelOnFocus(e: WheelEvent) {
    moved();
    if (viewing === View.Focus && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      bridge.zoom({ mode: 'by', value: wheelFactor(e.deltaY) });
      return;
    }
    bridge.scroll(e.deltaX / fit.scale, e.deltaY / fit.scale);
  }

  function chooseExtra(name: string) {
    userScheme = null;
    chooseTheme(name);
  }

  function chooseTheme(name: string) {
    themeName = name;
    savePrefs();
    showTheme();
    refresh();
  }

  $effect(() => {
    selectionId;
    if (bridged) {
      untrack(hydrateOthers);
    }
  });

  function refresh(): Promise<void> {
    if (several) {
      hydrateOthers();
    }
    if (!picked) {
      return Promise.resolve();
    }

    const asked = picked;

    return bridge.again(asked.source, asked.instanceIndex).then((p) => void (p && picked === asked && (picked = p)));
  }

  $effect(() => {
    if (!filesChanged) {
      return;
    }

    return afterReload(() => editing || dragging !== null || refresh());
  });

  let rereading = $state(false);
  let rereadTimer: ReturnType<typeof setTimeout> | undefined;
  const REREAD_LIMIT_MS = 2000;

  function staleUntilReread() {
    rereading = true;
    clearTimeout(rereadTimer);
    rereadTimer = setTimeout(() => (rereading = false), REREAD_LIMIT_MS);
  }

  function reread() {
    clearTimeout(rereadTimer);
    rereading = false;
  }

  let sectionsClosed = $state<string[]>([]);
  const toggleSection = (key: string) => ((sectionsClosed = toggled(sectionsClosed, key)), savePrefs());

  let mountSeed: Record<string, unknown> = {};

  function showChosenProps() {
    const row = focus && projectComponents.find((candidate) => keyOfComponent(candidate) === keyOfFocus(focus!));
    if (row && mount) {
      mount = { ...mount, values: componentProps.focusValuesOf(row, mountSeed) };
      sendProps();
    }
  }

  const focusRow = $derived(focus ? projectComponents.find((candidate) => keyOfComponent(candidate) === keyOfFocus(focus!)) : undefined);

  const componentProps = new ExampleProps(() => (savePrefs(), showChosenProps()));

  let flowsCacheOf: string | null = null;

  function askFlowsCache(name = project) {
    if (flowsCacheOf !== name) {
      flowsCacheOf = name;
      toHost({ kind: ToHost.FlowsCacheShow });
    }
  }

  function saveFlowsView(state: FlowsViewState) {
    flowsView = { ...state, externals: flowsView.externals, runs: flowsView.runs };
    savePrefs();
  }

  const hostedUrls = $derived(hostedOrigins(flows.state.flows.map((f) => f.flow), hostedHosts));
  const hostedPending = $derived(hostedUrls.some((url) => !externalOrigins.some((one) => one.origin === url)));
  let externalsSent = '[]';

  function syncExternals() {
    const urls = [...new Set([...flowsView.externals, ...hostedUrls])];
    const mark = JSON.stringify(urls);
    if (mark !== externalsSent) {
      externalsSent = mark;
      toHost({ kind: ToHost.Externals, urls });
    }
  }

  $effect(() => {
    hostedUrls;
    untrack(syncExternals);
  });

  function setExternals(urls: string[]) {
    flowsView = { ...flowsView, externals: urls };
    savePrefs();
    syncExternals();
  }

  const addExternal = (url: string) => setExternals([...new Set([...flowsView.externals, url])]);

  function landOnExternal(url: string) {
    const target = externalRoute(url);
    if (target) {
      landing = { kind: FocusKind.Card, key: `${target}::${Size.Desktop}` };
    }
  }

  const removeExternal = (url: string) => setExternals(flowsView.externals.filter((one) => one !== url));

  function openExternal(url: string) {
    const target = externalRoute(url);
    if (target) {
      openPage(target);
    }
  }

  let prefsSent = '';

  function saveKept() {
    savePrefs();
    workKept.changed();
  }

  function savePrefs() {
    const scene = !sceneRestored || (hasHome && !sceneOldKept) ? {} : { chatWindows: wins.saved(), chatPanels: prefsHeard ? $state.snapshot(chatPanels.layout) : undefined };
    const prefs = { boardsAt: boardsAtNow(), proactive: ledger, size, custom, barClosed, ...scene, agentUnread: $state.snapshot(agentFocus.unread), starPromptDone: starDone, flowsHintDismissed, flowsView: $state.snapshot(flowsView), route, barWidth, leftWidth, leftClosed, cmsLeftClosed, cmsPreview: $state.snapshot(previewChoice), examples: $state.snapshot(manual), chosenExamples: $state.snapshot(chosenExamples), components: componentProps.saved(), sectionsClosed, problemSources: sourcesShown, problemsHidden: badgeVisibility === BadgeVisibility.Hidden, editorMode, layers: layerFlags.saved(), componentFoldersClosed, pageFolders, commentsSeenAt: commentsSeenAt ?? undefined, session: lastSession(), ...prefsOf(pageView.mode, pageView.device, pageView.custom), ...heightPrefs(pageView.height, heightAnswered) };
    const text = JSON.stringify(prefs);
    if (text === prefsSent) {
      return;
    }
    prefsSent = text;
    toHost({ kind: ToHost.Prefs, prefs });
  }

  $effect(() => {
    const saved = [pageView.mode, pageView.device, pageView.custom, pageView.height];
    untrack(() => prefsHeard && saved.length > 0 && savePrefs());
  });

  function yieldToPanels(saved: Panels | null) {
    const beside = new Set(saved?.panels.map((panel) => panel.chat));
    if (!chatLayout || phone || !leadStore.chat || !beside.has(leadStore.chat)) {
      return;
    }
    const next = mainInstead(ai.chats, beside, workLoaded?.chat);
    if (!next) {
      return;
    }
    Object.assign(leadStore, { chat: next.id, items: [] });
    openIn(leadStore, toHost, next.id);
  }

  function restore(prefs: Prefs | null, boardsMode: BoardRestore = BoardRestore.Replace) {
    prefsHeard = true;
    if (!sceneRestored) {
      const scene = sceneOf(workLoaded, prefs);
      yieldToPanels(scene.panels);
      chatPanels.restore(scene.panels ?? undefined, saveKept);
      wins.restoreFrom(scene.wins ?? undefined);
      sceneRestored = true;
      if (hasHome && scene.moved) {
        sceneOldKept = true;
        sceneWritten = false;
        writeScene();
      }
    } else {
      chatPanels.restore(chatPanels.layout, saveKept);
    }
    if (!prefs) {
      return;
    }
    ledger = ledgerOf(prefs.proactive, ledger);
    savedPrefs = true;
    pageView.mode = modeFromPrefs(prefs);
    pageView.device = singleOf(prefs);
    pageView.custom = customOf(prefs);
    pageView.height = heightChoiceOf(prefs);
    heightAnswered = heightNoticeDone(prefs);
    size = savedSize(prefs.size);
    custom = prefs.custom;
    barClosed = prefs.barClosed;
    agentFocus.unread = savedUnread(prefs.agentUnread);
    flowsHintDismissed = prefs.flowsHintDismissed ?? false;
    starDone = prefs.starPromptDone ?? false;
    flowsView = parseFlowsView(prefs.flowsView);
    swarmDock.restore(flowsView.runs);
    flowsView.externals.length > 0 && syncExternals();
    route = prefs.route ?? route;
    barWidth = prefs.barWidth ?? barWidth;
    leftWidth = prefs.leftWidth ?? leftWidth;
    leftClosed = prefs.leftClosed ?? leftClosed;
    cmsLeftClosed = prefs.cmsLeftClosed ?? cmsLeftClosed;
    previewChoice = prefs.cmsPreview ?? previewChoice;
    manual = prefs.examples ?? manual;
    chosenExamples = prefs.chosenExamples ?? chosenExamples;
    sectionsClosed = prefs.sectionsClosed ?? sectionsClosed;
    sourcesShown = (prefs.problemSources ?? sourcesShown) as ProblemOrigin[];
    badgeVisibility = prefs.problemsHidden ? BadgeVisibility.Hidden : BadgeVisibility.Shown;
    const resumed = parseBoardsAt(prefs.boardsAt);
    const savedMode = seed.saved ? seed.place : savedPlace(editorModeOf(prefs.editorMode), resumed.open);
    const savedBoard = seed.saved ? seed.board : resumed.open;
    const nextBoards = PAGE_MODES.has(savedMode) ? { ...resumed, open: savedBoard } : { ...resumed, open: null };
    restoreBoardsAt(boardsAfterRestore(nextBoards, boardsAtNow(), boardsMode));
    editorMode = modePicked ? editorMode : savedMode;
    opensOnFlows = !modePicked && PAGE_MODES.has(editorMode);
    if (opensOnFlows) {
      canvasShown = CanvasKind.Pages;
      pageFocus ??= landingOfPick(switchOf(editorMode), null, shownRoute);
      toHost({ kind: ToHost.Routes });
    } else if (!modePicked) {
      canvasShown = null;
    }
    tab = DEFAULT_TAB;
    editorMode === EditorMode.Cms && (toHost({ kind: ToHost.Content }), toHost({ kind: ToHost.Data }), toHost({ kind: ToHost.CollectionsList }), toHost({ kind: ToHost.FormMessages }));
    editorMode === EditorMode.Data && loadData();
    componentProps.load(prefs.components);
    componentFoldersClosed = prefs.componentFoldersClosed ?? componentFoldersClosed;
    reopen(lastSessionOf(prefs.session));
    pageFolders = prefs.pageFolders ?? pageFolders;
    commentsSeenAt = prefs.commentsSeenAt ?? commentsSeenAt;
    for (const [r, flags] of Object.entries((prefs.layers ?? {}) as SavedLayers)) {
      flags.hidden.forEach((k) => layerFlags.toggle('hidden', r, k));
      flags.locked.forEach((k) => layerFlags.toggle('locked', r, k));
    }
    flagTick++;
  }

  const showChat = (chat: string) => {
    const shown = chatLayout ? leadStore : ai;
    if (openChats.bring(chat, chatLayout ? (leadStore.chat ?? null) : null)) {
      return;
    }
    if (!chatLayout) {
      openAgents();
    }
    const request = claimChat(shown);
    watchedOpens.add(request);
    toHost({ kind: ToHost.AiOpen, chat, request });
  };
  let cameFrom = $state<string | null>(null);
  let fromAgent = $state(false);

  $effect(() => {
    const row = ai.chats.find((each) => each.id === cameFrom);
    const def = roster.defs.find((each) => each.slug === (row?.slug ?? QUICK_ASK_SLUG));
    if (!row || !def) {
      return;
    }
    untrack(() => {
      cameFrom = null;
      fromAgent = true;
      agentFocus.slug = def.slug;
      wins.openChat(def, row.id);
    });
  });

  $effect(() => {
    if (!wantedChat || !chatLayout || !chatReady) {
      return;
    }
    const chat = wantedChat;
    wantedChat = null;
    showChat(chat);
  });

  $effect(() => {
    if (!wantedAdd || !chatReady || !sceneRestored || !mainColumn) {
      return;
    }
    const chat = wantedAdd;
    wantedAdd = null;
    untrack(() => mainColumn!.addChat(chat));
  });

  const BACKGROUND_OPENERS: Record<Destination, (item: BackgroundItem) => void> = {
    [Destination.Chat]: (item) => item.chat && showChat(item.chat),
    [Destination.Routines]: () => openMenuPage(LogoPage.Routines)
  };
  backgroundPorts.send = (message) => toHost(message);
  backgroundPorts.show = (item) => BACKGROUND_OPENERS[BACKGROUND_KINDS[item.kind].open](item);
  const pageAlerts = browserAlerts(showChat, alertPortrait(() => ai.chats), desktopBridge());

  const fileAsks = fileAsker(toHost);
  type HeardElsewhere = ToView.Swipes | ToView.SwipesOutcome | ToView.SwipesChange | ToView.FilesFound | ToView.MessageRefused | ToView.ProposalPicture | ToView.ProposalParts | ToView.PhoneFileData | ToView.Show | ToView.GitRefs | ToView.GitRefCard | ToView.GitRefSee | ToView.ViewEdited | ToView.ViewVersionList;

  type AppSaid = Extract<ViewMessage, { kind: ToView.App }>;
  let appHeard: AppSaid | null = null;
  $effect(() => {
    void project;
    toHost({ kind: ToHost.FeegoFaceGet });
  });
  function restoreAsked(m: AppSaid) {
    const opened = firstRestore(project, boards.open);
    opened && (modePicked = true);
    restore(m.prefs, opened ?? (modePicked && !replacesProject(project, m.project) ? BoardRestore.Keep : BoardRestore.Replace));
  }

  const openApp = (m: AppSaid) => ((previewGeneration = m.generation ?? 0), (document.title = tabTitle(m.project)), m.startNote && showToast(m.startNote), project !== '' && m.project !== project && (modePicked = true), restoreAsked(m), askFlowsCache(m.project), (route = pageBack() ?? m.route ?? route), (url = m.url), (replacesProject(project, m.project) && ((projectRoutes = []), (projectComponents = []), (componentsListing = Listing.Loading)), m.project !== project && (sessionSnaps.clear(), (layers = []), enterProject(m.project), TREE_RETRY_MS.forEach((wait) => setTimeout(() => bridge.tree(), wait)))), (project = m.project), (styling = m.styling), (breakpoints = m.breakpoints), (scales = m.scales), (tabRow = m.tabRow ?? TabRow.Shown), (themes = m.themes), (themeName = stillThere(m.themes.map((t) => t.name), themeName)), showTheme(), toHost({ kind: ToHost.PageVariantsList }), toHost({ kind: ToHost.ProposalsList }), toHost({ kind: ToHost.RoutinesList, zone: Intl.DateTimeFormat().resolvedOptions().timeZone }));

  const handlers: { [K in Exclude<ToView, HeardElsewhere>]: (m: Extract<ViewMessage, { kind: K }>) => void } = {
    [ToView.WorkSaved]: () => {
      workFlushed();
      if (!sceneOldKept) {
        return;
      }
      sceneOldKept = false;
      sceneWritten = false;
      savePrefs();
    },
    [ToView.Draft]: (m) => draftKept?.heard(m.text),
    [ToView.App]: (message) => {
      const m = message as AppSaid;
      const paired = framed.length > 0 || paneId !== null;
      if (paired && saysTheSame(appHeard, m)) {
        return;
      }
      const own = paired && project === m.project ? (tabOf(paneId ?? workTab) ?? null) : null;
      const route = own?.kind === SideTab.Page ? routeAfter({ own: own.arg, said: m.route, heard: appHeard?.route }) : m.route;
      appHeard = m;
      openApp({ ...m, route });
      paneId !== null && own?.kind === SideTab.Boards && leadWork(own);
    },
    [ToView.RevertNeeds]: (m) => (revertNeeds = m),
    [ToView.Workspace]: (m) => (setHostedHosts(Object.keys(m.hosts)), (hostedHosts = Object.keys(m.hosts)), (workspaceView = { layout: m.layout, projects: m.projects, current: m.current })),
    [ToView.Apps]: (m) => ((appOffers.apps = m.apps), (appOffers.current = m.current), (appChoices = m.apps.length ? { apps: m.apps, current: m.current } : null)),
    [ToView.History]: (m) => ((changes = m.changes), (canUndo = m.canUndo), (canRedo = m.canRedo)),
    [ToView.Session]: (m) => (sessionView = m.view),
    [ToView.EditDestination]: (m) => (editView = m.view),
    [ToView.EditAsk]: (m) => (editAsk = { id: m.id, confirm: m.confirm }),
    [ToView.DesignHandoff]: (m) => handedOff(m.handoff),
    [ToView.DesignFiles]: (m) => (penFiles = m.files),
    [ToView.DesignAsk]: (m) => (replaceAsk = { id: m.id, replaced: m.replaced }),
    [ToView.Settings]: (m) => {
      settings = m.values;
      chatDetail.level = detailOf(m.values[SettingKey.ChatDetail]);
      facts = m.facts;
      shell === m.shell || (reach = homeReach(m.shell));
      shell = m.shell;
      const preset = (m.values[SettingKey.DefaultSize] === 'full' ? opensOf(m.shell) : m.values[SettingKey.DefaultSize]) as Size;
      if (!savedPrefs && PRESETS.includes(preset)) {
        size = preset;
      }
    },
    [ToView.Server]: (m) => ((trouble = troubleAfter(trouble, m)), (server = m.state), (serverReason = m.reason ?? ''), (serverReach = m.reach ?? ServerReach.Any), (serverInfo = m.info ?? serverInfo)),
    [ToView.KeysSaved]: (m) => {
      keysSaving = false;
      if (!m.ok) {
        keysProblem = m.reason ?? 'The keys could not be saved.';
        return;
      }
      keysProblem = '';
      keysOpen = false;
    },
    [ToView.Logs]: logsHeard,
    [ToView.Checkpoints]: checkpointsHeard,
    [ToView.TitleUpdated]: titleHeard,
    [ToView.CheckpointBack]: backHeard,
    [ToView.ChangeUndone]: undoneHeard,
    [ToView.Presence]: (m) => presenceNow(m),
    [ToView.Reload]: () => reloadAfterRestart(),
    [ToView.PageCreated]: (m) => go(m.route),
    [ToView.PageReady]: (m) => reloadFramesOf(m.route),
    [ToView.PageVariants]: (m) => ((pageVariantView = m.view), (pageVariantRefused = m.refused ?? null)),
    [ToView.Proposals]: (m) => ((proposals = m.proposals), (proposalRefused = m.refused ?? null), (proposalOverview = m.overview ?? null)),
    [ToView.FeegoFace]: (m) => feegoFace.hear(m.look),
    [ToView.Routines]: (m) => ((routineRows = m.routines), (routineProblems = m.problems ?? []), (routineNote = m.note ?? null), backgroundHeard(m)),
    [ToView.Impact]: (m) => (m.id === impactId ? (impact = m.impact) : impact),
    [ToView.Preview]: (m) => heldIn(heldOf(m)),
    [ToView.PropsPreview]: (m) => heldIn(heldOf(m)),
    [ToView.Variants]: variantsHeard,
    [ToView.MotionProps]: motionHeard,
    [ToView.UsageProps]: (m) => {
      if (mount && focus?.source.file === m.component) {
        mount = withUsage($state.snapshot(mount), m);
        sendProps();
      }
    },
    [ToView.BrowserSignIn]: (m) => (reloadWanted(sign, m.sign) && (go(route), (signInAsked = false)), (sign = flowMapView.sign = m.sign)),
    [ToView.Status]: (m) => {
      problem = { text: m.text };
      m.text === HOST_WAIT_NOTICE && waitForHost();
    },
    [ToView.RemoteWrite]: (m) => ((remoteWrite = { path: m.path, agent: m.agent }), (remoteMarks = [...remoteMarks, { worker: Doer.Agent, name: m.agent, what: 'editing', file: m.path, at: Date.now() }].slice(-WORK_LOG_CAP))),
    [ToView.Design]: (m) => (design = m.items),
    [ToView.Ignored]: (m) => (ignoredEntries = m.entries),
    [ToView.Drift]: (m) => (drift = { styles: m.styles, excepted: m.excepted }),
    [ToView.Typography]: (m) => (typography = m.rows),
    [ToView.TextDrift]: (m) => (textDrift = { styles: m.styles, excepted: m.excepted, repeated: m.repeated }),
    [ToView.ScaleDrift]: (m) => (scaleDrift = { styles: m.styles, excepted: m.excepted }),
    [ToView.Buttons]: (m) => (buttons = m.report),
    [ToView.Figma]: (m) => (figma = m.view),
    [ToView.Designs]: (m) => heardDesigns(m.answer),
    [ToView.Penpot]: (m) => (penpot = m.view),
    [ToView.ConnectedApps]: (m) => (connectors.view = m.view),
    [ToView.Edited]: (m) => {
      const unsavedText = textPending;
      textPending = null;
      unanswered.answered();
      if (!m.ok) {
        visualCapture.refused();
        reloadAfterCell = false;
        const restore: Record<Restore, () => void> = {
          [Restore.Text]: () => bridge.restoreText(unsavedText!),
          [Restore.Page]: reloadPreview
        };
        const how = restoreFor(unsavedText);
        restore[how]();
        problem = { text: refusalText(how, m.reason), at: phone ? undefined : m.at, fades: true };
        saved = null;
        return;
      }
      problem = null;
      remoteWrite = null;
      if (m.unchanged) {
        return;
      }
      if (reloadAfterCell) {
        reloadAfterCell = false;
        reloadPreview();
      }
      const follow = afterSave;
      afterSave = null;
      follow?.();
      savedEdits += m.fromHistory ? 0 : 1;
      starEdited = starEdited || !m.fromHistory;
      saved = m.saved ?? null;
      clearTimeout(savedTimer);
      savedTimer = saved ? setTimeout(() => (saved = null), SAVED_NOTE_MS) : undefined;
      warning = m.note ?? '';
      injected = null;
      if (m.inject) {
        injectWritten(m.inject);
      }
      if (m.note) {
        showToast(m.note);
      }
      if (m.fromHistory) {
        bridge.clearAll();
      }
      const created = m.select;
      clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        server = bridged ? ServerState.Running : server;
        if (created) {
          select(created, m.selectInstance);
          contentAdded && editorMode === EditorMode.Cms && (contentFocus = sourceText(created));
          contentAdded = false;
        }
        if (picked) {
          bridge.settle(picked.source, writtenState);
        }
        if (m.change !== undefined) {
          void visualCapture.settled(m.change);
        }
      }, SETTLE_MS);
    },
    [ToView.Located]: (m) => {
      if (!placedHere(m.route)) {
        return;
      }
      if (!m.route) {
        return;
      }
      if (canvasShown !== null && pageFocus !== m.route) {
        canvasShown = CanvasKind.Pages;
        goOnCanvas(m.route);
        return;
      }
      if (m.route !== route) {
        go(m.route);
      }
    },
    [ToView.ChangeSpot]: (m) => void showSpot(m.file, m.line),
    [ToView.Patch]: (m) => patchFrame(m),
    [ToView.Undone]: (m) => void showUndone(m),
    [ToView.Plugin]: (m) => plugins.answer(m.id, m.result),
    [ToView.Plugins]: (m) => plugins.sync(m.catalog, m.canInstall),
    [ToView.PluginDryRun]: (m) => plugins.dryRun(m.request, m.manifest, m.code),
    [ToView.Account]: (m) => (account = { state: m.state, email: m.email, userId: m.userId, visitor: m.visitor }),
    [ToView.Teams]: (m) => ((teams = m.teams), (teamsUrl = m.manageUrl)),
    [ToView.Github]: (m) => (github = m.menu),
    [ToView.Profile]: (m) => (profileView = m.profile),
    [ToView.TeamInvited]: (m) => (teamInvited = m.results),
    [ToView.Share]: (m) => (share = m),
    [ToView.Pair]: (m) => (pairing = m),
    [ToView.ClientPreview]: (m) => (clientPreview = m),
    [ToView.CloudState]: (m) => (cloudState = m.state),
    [ToView.Peers]: (m) => (peers = share ? strangersOf(m.peers, HOST_PEER) : m.peers),
    [ToView.Library]: (m) => (libraryItems = m.items),
    [ToView.Routes]: (m) => {
      projectRoutes = m.routes;
      if (opensOnFlows && m.routes.length > 0) {
        opensOnFlows = false;
        canvasShown = CanvasKind.Pages;
        const landing = m.routes.find((r) => r.route === shownRoute)?.route ?? m.routes[0].route;
        pageFocus = landingOfPick(switchOf(editorMode), landing, landing);
      }
    },
    [ToView.Components]: (m) => ((projectComponents = m.components), (componentsListing = Listing.Done), toHost({ kind: ToHost.ComponentPreviews, files: m.components.map((component) => component.file) })),
    [ToView.ComponentPreviews]: (m) => shots.seed(m.previews),
    [ToView.ComponentExamples]: (m) => (projectComponents = withExamples(projectComponents, m)),
    [ToView.FilesChanged]: (m) => (markChanged(), (seenFiles = [...seenFiles, ...m.files.map((file) => ({ file, at: Date.now() }))].slice(-WORK_LOG_CAP)), m.files.some(touchesNav) && toHost({ kind: ToHost.Nav }), m.files.some(touchesViews) && (toHost({ kind: ToHost.Data }), dataOpen && toHost({ kind: ToHost.DataRun, id: dataOpen }), editorMode === EditorMode.Data && (toHost({ kind: ToHost.Dashboards }), dataAt?.kind === DataKind.Dashboard && runDashboard(dataAt.id))), m.files.some(touchesEntries) && (editorMode === EditorMode.Cms || editorMode === EditorMode.Data) && toHost({ kind: ToHost.CollectionsList }), canvasShown !== CanvasKind.Pages && forgetPages(sessionSnaps, m.files), (autoFlows.touch(m.files), flowMapView.changed++, (filesChanged = { files: m.files }))),
    [ToView.FlowMap]: (m) => adoptFlowMap(m.map),
    [ToView.Flows]: (m) => (flows.show(m.flows, m.layout, m.account), (swarmText = m.swarm)),
    [ToView.Externals]: (m) => (setExternalOrigins(m.origins), (externalOrigins = m.origins)),
    [ToView.ExternalOffers]: (m) => (externalOffers = m.offers),
    [ToView.BoardViews]: (m) => adoptViews(m.board, m.entries),
    [ToView.FlowsCacheStale]: (m) => (flowsCacheStale = m.keys),
    [ToView.FlowsCache]: (m) => adoptCache(sessionSnaps, m.entries) > 0 && flowsCacheStamp++,
    [ToView.Comments]: (m) => (cloud = { enabled: m.enabled, comments: m.comments, review: m.review ?? cloud.review, error: m.error ?? '' }),
    [ToView.Welcome]: (m) => heardWelcome(m.welcome),
    [ToView.BoardsReply]: (m) => heardBoards(m.id, m),
    [ToView.BoardsChanged]: () => (markChanged(), boardsChanged()),
    [ToView.BoardOpen]: (m) => showAgentBoard(m.board, m.item),
    [ToView.StarPrompt]: (m) => (starAllowed = m.allowed),
    [ToView.Support]: (m) => (support = m.done),
    [ToView.Agents]: (m) => (agents = m.found),
    [ToView.Visual]: visualHeard,
    [ToView.AiAgents]: aiHeard,
    [ToView.AiCredits]: aiHeard,
    [ToView.Usage]: (m) => (usageReport = { ...usageReport, ...m.report }),
    [ToView.Dictation]: (m) => (liveHeard(m), dictationHeard(m)),
    [ToView.VoiceOffer]: voiceOfferHeard,
    [ToView.VoiceTalk]: voiceTalk.heard,
    [ToView.VoiceTurn]: voiceTalk.heard,
    [ToView.Partial]: liveHeard,
    [ToView.Talk]: talkHeard,
    [ToView.TalkDone]: (m) => sendTalk(m.text),
    [ToView.AgentDefs]: rosterHeard,
    [ToView.AgentsFound]: agentImportHeard,
    [ToView.AgentPoint]: (m) => heardPoint(m.point),
    [ToView.StillThere]: leaseHeard,
    [ToView.CloudWork]: cloudWorkHeard,
    [ToView.AgentStep]: cloudAgentHeard,
    [ToView.AgentPause]: cloudAgentHeard,
    [ToView.AgentPresence]: cloudAgentHeard,
    [ToView.AiState]: aiHeard,
    [ToView.AiEvent]: aiHeard,
    [ToView.AiChange]: aiHeard,
    [ToView.AiQueue]: aiHeard,
    [ToView.AiUpgrade]: aiHeard,
    [ToView.AiPolicy]: aiHeard,
    [ToView.FileRefs]: (m) => fileRefsHeard(m.resolved),
    [ToView.ArtifactData]: (m) => artifactHeard(m.file, m.artifact),
    [ToView.PreviewFresh]: (m) => (previewFresh(m.from, m.path), m.path && toHost({ kind: ToHost.ArtifactGet, file: m.path })),
    [ToView.SkillProposals]: aiHeard,
    [ToView.AgentTools]: aiHeard,
    [ToView.Memory]: aiHeard,
    [ToView.NeverAgain]: aiHeard,
    [ToView.Goals]: aiHeard,
    [ToView.Adapters]: (m) => (adapters = m.rows),
    [ToView.AiChats]: aiHeard,
    [ToView.ImportSessions]: importHeard,
    [ToView.ImportResult]: importHeard,
    [ToView.Approvals]: () => undefined,
    [ToView.Version]: (m) => (version = m.version),
    [ToView.Git]: gitHeard,
    [ToView.SettingsBackups]: settingsHeard,
    [ToView.GitResult]: gitHeard,
    [ToView.GitPr]: gitHeard,
    [ToView.GitBranches]: branchHeard,
    [ToView.GitBranchResult]: branchHeard,
    [ToView.Trees]: treesHeard,
    [ToView.TreeResult]: treesHeard,
    [ToView.TreeReview]: treesHeard,
    [ToView.TreePreview]: treesHeard,
    [ToView.TreeActivity]: treesHeard,
    [ToView.TreePeeked]: treesHeard,
    [ToView.TreeScoped]: treesHeard,
    [ToView.Alert]: (m) => void pageAlerts.show(m.alert),
    [ToView.AlertClear]: (m) => pageAlerts.clear(m.chat),
    [ToView.ShowChat]: (m) => ((firstTurn = true), (fromRequest = true), hides(Part.Agent) ? toHost({ kind: ToHost.ChatReady }) : (chatAsk = m.ask ?? '')),
    [ToView.AiChat]: (m) => {
      const missed = m.request !== undefined && watchedOpens.delete(m.request) && m.chat === null;
      if (missed) {
        showToast(CHAT_GONE);
      }
      chatAlone || aiHeard(m);
    },
    [ToView.AiImagePicked]: aiHeard,
    [ToView.AiImageData]: aiHeard,
    [ToView.AiImageMissing]: aiHeard,
    [ToView.AgentRuns]: aiHeard,
    [ToView.Subagents]: aiHeard,
    [ToView.Awake]: backgroundHeard,
    [ToView.AgentEntered]: (m) => ((worktreeEntered = m.entered), aiHeard(m)),
    [ToView.TreeSwitch]: aiHeard,
    [ToView.SwarmAct]: (m) => swarmLink.pilot.deliver(m.persona, m.action),
    [ToView.Personas]: (m) => personasShared.listed(m.personas, m.unreadable),
    [ToView.Reviews]: (m) => personasShared.noted(m.notes),
    [ToView.DesignFindings]: designFound,
    [ToView.SwarmCmd]: (m) => toHost({ kind: ToHost.SwarmCmdDone, id: m.id, reply: runCmd(swarmDock, m.cmd) }),
    [ToView.AgentAsk]: (m) => void answerAsk(m, { capture: shoot, context: () => (aiContext === null ? null : withImpact(aiContext, impact)), changes: () => changes, file: fileAsks.ask, sources: sourcesOf, canvasShot: (ask) => (isTileAsk(ask) ? canvasShotOf({ world: () => flowsCanvas?.shotWorld() ?? null, draw: drawShot, paint: (keys) => flowsCanvas?.paintLive(keys) ?? Promise.resolve() }, ask) : ask.facts ? boardFacts(boardOf(shotTargetOf(ask.focus).board), shotTargetOf(ask.focus).item, (id) => frameShotUrl(shotTargetOf(ask.focus).board, id)) : boardShot(boardOf(shotTargetOf(ask.focus).board), shotTargetOf(ask.focus).item, frameShotOf, viewNoteOf)), replayFlow: flows.replayWhenFree }).then(toHost),
    [ToView.AgentFile]: (m) => fileAsks.answer(m),
    [ToView.SkillHint]: (m) => (skillHint = m.command),
    [ToView.TelemetryNotice]: (m) => (telemetryNotice = m.text),
    [ToView.Carry]: (m) => (carry = m.view),
    [ToView.CloudNewer]: (m) => (cloudNewer = m.view),
    [ToView.Notices]: (m) => (notices = { notices: m.notices, updateHow: m.updateHow }),
    [ToView.ExternalShot]: (m) => externalShots.answer(m.id, m.shot),
    [ToView.IconResults]: (m) => iconsFound({ id: m.id, library: m.library, hits: m.hits, error: m.error ?? '' }),
    [ToView.IconPreview]: (m) => iconDrawn(m.name, m.svg),
    [ToView.ImageSaved]: (m) => (imageSaved.url = m.url),
    [ToView.ProjectImages]: (m) => ((projectImages = m.urls), (projectPreviews = m.previews)),
    [ToView.Classes]: (m) => (classesState.view = m.view),
    [ToView.ContentState]: (m) => (contentState = m.state),
    [ToView.DataList]: (m) => takeViews(m.views),
    [ToView.Collections]: (m) => ((collectionSets = m.collections), (collectionsListed = true), mdEntries.listed(m.collections)),
    [ToView.EntryReply]: (m) => mdEntries.answered(m.id, m),
    [ToView.DataResult]: (m) => ((dataResults = { ...dataResults, [m.result.id]: m.result }), (dataBusy = false)),
    [ToView.DashboardList]: (m) => (dashboards = m.dashboards),
    [ToView.ViewGone]: (m) => workTabs.filter((tab) => tab.kind === SideTab.Data && tab.arg === viewKey(DataKind.Dashboard, m.id)).forEach((tab) => closeWork(tab.id)),
    [ToView.NavState]: (m) => (nav = m.nav),
    [ToView.ActionPreview]: (m) => (actionPreview = { token: m.token, id: m.id, block: m.block, label: m.label, target: m.target, payload: m.payload, enabled: m.enabled, muteFn: m.muteFn }),
    [ToView.ActionDone]: (m) => ((actionPreview = null), (actionNote = { ok: m.ok, message: m.message })),
    [ToView.DashboardResult]: (m) => ((dashboardResults = { ...dashboardResults, [m.result.id]: m.result }), (dashboardControls = { ...dashboardControls, [m.result.id]: m.result.state })),
    [ToView.DataWritten]: (m) => (dataOutcomes = { ...dataOutcomes, [changeKey(m.key, m.column)]: { ok: m.ok, reason: m.reason } }, m.ok && noteWritten(m.id, m.column)),
    [ToView.InvitePrepared]: () => undefined,
    [ToView.InviteAccountState]: () => undefined,
    [ToView.InviteStep]: () => undefined,
    [ToView.InviteDone]: () => undefined,
    [ToView.HandoffFacts]: (m) => (handoffFacts = m.facts),
    [ToView.FieldHolds]: (m) => (fieldHolds = new Set(m.held)),
    [ToView.Publish]: (m) => (publishing = { targets: m.targets, running: m.running, failed: m.failed }),
    [ToView.ContentSaved]: (m) => (m.ok ? m.note && showToast(m.note) : (showToast(m.reason ?? ''), restorePreview(m.id))),
    [ToView.Locales]: (m) => (localeInfo = m.info),
    [ToView.Translations]: (m) => (translationsTable = m.table),
    [ToView.Seo]: (m) => m.route === seoRoute && (seo = m.seo),
    [ToView.SeoImage]: (m) => saveSeo({ image: m.src }),
    [ToView.FormMessages]: (m) => (formMessages = m.items),
    [ToView.AuditPaths]: (m) => (auditPaths = m.paths),
    [ToView.ContentProbed]: (m) => (probes.get(m.id)?.(m.probe), probes.delete(m.id)),
    [ToView.Motion]: (m) => (motion.model = m.model),
    [ToView.Wiring]: (m) => Object.assign(wiringState, { at: m.at, instance: m.instance, wiring: m.wiring }),
    [ToView.Pick]: (m) => bridge.at(m.x, m.y).then((pick) => (setSingle(pick), toHost({ kind: ToHost.Picked, id: m.id, pick }))),
    [ToView.Change]: (m) => {
      const row = ROWS.find((r) => r.name === m.row);
      if (row) {
        change(row, m.value);
      }
    }
  };

  const heard = (m: ViewMessage) => m.kind in handlers && (handlers[m.kind as keyof typeof handlers] as (m: ViewMessage) => void)(m);

  fromHost((m) => (markHostReady(), waitsForTheHand(m) ? calm.run(() => heard(m)) : heard(m)));
  desktopShell?.home?.onVoice(heard);
  setPendingErrorSink((text) => (problem = { text }));
  toHost({ kind: ToHost.Ready });
  toHost({ kind: ToHost.Content });
  toHost({ kind: ToHost.Data });
  toHost({ kind: ToHost.Dashboards });
  connectBoards(toHost);
  watchResume(() => prefsHeard && savePrefs());
  toHost({ kind: ToHost.CollectionsList });
  toHost({ kind: ToHost.Nav });
  toHost({ kind: ToHost.Routes });

  $effect(() => {
    if (boards.tick === 0 || boards.open === null) {
      return;
    }
    untrack(() => {
      editorMode === placeAfter(Door.Board, here()) || pickSwitch(SwitchMode.Boards);
      pageFocus = null;
      showOpenBoard(boards.open!, boards.item);
    });
  });

  function showOpenBoard(board: string, item: string | null) {
    if (!chatLayout || (boardTab?.board === board && (soloFrame === null || item === null || item === soloFrame))) {
      return;
    }
    wholeBoard(board);
    item && openBoard(board, item);
  }

  $effect(() => {
    const target = linkNav.tick === 0 ? null : linkNav.data;
    if (!target) {
      return;
    }
    untrack(() => {
      pickSwitch(SwitchMode.Data);
      pickData({ kind: target.kind === 'table' ? DataKind.Table : DataKind.View, id: target.id });
    });
  });

  const here = () => ({ place: editorMode, board: boards.open });

  $effect(() => {
    if (chatLayout || editorMode !== EditorMode.Boards || !boards.loaded || boards.open !== null || boards.list.length === 0) {
      return;
    }
    const next = boardOf(lastBoard) ? lastBoard : boards.list[0].id;
    untrack(() => openBoard(next));
  });

  let lastBoard = $state<string | null>(null);
  $effect(() => {
    boards.open !== null && (lastBoard = boards.open);
  });

  let modeSwitching = $state(false);

  function pickSwitch(next: SwitchMode) {
    if (!modeShown(next)) {
      return;
    }
    modePicked = true;
    opensOnFlows = false;
    pageFocus = landingOfPick(next, pagedRoute(), shownRoute);
    modeSwitching = true;
    requestAnimationFrame(() => requestAnimationFrame(() => (modeSwitching = false)));
    showView(MODES[next].lands);
    if (EDITOR_OF[next] !== editorMode) {
      setEditorMode(EDITOR_OF[next]);
    }
  }

  function chatDef(): AgentDef | null {
    const slug = wins.front ?? agentFocus.slug ?? QUICK_ASK_SLUG;

    return roster.defs.find((each) => each.slug === slug) ?? roster.defs.find((each) => each.slug === QUICK_ASK_SLUG) ?? roster.defs[0] ?? null;
  }

  const pillTitle = () => (atHome ? (product.flow ? PRODUCT_TITLE : HOME_TITLE) : (workspaceView?.projects.find((app) => app.path === workspaceView?.current)?.name ?? projectName));

  function openPublishRow() {
    worktrees.switcher = false;
    publishSummon += 1;
  }

  const aiRun = (...[text, pictures = [], context = null, store, mode = RunMode.Draft]: Parameters<typeof runHere>) => (callChat(), paneId === null ? runHere(text, pictures, context, store, mode) : paneSays({ says: Says.Ask, text, pictures, context, mode }));
  const aiDraft = (text: string, store: ChatState) => (callChat(), paneId === null ? draftHere(text, store) : paneSays({ says: Says.Draft, text }));

  function toChat(deliver: (store: ChatState) => void, def: AgentDef | null = chatDef()) {
    if (paneId !== null) {
      deliver(ai);
      return;
    }
    if (!def) {
      return;
    }
    agentFocus.slug = def.slug;
    settingsSlug = null;
    wins.deliver(def, deliver);
    phone && showFeego();
  }

  let chatAsk = $state<string | null>(null);
  let followChat = $state(false);
  let askedAtStart = '';
  let chatBefore: string | null = null;

  $effect(() => {
    const started = ai.chat;
    if (followChat && started && started !== chatBefore) {
      followChat = false;
      untrack(() => {
        const def = chatDef();
        if (!def) {
          return;
        }
        wins.openChat(def, started);
        const ask = askedAtStart;
        ask && toChat((store) => aiSaid(ask, null, store));
      });
    }
  });

  $effect(() => {
    if (chatAsk !== null && prefsHeard && roster.defs.length > 0) {
      askedAtStart = chatAsk;
      chatBefore = chatAsk ? untrack(() => ai.chat) : null;
      chatAsk = null;
      followChat = true;
      toHost({ kind: ToHost.ChatReady });
    }
  });

  function openAgents() {
    toChat(() => undefined);
  }

  const PHONE_SHOT_FIT = { width: 400, height: 500 };
  let phoneShots = $state<Record<string, string>>({});
  let phoneBg = $state<Rgb | null>(null);
  let phoneNow = $state(Date.now());
  const phoneTone = $derived({ bg: phoneBg ? cssOf(phoneBg) : null, ink: phoneBg ? inkOn(phoneBg) : INK_LIGHT });
  const phoneEdits = $derived(editsOf(changes));
  const phoneSnap = (route: string) => phoneShots[route] ?? (void flowsCacheStamp, (sessionSnaps.get(`${route}::${Size.Phone}`) ?? sessionSnaps.get(`${route}::${Size.Desktop}`))?.url ?? null);
  const phonePages = $derived(pageItems(listedPages.filter((row) => row.route !== NOT_FOUND_PATH), phoneSnap, (route) => phoneEdits[route] ?? null, phoneNow));

  async function phoneShot() {
    const taken = shownRoute;
    const png = await bridge.capture(null, 0, { fit: PHONE_SHOT_FIT });
    if (png === null) {
      return;
    }
    const picture = `${PNG_DATA_URL}${png}`;
    phoneShots = { ...phoneShots, [taken]: picture };
    phoneBg = (await cornerOf(picture)) ?? phoneBg;
  }

  function phoneListed() {
    phoneNow = Date.now();
    askFlowsCache();
    void phoneShot();
  }
  const phoneBoards = $derived(boardItems(boards.list, boards.open));
  const phoneFlows = $derived(flowItems(flows.state.flows.map((entry) => entry.flow)));
  let phoneFlowSlug = $state<string | null>(null);
  const phoneFlowsOn = $derived(phone && active === SwitchMode.Flows);
  const phoneFlow = $derived(pickFlow(flows.state.flows, phoneFlowSlug));
  const phoneBoardOn = $derived(phone && boardUp);
  const chatItem = $derived(chatLayout && boardUp && boards.selected.length === 1 ? (boardOf(boards.open)?.items.find((one) => one.id === boards.selected[0]) ?? null) : null);
  const fieldsUp = $derived(controlsPanel && column.face === Face.Controls && (elementUp || chatItem !== null));
  const phoneItem = $derived(phoneBoardOn && boards.selected.length === 1 ? (boardOf(boards.open)?.items.find((one) => one.id === boards.selected[0]) ?? null) : null);
  const phoneName = $derived(headOf(active, phoneBoardOn ? boardTitle(boards.list, boards.open) : phoneFlowsOn && phoneFlow ? phoneFlow.flow.name : pageNameOf(shownRoute)));
  const phoneHere = $derived(phoneBoardOn ? NavTab.Boards : phoneFlowsOn ? NavTab.Flows : NavTab.Pages);
  const askBoardItem = (text: string) => {
    toChat((store) => aiRun(text, [], boardContext, store));
    PHONE_TAB[NavTab.Feego]();
  };
  const addAndClose = (add: () => void) => (add(), sheetsClose());
  const phoneSaved = $derived(saveLineOf({ problem: problem !== null || cloudWork.work?.bar?.kind === 'bar', pending: boards.unsaved, asking: held !== null }));

  let lastSaveLine: string = SaveLine.Saved;
  $effect(() => {
    const now = phoneSaved;
    savedEdge(lastSaveLine, now) && inApp?.haptic(Haptic.Save);
    lastSaveLine = now;
  });

  let lastSelection = '';
  $effect(() => {
    const now = selectionId;
    now && now !== lastSelection && inApp?.haptic(Haptic.Select);
    lastSelection = now;
  });

  $effect(() => {
    void [phone, shownScheme, themeName];
    void tick().then(() => {
      const top = document.querySelector('[data-testid="phone-top"]');
      inApp?.statusBar(barOf(top ? getComputedStyle(top).backgroundColor : ''));
    });
  });

  const PHONE_OPEN: Record<NavTab.Pages | NavTab.Boards | NavTab.Flows, (id: string) => void> = {
    [NavTab.Pages]: (id) => (pickSwitch(SwitchMode.Design), showView(ViewKind.Editor), go(id)),
    [NavTab.Boards]: (id) => showBoardItem(id, undefined),
    [NavTab.Flows]: (slug) => (pickSwitch(SwitchMode.Flows), (phoneFlowSlug = slug), (landing = { kind: FocusKind.Flow, slug }))
  };

  $effect(() => {
    pageActions.open = goTyped;
    pageActions.create = (route) => void createPage(route, null);
  });

  let pageSheet = $state<PageSheet | null>(null);

  const slugActions = $derived([
    { id: 'new-page', label: PageSheet.New, run: () => ((pageSheet = PageSheet.New), toHost({ kind: ToHost.LibraryList })) },
    { id: 'page-seo', label: PageSheet.Seo, run: () => (pageSheet = PageSheet.Seo) },
    { id: 'web-pages', label: PageSheet.Web, run: () => (pageSheet = PageSheet.Web) },
    { id: 'add-to-board', label: 'add to board', rows: [...boards.list.map((one) => ({ id: one.id, label: one.title, run: () => void putView(viewOfPage, one.id) })), { id: NEW_BOARD, label: 'new board', run: () => void putView(viewOfPage, null) }] }
  ]);

  const createPage = (route: string, item: string | null) =>
    request({ kind: ToHost.NewPage, route, item }, [ToView.PageCreated, ToView.Edited], { done: (reply) => reply.kind === ToView.PageCreated || (reply.kind === ToView.Edited && !reply.ok), failure: (reply) => (reply.kind === ToView.Edited && !reply.ok ? (reply.reason ?? 'Page not created') : null) });

  async function phoneNew(tab: NavTab, name: string) {
    if (tab === NavTab.Boards) {
      const id = await newBoard();
      id && phoneOpen(NavTab.Boards, id);
      return;
    }
    await createPage(name, null);
    sheets = [];
  }

  function phoneOpen(tab: NavTab, id: string) {
    PHONE_OPEN[tab as NavTab.Pages](id);
    sheets = [];
  }

  const PHONE_TAB: Record<NavTab, () => void> = {
    [NavTab.Pages]: () => ((projectTab = NavTab.Pages), phoneListed(), sheetsOpen(SheetKind.Project)),
    [NavTab.Boards]: () => ((projectTab = NavTab.Boards), phoneListed(), sheetsOpen(SheetKind.Project)),
    [NavTab.Flows]: () => ((projectTab = NavTab.Flows), phoneListed(), sheetsOpen(SheetKind.Project)),
    [NavTab.Feego]: () => ((sheets = []), openAgents(), showFeego()),
    [NavTab.More]: () => sheetsOpen(SheetKind.More)
  };

  const leave = () => leaveProject({ native: (window as unknown as { ReactNativeWebView?: { postMessage: (text: string) => void } }).ReactNativeWebView, embedder: window.parent === window ? null : window.parent, assign: (url) => window.location.assign(url) });

  function editRailAgent(def: AgentDef) {
    toChat(() => undefined, def);
    settingsSlug = def.slug;
  }

  function chatWith(def: AgentDef) {
    agentFocus.slug = def.slug;
    settingsSlug = null;
    wins.fresh(def);
  }

  function swipeChat(card: DeckCard, note: string) {
    const def = roster.defs.find((each) => each.name === card.agent || each.slug === card.agent) ?? roster.defs[0];
    if (!def) {
      return;
    }
    swipe.open = false;
    proposalContext = `Swipe card: ${card.title}\nagent: ${card.agent}\nwhy: ${card.why}${note ? `\nchange: ${note}` : ''}`;
    toChat(() => undefined, def);
    chatFocus += 1;
  }

  const swipePageUrl = (card: DeckCard): string | null => {
    const proposal = proposals.find((one) => card.members.includes(`proposal:${one.id}`));

    return proposal ? (pageVariantView?.rows.find((one) => one.id === proposal.variant)?.url ?? null) : null;
  };

  const swipeDoing = $derived.by(() => {
    const working = ai.runs.filter((run) => run.status === RunStatus.Working).length;

    return working > 0 ? `${working} ${working === 1 ? 'agent is' : 'agents are'} working. Nothing needs you yet.` : 'No agent is working. Nothing needs you.';
  });

  function allChats() {
    const def = chatDef();
    if (!def) {
      return;
    }
    toChat(() => undefined, def);
    wins.expand(def.slug);
  }

  function removeAgentDef(def: AgentDef) {
    toHost({ kind: ToHost.AgentDefRemove, slug: def.slug });
    agentFocus.slug = null;
    settingsSlug = null;
    wins.close(def.slug);
  }

  function setEditorMode(next: EditorMode) {
    editorMode = next;
    tab = DEFAULT_TAB;
    next === EditorMode.Cms && (toHost({ kind: ToHost.Content }), toHost({ kind: ToHost.Data }), toHost({ kind: ToHost.CollectionsList }), toHost({ kind: ToHost.FormMessages }), pickPageIfOpen());
    next === EditorMode.Data && loadData();
    savePrefs();
  }

  function prepareAction(id: string, request: ActionRequest) {
    actionNote = null;
    toHost({ kind: ToHost.ActionPrepare, id, ...request });
  }

  function runDashboard(id: string, controls: ControlState | undefined = dashboardControls[id]) {
    toHost({ kind: ToHost.DashboardRun, id, ...(controls && { controls }) });
  }

  function loadData() {
    toHost({ kind: ToHost.Data });
    toHost({ kind: ToHost.Dashboards });
    toHost({ kind: ToHost.CollectionsList });
  }

  const dataLists = $derived<DataLists>({
    tables: collectionSets.map((set) => ({ id: set.id, title: set.name })),
    views: orderedBy([...dashboards.map((d) => ({ kind: DataKind.Dashboard as const, id: d.id, title: d.title, ...(d.page && { page: true as const }), ...(d.icon && { icon: d.icon }) })), ...dataViews.map((v) => ({ kind: DataKind.View as const, id: v.id, title: v.title }))], nav.views, (v) => v.id)
  });
  $effect(() => {
    ownTabs.items = dataLists.views.map((one) => ({ key: viewKey(one.kind, one.id), label: one.title, icon: one.icon }));
  });

  const railPins = $derived(livePins(nav, { views: dataLists.views.map((v) => v.id), tables: dataLists.tables.map((t) => t.id), pages: listedPages.map((page) => page.route) }));
  const PROPOSAL_TICK_MS = 30000;
  let proposalMemory = $state<Memory>(EMPTY_MEMORY);
  let proposalFor = '';
  let proposal = $state<ViewProposal | null>(null);

  const rememberProposal = (next: Memory) => ((proposalMemory = next), saveMemory(project || 'project', next));

  const countOpen = (target: NavTarget) => {
    const key = targetKey(target);
    chatLayout && rememberProposal({ ...proposalMemory, opens: { ...proposalMemory.opens, [key]: (proposalMemory.opens[key] ?? 0) + 1 } });
  };

  $effect(() => {
    if (!chatLayout || !project || proposalFor === project) {
      return;
    }
    proposalFor = project;
    const loaded = loadMemory(project);
    rememberProposal({ ...loaded, sessions: loaded.sessions + 1 });
  });

  const proposalLabels = $derived<Record<string, string>>({
    ...Object.fromEntries(dataLists.tables.map((table) => [`${NavTargetKind.Table}:${table.id}`, table.title])),
    ...Object.fromEntries(dataLists.views.map((view) => [`${NavTargetKind.View}:${view.id}`, view.title])),
    ...Object.fromEntries(listedPages.map((page) => [`${NavTargetKind.Page}:${page.route}`, page.route]))
  });

  function weighProposal() {
    if (!chatLayout || proposal || rolesState.asked) {
      return;
    }
    const observed = {
      opens: candidatesOf(proposalMemory.opens, proposalLabels),
      tables: collectionSets.filter((set) => set.entries.length > 0).map((set) => ({ target: { kind: NavTargetKind.Table, id: set.id }, label: set.name, count: set.entries.length }))
    };
    const working = leadState === AiState.Busy || siteChecks.changedRoutes().length > 0;
    proposal = nextProposal(observed, proposalMemory, { now: Date.now(), working }, nav.pins.map((pin) => pin.target));
  }

  $effect(() => {
    if (!chatLayout) {
      return;
    }
    const tick = setInterval(() => untrack(weighProposal), PROPOSAL_TICK_MS);
    return () => clearInterval(tick);
  });

  function keepProposal() {
    const one = proposal;
    proposal = null;
    if (!one) {
      return;
    }
    const icon = one.target.kind === NavTargetKind.Table ? NavIcon.Table : NavIcon.Page;
    writeNav({ ...nav, pins: [...nav.pins, { target: one.target, label: one.label, icon }] });
    rememberProposal({ ...proposalMemory, lastAt: Date.now(), pinned: [...proposalMemory.pinned, targetKey(one.target)] });
  }

  function declineProposal() {
    const one = proposal;
    proposal = null;
    one && rememberProposal({ ...proposalMemory, lastAt: Date.now(), declined: [...proposalMemory.declined, one.signal] });
  }

  const roleLooks = $derived(looksByRoute(siteChecks.reports));
  const leadState = $derived(chatLead ? wins.store(chatLead.slug)?.state : null);
  let turnBaseline: Record<string, Looks> | null = null;
  let turnChanged: string[] = [];
  let settling = false;
  let autoFixed = false;
  let turnStopped = false;
  const homeMic = homeDictation(desktopShell?.home, () => atHome);
  const chatToHost = (message: Parameters<typeof toHost>[0]) => {
    if (homeMic(message)) {
      return;
    }
    turnStopped ||= message.kind === ToHost.AiCancel;
    toHost(message);
  };
  let writtenBlock = '';

  $effect(() => {
    if (!chatLayout) {
      return;
    }
    rolesState.exceptions = [...loadExceptions(project || 'project')];
  });

  $effect(() => {
    if (!chatLayout) {
      return;
    }
    const rules = rulesOf(roleLooks);
    untrack(() => (rolesState.rules = rules));
    const block = rulesBlock(rules);
    if (block !== writtenBlock && rules.length > 0) {
      writtenBlock = block;
      toHost({ kind: ToHost.RolesWrite, block });
    }
  });

  $effect(() => {
    if (!chatLayout) {
      return;
    }
    if (leadState === AiState.Busy) {
      untrack(() => {
        turnBaseline ??= roleLooks;
        settling = false;
        autoFixed || (turnStopped = false);
      });
      return;
    }
    untrack(() => {
      if (turnBaseline === null) {
        return;
      }
      turnChanged = turnStopped ? [] : [...siteChecks.changedRoutes()];
      settling = turnChanged.length > 0;
      turnChanged.length === 0 && (turnBaseline = null);
    });
  });

  $effect(() => {
    if (!settling || !turnBaseline || !turnChanged.every((route) => route in roleLooks)) {
      return;
    }
    const found = differences(turnBaseline, roleLooks, turnChanged, rolesState.rules, new Set(rolesState.exceptions));
    settling = false;
    if (found.length === 0) {
      turnBaseline = null;
      autoFixed = false;
      return;
    }
    if (!autoFixed) {
      autoFixed = true;
      toChat((store) => aiRun(fixRequest(found[0]), [], null, store));
      return;
    }
    rolesState.asked = found[0];
    turnBaseline = null;
    autoFixed = false;
  });

  function keepDifference() {
    const one = rolesState.asked;
    if (!one) {
      return;
    }
    rolesState.exceptions = [...rolesState.exceptions, exceptionKey(one.role, one.route)];
    saveExceptions(project || 'project', new Set(rolesState.exceptions));
    rolesState.asked = null;
  }

  function fixDifference() {
    const one = rolesState.asked;
    rolesState.asked = null;
    one && toChat((store) => aiRun(fixRequest(one), [], null, store));
  }

  function forgetException(key: string) {
    rolesState.exceptions = rolesState.exceptions.filter((one) => one !== key);
    saveExceptions(project || 'project', new Set(rolesState.exceptions));
  }

  const pinActive = $derived<NavTarget | null>(editorMode === EditorMode.Data && dataAt ? { kind: dataAt.kind === DataKind.Table ? NavTargetKind.Table : NavTargetKind.View, id: dataAt.id } : null);

  const writeNav = (next: Nav) => toHost({ kind: ToHost.NavWrite, nav: next });

  function openNavPin(target: NavTarget) {
    countOpen(target);
    if (target.kind === NavTargetKind.Page) {
      pickSwitch(SwitchMode.Design);
      openPage(target.id);

      return;
    }
    const entry = target.kind === NavTargetKind.Table ? { kind: DataKind.Table as const, id: target.id } : dataLists.views.find((v) => v.id === target.id);
    pickSwitch(SwitchMode.Data);
    entry && pickData({ kind: entry.kind, id: entry.id });
  }

  const resolvedData = (asked: DataSelection): DataSelection => (asked.kind === DataKind.View && dataLists.views.some((v) => v.kind === DataKind.Dashboard && v.id === asked.id) ? { kind: DataKind.Dashboard, id: asked.id } : asked);

  function pickData(asked: DataSelection) {
    const next = resolvedData(asked);
    countOpen({ kind: next.kind === DataKind.Table ? NavTargetKind.Table : NavTargetKind.View, id: next.id });
    dataAt = next;
    readData(next);
  }

  const dataOfTab = (tab: WorkTab): DataSelection | null => {
    const own = tab.arg === null ? null : viewOfKey(tab.arg);

    return tab.id === workTab ? dataAt : own && resolvedData(own);
  };
  const besideData = $derived(
    visibleTabs
      .flatMap((id) => (id === workTab ? [] : [tabOf(id)]))
      .flatMap((tab) => (tab?.kind === SideTab.Data && tab.arg ? [tab.arg] : []))
      .join('\n')
  );

  $effect(() => {
    if (!prefsHeard || besideData === '') {
      return;
    }
    const asked = besideData.split('\n').flatMap((key) => viewOfKey(key) ?? []);
    untrack(() => asked.forEach((own) => readData(resolvedData(own))));
  });

  function readData(next: DataSelection) {
    next.kind === DataKind.Dashboard && runDashboard(next.id);
    next.kind === DataKind.View && ((dataOpen = next.id), (dataOutcomes = {}), (dataBusy = true), toHost({ kind: ToHost.DataRun, id: next.id }));
  }

  let dataSeenAt = $state('');
  const dataKey = (selection: DataSelection) => `${selection.kind}:${selection.id}`;
  const dataGone = $derived(dataAt !== null && dataSeenAt === dataKey(dataAt) && !isListed(dataAt, dataLists));

  $effect(() => {
    dataAt && isListed(dataAt, dataLists) && (dataSeenAt = dataKey(dataAt));
  });

  $effect(() => {
    const next = dataMode && !dataGone ? keptSelection(untrack(() => dataAt), dataLists) : null;
    const current = untrack(() => dataAt);
    next && (next.kind !== current?.kind || next.id !== current.id) && untrack(() => pickData(next));
  });

  const touchesNav = (file: string) => file.endsWith('.feega/nav.json');
  const touchesViews = (file: string) => file.includes('.feega/views/') || file.endsWith('.env') || file.includes('.env.');

  function takeViews(views: DataSummary[]) {
    dataViews = views;
    const kept = views.some((v) => v.id === dataOpen) ? dataOpen : null;
    dataOpen = kept;
    cmsAt = selectionAfterViews(cmsAt, views.map((v) => v.id), shownRoute);
    dataOpen && !dataResults[dataOpen] && toHost({ kind: ToHost.DataRun, id: dataOpen });
  }

  function noteWritten(id: string, column: string) {
    dataDone = [...dataDone, dataEntry({ title: dataViews.find((v) => v.id === id)?.title ?? id, column, n: dataDone.length + 1, time: Date.now() })];
  }

  function pickPageIfOpen() {
    cmsAt.kind === CollectionKind.Pages && (cmsAt = { kind: CollectionKind.Pages, route: shownRoute });
  }

  function pickPage(path: string) {
    cmsAt = { kind: CollectionKind.Pages, route: path };
    openPage(withLocaleOf(path, route, localeCodes));
  }

  function setText(item: FormItem, value: string) {
    const written = formMessageEdits(formMessages, item, value);
    if (written.length) {
      return toHost({ kind: ToHost.FormMessageWrite, edits: written });
    }
    if (item.field) {
      return toHost({ kind: ToHost.ContentSet, id: item.field, value });
    }
    if (item.patch === Patch.Format) {
      return toHost({ kind: ToHost.Edit, ask: { ...handoff(null), at: item.at, prop: LiveProp.Text, value, format: { value }, locale: localeAsk() } });
    }
    const was = item.source ?? item.value;
    const origin = item.kind === FormKind.Template ? Origin.Field : Origin.Page;

    return contentState?.team ? toHost({ kind: ToHost.ContentDraft, at: item.at, was, value }) : toHost({ kind: ToHost.Edit, ask: { ...handoff(null), at: item.at, prop: LiveProp.Text, value, was, locale: localeAsk(origin) } });
  }

  function setSibling(item: FormItem, sibling: Sibling, value: string) {
    const found = item.row ? probed[item.key]?.translation : null;
    if (!item.row || !found) {
      return;
    }
    found.siblings = found.siblings.map((other) => (other.locale === sibling.locale ? { ...other, value } : other));
    writeCell(item.row, sibling.locale, value);
  }

  function setSrc(item: FormItem, value: string) {
    item.field ? toHost({ kind: ToHost.ContentSet, id: item.field, value }) : toHost({ kind: ToHost.ContentMedia, at: item.at, attribute: MediaAttribute.Src, value });
  }

  function openView(id: string) {
    cmsAt = { kind: CollectionKind.Data, id };
    dataOpen = id;
    dataOutcomes = {};
    dataBusy = true;
    toHost({ kind: ToHost.DataRun, id });
  }

  const refreshView = (id = dataOpen) => id && ((dataBusy = true), toHost({ kind: ToHost.DataRun, id }));

  const moreRows = (id = dataOpen) => id && toHost({ kind: ToHost.DataRun, id, limit: (dataResults[id]?.rows.length ?? 0) + ROW_PAGE });

  function saveCells(changes: DataChange[], id = dataOpen) {
    dataOutcomes = {};
    id && changes.forEach((c) => toHost({ kind: ToHost.DataWrite, id, key: c.key, column: c.column, value: c.value, confirmed: true }));
  }

  function patchFrame(m: Extract<ViewMessage, { kind: ToView.Patch }>) {
    if (m.route && m.route !== route) {
      return;
    }
    const source = sourceFrom(m.at);
    if (m.css) {
      bridge.preview(source, m.css, undefined, m.state);
      return;
    }
    m.text !== undefined && bridge.previewText(source, m.text);
  }

  async function showUndone(m: Extract<ViewMessage, { kind: ToView.Undone }>) {
    if (!placedHere(m.route)) {
      return;
    }
    showToast(m.label);
    if (!m.selector) {
      setSingle(null);
      return;
    }
    if (canvasShown !== CanvasKind.Pages) {
      await liveReady();
    }
    await new Promise((done) => setTimeout(done, UNDO_LOCATE_MS));
    const pick = await bridge.find(m.selector);
    if (!pick) {
      return;
    }
    bridge.reveal(pick.source);
    picked = pick;
    select(pick.source);
    clearTimeout(flashTimer);
    agentFlash = { rect: pick.rect, id: `undo-${Date.now()}` };
    flashTimer = setTimeout(() => (agentFlash = null), AGENT_FLASH_MS);
  }

  async function showRow(row: DataRow) {
    const open = dataOpen && dataResults[dataOpen];
    const selector = open ? highlightSelector(open, row) : null;
    selector && setEditorMode(EditorMode.Design);
    const pick = selector ? await bridge.find(selector) : null;
    if (!pick) {
      return;
    }
    clearTimeout(flashTimer);
    agentFlash = { rect: pick.rect, id: `row-${Date.now()}` };
    flashTimer = setTimeout(() => (agentFlash = null), AGENT_FLASH_MS);
  }

  const localeAsk = (origin = Origin.Page) => ({ lang: shownLocale ?? bridge.lang(), route: speak(route), origin });

  let translation = $state<TranslationInfo | null>(null);
  let format = $state<FormatInfo | null>(null);
  let formatHint = $state<string | null>(null);

  function changeFormat(edit: FormatEdit) {
    if (picked) {
      toHost({ kind: ToHost.Edit, ask: { ...handoff(), at: sourceText(picked.source), prop: LiveProp.Text, value: '', format: edit, locale: localeAsk() } });
    }
  }

  let hoverTranslation = $state<TranslationInfo | null>(null);
  let translationsTable = $state<TranslationTable | null>(null);
  let translationsOpen = $state(false);
  let formMessages = $state<FormMessage[]>([]);

  function openTranslations() {
    translationsOpen = true;
    toHost({ kind: ToHost.TranslationsList, locale: localeAsk() });
  }

  let quietReload = false;
  let reloadAfterCell = false;

  function writeCell(row: string, locale: string, value: string) {
    reloadAfterCell = true;
    toHost({ kind: ToHost.TranslationWrite, cell: { row, locale, value }, locale: localeAsk() });
  }

  function reloadPreview() {
    quietReload = true;
    go(route);
  }

  function askLocales() {
    toHost({ kind: ToHost.LocaleList, locale: localeAsk() });
  }

  let pageState = $state(PageStateChoice.Default);
  let pageVariantView = $state<VariantsView | null>(null);
  let pageVariantRefused = $state<string | null>(null);
  let proposals = $state<Proposal[]>([]);
  let proposalRefused = $state<string | null>(null);
  let proposalOverview = $state<ProposalOverview | null>(null);
  let routineRows = $state<RoutineRow[]>([]);
  let routineProblems = $state<RoutineProblem[]>([]);
  let routineNote = $state<string | null>(null);
  const SWIPE_CODE = 'KeyS';

  function openProposal(proposal: Proposal) {
    if (proposal.data) {
      return;
    }
    toHost({ kind: ToHost.PageVariantUse, id: proposal.variant });
    if (proposal.route !== route) {
      go(proposal.route);
    }
  }
  $effect(() => {
    swipeFacts.project = projectName;
    swipeFacts.proposals = proposals;
    swipeFacts.shapes = proposalOverview?.shape ?? {};
    swipeFacts.open = (proposal) => !proposal.data && (toHost({ kind: ToHost.PageVariantUse, id: proposal.variant }), workOpen(proposal.route));
    swipeFacts.leave = () => toHost({ kind: ToHost.PageVariantUse, id: null });
    swipeFacts.talk = (card, note = '') => swipeChat(card, note);
  });
  $effect(() => {
    const now = { url: url ?? '', route: shownRoute, variants: pageVariantView?.rows ?? [] };
    untrack(() => pagesAre(now.url, now.route, now.variants));
  });
  let routeBeforeVisit = '/';

  function pickPageState(next: PageStateChoice) {
    const leaving = wayOf(pageState) === Way.Visit;
    const entering = wayOf(next) === Way.Visit;
    routeBeforeVisit = entering && !leaving ? route : routeBeforeVisit;
    pageState = next;
    if (entering) {
      go(NOT_FOUND_ROUTE);
      return;
    }
    bridge.pageState(next);
    leaving && go(routeBeforeVisit);
  }

  function pickLocale(code: string) {
    if (!localeInfo || !url) {
      return;
    }
    const target = switchTo({ current: new URL(route, 'http://site.local').toString(), locale: code, locales: localeInfo.locales, defaultLocale: localeInfo.defaultLocale, route: localeInfo.route });
    workTabs = workTabs.map((tab) => (tab.id === workTab && tab.kind === SideTab.Page ? { ...tab, locale: code } : tab));
    if (target.cookie) {
      bridge.setCookie(target.cookie.name, target.cookie.value);
      shownLocale = code;
      flowsCanvas?.refreshAll();
      return;
    }
    if (canvasShown !== null && localeInfo.route.routing !== Routing.Subdomain) {
      shownLocale = code;
      return;
    }
    const next = new URL(target.url);
    localeInfo.route.routing === Routing.Subdomain ? showToast('This site switches language by domain. Open that domain to see it') : go(next.pathname + next.search);
  }

  const speak = (path: string) => localized(path, shownLocale ?? undefined).path;
  const localeNow = $derived(localeCodes.length > 1 ? (shownLocale ?? localeInfo?.active ?? localeInfo?.defaultLocale ?? localeCodes[0]) : null);

  function localized(path: string, code: string | undefined): { path: string; cookie: { name: string; value: string } | null } {
    if (!code || !localeInfo) {
      return { path, cookie: null };
    }
    const target = switchTo({ current: new URL(path, 'http://site.local').toString(), locale: code, locales: localeInfo.locales, defaultLocale: localeInfo.defaultLocale, route: localeInfo.route });
    const next = new URL(target.url);

    return { path: localeInfo.route.routing === Routing.Subdomain ? path : next.pathname + next.search, cookie: target.cookie ?? null };
  }

  function translate(value: string) {
    if (picked) {
      toHost({ kind: ToHost.Edit, ask: { ...handoff(), at: sourceText(picked.source), prop: LiveProp.Text, value, was: picked.rendered, locale: localeAsk(Origin.Field) } });
    }
  }

  function probe(at: string, instances: number, rendered?: string): Promise<Probe> {
    const id = ++probeId;

    return new Promise((resolve) => {
      probes.set(id, resolve);
      toHost({ kind: ToHost.ContentProbe, id, at, instances, locale: localeAsk(), rendered });
    });
  }

  function editContent(target: { x: number; y: number } | { source: Source }, source: Source) {
    beginText();
    editing = true;
    seeing = false;
    bridge.track(WRITING_SLOT, source);
    liveFrame?.focus();
    'source' in target ? bridge.editBlock(target.source) : bridge.editText(target.x, target.y, true);
  }

  function insertBlock(at: string, block: BlockKind, placement: Placement) {
    contentAdded = true;
    toHost({ kind: ToHost.ContentInsert, at, block, placement });
  }

  function addToContent() {
    if (!picked) {
      return;
    }
    toHost({ kind: ToHost.ContentMake, at: sourceText(picked.source) });
    showToast(CLIENT_CAN_EDIT);
  }

  function setMode(next: Mode) {
    mode = next;
    hover = null;
    bridge.mode(next);
  }

  const pagePoint = (e: MouseEvent) => ({ x: e.offsetX / fit.scale, y: e.offsetY / fit.scale });

  let hovering = false;
  function onMove(e: PointerEvent) {
    if (hovering) {
      return;
    }
    hovering = true;
    const { x, y } = pagePoint(e);
    bridge.at(x, y).then((p) => ((hover = p && passThrough(p, lockedNow) && sourceText(passThrough(p, lockedNow)!) === sourceText(p.source) ? p : null), (hovering = false)));
  }

  const DRAG_SLOP_PX = 6;

  const inside = (p: { x: number; y: number }, r: Pick['rect']) => p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;

  function pressOverlay(e: PointerEvent) {
    const at = pagePoint(e);
    if (picked && !several && inside(at, picked.rect)) {
      drag = { ...at, active: false };
    }
  }

  async function dragOverlay(e: PointerEvent) {
    if (!drag || !picked) {
      onMove(e);
      return;
    }
    const at = pagePoint(e);
    if (!drag.active && Math.hypot(at.x - drag.x, at.y - drag.y) < DRAG_SLOP_PX) {
      return;
    }
    drag = { ...drag, active: true };
    const target = await bridge.at(at.x, at.y);
    drop = target ? dropOf(picked, target, at) : null;
  }

  function releaseOverlay() {
    const done = drag?.active ? drop : null;
    const wasDrag = drag?.active ?? false;
    drag = null;
    drop = null;
    if (done && picked) {
      toHost(DROP_MESSAGES[done.kind](picked, done));
    }
    return wasDrag;
  }

  let menu = $state<{ x: number; y: number; where: Where.Layers | Where.Preview } | null>(null);

  async function onMenu(e: MouseEvent) {
    e.preventDefault();
    const hit = await hitAt(e);
    if (!hit || !contains(selection, refOf(hit.source, hit.instanceIndex))) {
      setSingle(hit);
    }
    menu = picked ? { x: e.clientX, y: e.clientY, where: Where.Preview } : null;
  }

  async function unlockedAt(at: { x: number; y: number }): Promise<Pick | null> {
    const hit = await bridge.at(at.x, at.y);
    const target = hit ? passThrough(hit, lockedNow) : null;
    return target && hit && sourceText(target) !== sourceText(hit.source) ? await bridge.again(target) : target ? hit : null;
  }

  const hitAt = (e: MouseEvent): Promise<Pick | null> => unlockedAt(pagePoint(e));

  async function onPick(e: MouseEvent) {
    if (releaseOverlay()) {
      return;
    }
    const hit = await hitAt(e);
    if (hit && clickOf(e, isMac, Surface.Preview) === Click.Toggle) {
      applySelection(toggle(selection, refOf(hit.source, hit.instanceIndex)));
      return;
    }
    if (!hit) {
      showToast(clickMiss(serverInfo?.framework ?? null));
    }
    if (phone && hit && picked && !several && hit.ownText && sourceText(hit.source) === sourceText(picked.source)) {
      writeInSheet(hit.tag) || onDouble(e);
      return;
    }
    setSingle(hit);
  }

  function onDouble(e: MouseEvent) {
    const { x, y } = pagePoint(e);
    beginText();
    editing = true;
    liveFrame?.focus();
    bridge.editText(x, y);
  }

  function preview(row: Row, value: string) {
    const scoped = shown === ViewKind.PagesCanvas || Boolean(target && rangeOf(target));
    for (const each of several ? selectedPicks() : picked ? [picked] : []) {
      if (scoped) {
        bridge.previewActive(each.source, row.preview(value), each.inner, writtenState);
      } else {
        bridge.preview(each.source, row.preview(value), each.inner, writtenState);
      }
    }
  }

  const askContext = $derived({ scope, state: writtenState, breakpoint: target, theme: writtenThemeName, cls: classTarget ?? undefined, route: shown === ViewKind.PagesCanvas && pageFocus ? pageFocus : route });
  const marked = (pick: Pick) => ({ ...pick, selector: selectorOf(pick) });
  const askOf = (row: Row, value: string, token?: string) => askOfTarget(marked(picked!), row, value, token, askContext);
  const selectedPicks = () => (picked ? [...others, picked] : []);

  function change(row: Row, value: string, token?: string) {
    if (!picked) {
      return;
    }
    preview(row, value);
    staleUntilReread();
    if (several) {
      toHost({ kind: ToHost.EditMany, asks: multiAsksOf(selectedPicks().map(marked), row, value, token, askContext), google: false });
      return;
    }
    toHost({ kind: ToHost.Edit, ask: askOf(row, value, token) });
  }

  function resetOverride(items: { row: Row; ranges: Range[] }[]) {
    if (!picked) {
      return;
    }
    const keyOf = (ask: EditAsk) => JSON.stringify([ask.breakpoint, ask.prop, ask.family, ask.side, ask.css]);
    staleUntilReread();
    const asks = items.flatMap(({ row, ranges }) => resetAsks(marked(picked!), row, ranges, askContext, wiringState.wiring?.layers ?? []));
    asks.filter((ask, i) => asks.findIndex((other) => keyOf(other) === keyOf(ask)) === i).forEach((ask) => toHost({ kind: ToHost.Edit, ask }));
  }

  function resetText() {
    const variants = wiringState.wiring?.variants;
    const device = frameScope?.device;
    if (!picked || !variants || !device) {
      return;
    }
    toHost({ kind: ToHost.Edit, ask: { ...handoff(), at: sourceText(picked.source), prop: LiveProp.Text, value: variants.base, was: textMarker(variants, device).text, breakpoint: deviceTarget() } });
  }

  function saveVar(row: Row, name: string, css: string) {
    if (picked) {
      toHost({ kind: ToHost.SaveVariable, ask: askOf(row, css), name });
      setTimeout(() => bridge.palette(), SETTLE_MS);
    }
  }

  const focusDevice = (next: Size | typeof ALL_DEVICES) => (pageCommand.device = { size: next, n: (pageCommand.device?.n ?? 0) + 1 });

  function pickSize(next: Size) {
    toHost({ kind: ToHost.Usage, event: WebviewUsage.BreakpointSwitch, dims: { breakpoint: breakpointOfSize(next) } });
    size = next;
    savePrefs();
  }

  const SIZE_SINKS: Record<SizeSink, (next: Size) => void> = {
    [SizeSink.Editor]: pickSize,
    [SizeSink.Canvas]: (next) => focusDevice(next === Size.Full ? ALL_DEVICES : next),
    [SizeSink.Single]: (next) => (pageView.device = next)
  };

  function startDrag(e: PointerEvent, side: number) {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragging = { x: e.clientX, width: fit.width, side };
    custom = fit.width;
    size = Size.Custom;
  }

  function resizeFrame(e: PointerEvent) {
    if (!dragging) {
      return;
    }
    custom = snapped(dragging.width + ((e.clientX - dragging.x) * 2 * dragging.side) / fit.scale, e.shiftKey ? Snap.Coarse : Snap.Magnet);
  }

  function endDrag() {
    if (dragging) {
      dragging = null;
      savePrefs();
    }
  }

  function toggleBar() {
    if (barIdle) {
      barOpenedHere = true;
      return;
    }

    const next = rightToggled({ yielding: barYields, held: barHeld, closed: barClosed });
    barHeld = next.held;
    barClosed = next.closed;
    savePrefs();
  }

  const keyGuard = typingGuard();
  const pickerOpen = () => Boolean(document.querySelector('[data-testid="colour-picker"]'));
  const typing = (e: KeyboardEvent) => keyGuard.blocks({ target: e.target as HTMLElement | null, pickerOpen: pickerOpen(), modified: e.metaKey || e.ctrlKey });
  const fieldBlurred = (e: FocusEvent) => typingIn(e.target as HTMLElement | null) && keyGuard.blurred();

  const openInBrowser = () =>
    external.link(browserUrlOf({ where: inCloud ? BrowserWhere.Cloud : BrowserWhere.Local, route, app: url, client: clientPreview?.preview?.url ?? null, link: share?.url ?? null }));

  const previewPage = () => (pageViewShown ? pageCommand.play++ : openInBrowser());

  const COMMENTS_ASK = 'comments';

  function openComments() {
    if (picked && mayComment && cloud.enabled) {
      startComment();
      return;
    }
    if (chatLayout && !cloud.enabled) {
      askFromApp({ id: COMMENTS_ASK, text: 'comments start when you share the project. people open the link and write on the page.', actions: [{ label: 'share', run: () => shareAnchor?.click() }], dismiss: { label: 'not now', run: () => undefined } });
      return;
    }
    showComments();
    savePrefs();
  }

  function askAboutProblems() {
    const lines = allProblems.slice(0, 30).map((one) => `- ${one.label}: ${one.text}`);
    askAiAbout(`Fix these problems:\n${lines.join('\n')}`);
  }

  const SCHEME_CHOICES = [
    { value: Scheme.Light, label: 'light' },
    { value: Scheme.Dark, label: 'dark' },
    { value: Scheme.Device, label: 'auto' }
  ];

  const boardReview = $derived({
    variants: pageVariantView,
    ready: proposals,
    decided: proposalOverview?.decided ?? [],
    stale: Object.fromEntries(Object.entries(proposalOverview?.shape ?? {}).map(([id, shape]) => [id, shape.stale])),
    refused: proposalRefused,
    onbring: (id: string) => toHost({ kind: ToHost.ProposalAccept, id }),
    onundo: (id: string) => toHost({ kind: ToHost.ProposalUndo, id }),
    onload: (id: string) => toHost({ kind: ToHost.PageVariantUse, id }),
    onopen: (id: string, at: string) => (toHost({ kind: ToHost.PageVariantUse, id }), workOpen(at)),
    onask: askAiAbout
  });

  let variantSaving = $state(false);
  let variantConfirming = $state(false);

  const discardVariant = (id: string) => toHost({ kind: ToHost.PageVariantDiscard, id });

  const variantActs = {
    use: (id: string | null) => toHost({ kind: ToHost.PageVariantUse, id }),
    add: (name: string) => toHost({ kind: ToHost.PageVariantNew, name, route }),
    share: (id: string, shared: boolean) => toHost({ kind: ToHost.PageVariantShare, id, shared }),
    apply: (id: string) => toHost({ kind: ToHost.PageVariantApply, id }),
    save: () => (variantSaving = true),
    discard: (id: string, shared: boolean) => (shared ? (variantConfirming = true) : discardVariant(id))
  };

  const pillGroups = $derived<MenuGroup[]>(!pagesShown() ? [[{ kind: RowKind.Action, id: 'app-ready', label: APP_READY, icon: Tick, run: lookAgain }]] : [
    [
      { kind: RowKind.Action, id: 'browser', label: 'open in browser', icon: ExternalLink, run: openInBrowser },
      { kind: RowKind.Action, id: 'refresh', label: 'refresh', icon: RotateCw, run: reloadPage },
      ...(sideTab === SideTab.Page ? [{ kind: RowKind.Action as const, id: 'add-chat', label: 'add to chat', icon: MessageSquarePlus, run: () => addToChat(currentPageSpec()) }, { kind: RowKind.Action as const, id: 'review-page', label: 'ask agents to review', icon: Sparkles, run: () => askAiAbout(reviewPagePrompt(shownRoute)) }, { kind: RowKind.Action as const, id: 'page-ideas', label: 'show me ideas', icon: Lightbulb, run: () => askAiAbout(ideasPrompt(shownRoute)) }, { kind: RowKind.Action as const, id: 'checks', label: 'page checks', icon: Tick, run: () => void openWork(SideTab.DesignSystem, null) }, { kind: RowKind.Action as const, id: 'agent-tests', label: 'agent tests', icon: Play, run: () => swarmDock.open() }] : []),
      ...plugins.topBar.map((item) => ({ kind: RowKind.Action as const, id: `plugin-${item.plugin}-${item.entry.id}`, label: item.entry.title ?? item.entry.id, run: () => plugins.host.action(item.plugin, item.entry.id) })),
      ...plugins.sidePanel.map((panel) => ({ kind: RowKind.Action as const, id: `panel-${panel.plugin}-${panel.entry.id}`, label: panel.entry.title ?? panel.entry.id, run: () => void openWork(SideTab.Plugin, { key: panelKey(panel), label: pluginName(panel.plugin) }) })),
      ...(allProblems.length ? [{ kind: RowKind.Action as const, id: 'problems', label: 'fix problems', icon: TriangleAlert, run: askAboutProblems }] : []),
      ...(localeCodes.length > 1 ? [{ kind: RowKind.Action as const, id: 'translate', label: 'translate what is missing', icon: Sparkles, run: () => askAiAbout(translateMissingPrompt(localeCodes)) }, { kind: RowKind.Action as const, id: 'sides', label: 'all languages side by side', icon: Columns2, run: openTranslations }] : [])
    ],
    [
      ...(sideTab === SideTab.Page ? [{ kind: RowKind.Many as const, id: 'page-state', label: 'page state', value: pageState, options: STATE_CHOICES.map((one) => ({ value: one.id, label: one.label.toLowerCase() })), set: (value: string) => pickPageState(value as PageStateChoice) }] : []),
      ...(pageHeightShown ? [{ kind: RowKind.Many as const, id: 'page-height', label: 'page height', value: pageView.height, options: Object.values(PageHeight).map((value) => ({ value, label: PAGE_HEIGHTS[value], tag: value === RECOMMENDED ? 'recommended' : undefined })), set: (value: string) => (pageView.height = value as PageHeight) }] : []),
      ...(sideTab === SideTab.Page ? variantRows(pageVariantView, variantActs) : []),
      { kind: RowKind.Toggle, id: 'motion', label: 'motion', icon: Clapperboard, on: motionOn, set: toggleMotion },
      { kind: RowKind.Toggle, id: 'logs', label: 'logs', icon: TerminalIcon, on: logs.open, set: (on) => openLogs(on) },
      { kind: RowKind.Toggle, id: 'warnings', label: 'warnings', icon: TriangleAlert, on: warningsOn, set: (on) => (warningsOn = on) },
      { kind: RowKind.Toggle, id: 'badges', label: 'outline badges', on: badgeVisibility === BadgeVisibility.Shown, set: toggleBadges },
      serverRow({ state: server, reason: serverReason, info: serverInfo, act: serverAction }),
      { kind: RowKind.Few, id: 'theme', label: 'theme', value: shownScheme === Scheme.Light || shownScheme === Scheme.Dark ? shownScheme : Scheme.Device, options: SCHEME_CHOICES, set: (value) => switchScheme(value as Scheme) },
      ...(extraThemesOf(themes).length ? [{ kind: RowKind.Many as const, id: 'extra-theme', label: 'project theme', value: extraChosen ? themeName : '', options: extraThemesOf(themes).map((theme) => ({ value: theme.name, label: theme.name })), set: chooseExtra }] : []),
      ...(localeCodes.length > 1 ? [{ kind: RowKind.Many as const, id: 'language', label: 'language', value: localeNow ?? '', options: localeCodes.map((code) => ({ value: code, label: languageName(code) })), set: pickLocale }] : [])
    ]
  ]);

  const translateMissingPrompt = (codes: string[]) => `Translate every missing text of this project into ${codes.join(', ')}. Write them in the translations file and keep the existing ones.`;

  const cloudLine = (view: CloudNewerView) => cloudNewerLine(view, { onopen: (url) => external.link(url), ondismiss: () => ((cloudNewer = null), toHost({ kind: ToHost.CloudNewerDismiss })) });

  const noticeLine = $derived.by(() => {
    if (problem && chatLayout && picked) {
      return { id: `p:${problem.text}`, text: problem.text, sticky: true, label: problem.at ? 'open it' : null, run: () => problem?.at && toHost({ kind: ToHost.Open, at: problem.at }), close: (): void => void (problem = null), onhold: problemFade.onhold };
    }
    if (toast) {
      return { id: `t:${toast}`, text: toast, sticky: true, label: toastAction?.label ?? null, run: () => (toastAction?.run(), (toast = null)), close: (): void => void (toast = null) };
    }
    if (problem) {
      return { id: `p:${problem.text}`, text: problem.text, sticky: true, label: problem.at ? 'open it' : null, run: () => problem?.at && toHost({ kind: ToHost.Open, at: problem.at }), close: () => (problem = null) };
    }
    if (remoteWrite) {
      return { id: `r:${remoteWrite.path}`, text: `${remoteWrite.agent} changed ${remoteWrite.path}`, sticky: false, label: 'undo', run: undoRemoteWrite, close: () => (remoteWrite = null) };
    }
    if (warning) {
      return { id: `w:${warning}`, text: warning, sticky: false, label: null, run: () => undefined, close: () => (warning = '') };
    }
    if (saved) {
      return { id: `s:${fileName(saved)}`, text: 'saved', sticky: false, label: 'undo', run: () => toHost({ kind: ToHost.Undo }), close: () => (saved = null) };
    }
    if (cloudNewer && chatLayout) {
      return cloudLine(cloudNewer);
    }
    if (heavyPages && chatLayout && sideTab === SideTab.Page) {
      return { id: 'page-height', text: PAGE_HEIGHT_NOTICE, sticky: true, label: 'Use fixed size', run: () => answerHeight(true), close: () => answerHeight(false) };
    }
    return null;
  });

  let pillMenu = $state(false);

  const panelKey = (panel: { plugin: string; entry: { id: string } }) => `${panel.plugin}/${panel.entry.id}`;
  const pluginName = (id: string) => plugins.rows.find((row) => row.id === id)?.name ?? id;

  const checks = $derived({
    findings,
    design: { state: designState, running: designRunning, score: designScore, notice: designNotice, by: designBy },
    shown: sourcesShown,
    onshown: (next: ProblemOrigin[]) => ((sourcesShown = next), savePrefs()),
    onaudit: auditDesign,
    oninstall: () => toHost({ kind: ToHost.DesignAuditInstall }),
    onshow: () => toHost({ kind: ToHost.AuditPaths })
  });
  let trouble = $state.raw<StartProblem | null>(null);
  let keysOpen = $state(false);
  let keysSaving = $state(false);
  let keysProblem = $state('');
  let keysSeen = $state('');
  const canSaveKeys = $derived(!account.visitor || (Boolean(share?.cloudProject ?? cloudWork.work?.project) && cloudMember));
  const missingEnvNames = $derived((appChoices ? null : trouble)?.env ?? []);

  const SHOW_LOGS = { label: 'show logs', run: () => openLogs(true) };
  const TRY_AGAIN = { label: 'try again', run: () => toHost({ kind: ToHost.Server, action: ServerAction.RestartUnderFeega }) };

  function syncAsk(id: string, ask: Parameters<typeof askFromApp> | null) {
    untrack(() => (ask ? askFromApp(...ask) : withdrawAsk(id)));
  }

  const hiddenSettings = $derived(pairing ? [] : [SettingKey.ConnectDevices]);
  const shellNow = hostKind === HostKind.Desktop ? HostShell.Desktop : HostShell.Browser;
  let settingsAt = $state<Topic | null>(null);

  function openSettings(topic = Topic.Window) {
    settingsAt = topic;
  }

  desktopShell?.onSettings?.(() => openSettings());

  function changeSetting(key: SettingKey, value: SettingValue) {
    if (key === SettingKey.Layout && desktopShell?.preferences) {
      return desktopShell.preferences.relayout(String(value));
    }

    return request({ kind: ToHost.Setting, key, value }, [ToView.Settings]);
  }

  const updateRow = () => (deskBridge ? { ready: deskNow.state?.updateReady ?? false, act: () => deskBridge?.act(deskNow.state?.updateReady ? DeskAct.InstallUpdate : DeskAct.CheckUpdates) } : undefined);

  const settingActions = () =>
    actionsOf({
      account,
      onaccount: accountAction,
      teams,
      onteam: (id) => toHost({ kind: ToHost.ChooseTeam, id }),
      onmanage: manageTeam,
      github,
      ongithub: openGithub,
      cloud: cloudNow(),
      oncloud: runCloud,
      signIn: sign?.installed.length ? { status: statusOf(sign), ask: () => (signInAsked = true) } : undefined,
      onconnectors: openConnectors,
      onplugins: () => (pluginsOpen = true),
      onconnect: () => (reopened = true),
      ongoals: () => openMenuPage(LogoPage.Goals),
      onroutines: () => openMenuPage(LogoPage.Routines),
      pairing: account.visitor ? null : pairing,
      onphone: () => ((yourPhoneOpen = true), toHost({ kind: ToHost.PairShow })),
      onphoneremove: (id) => toHost({ kind: ToHost.PairRemove, id }),
      facts,
      updates: updateRow(),
      onlink: (link) => external.link(link)
    });

  let phoneSeen = $state<string | null>(null);

  const removePhone = (id: string) => toHost({ kind: ToHost.PairRemove, id });

  $effect(() => {
    const phone = pairing?.joined;
    const wanted = chatLayout && phone && phone.id !== phoneSeen ? phone : null;
    syncAsk('phone', wanted ? [{ id: 'phone', text: joinedLine(wanted.name), actions: [{ label: 'ok', run: () => (phoneSeen = wanted.id) }], dismiss: { label: 'Remove', run: () => removePhone(wanted.id) } }] : null);
  });

  $effect(() => {
    syncAsk('nosource', chatLayout && noSource && !noSourceDismissed ? [{ id: 'nosource', text: 'Feega cannot edit this app yet.', actions: [{ label: 'ask your agent', run: openAgents }], dismiss: { label: 'not now', run: () => (noSourceDismissed = true) } }] : null);
  });

  $effect(() => {
    const text = problem?.text;
    syncAsk('problem', chatLayout && text ? [{ id: 'problem', text, actions: problem?.at ? [{ label: 'open it', run: () => problem?.at && toHost({ kind: ToHost.Open, at: problem.at }) }] : [], dismiss: { label: 'ok', run: () => (problem = null) }, onhold: problemFade.onhold }] : null);
  });

  $effect(() => {
    const broken = appChoices ? null : trouble;
    const envProject = share?.cloudProject ?? cloudWork.work?.project;
    const retry = envProject ? [TRY_AGAIN] : [];
    const envAction = broken?.env?.length && canSaveKeys ? [{ label: 'add the keys', run: () => ((keysProblem = ''), (keysOpen = true)) }] : broken?.env?.length && envProject ? [{ label: 'Environment variables', run: () => window.open(envPageUrlOf(envProject), '_blank', 'noopener') }] : [];
    syncAsk('server', broken ? [{ id: 'server', text: broken.sentence, actions: [...envAction, ...retry, { label: 'ask your agent to fix it', run: () => askAiAbout(fixAsk(broken)) }], dismiss: { label: 'not now', run: () => undefined } }] : null);
    if (!broken?.env?.length || !canSaveKeys) {
      return;
    }
    const key = [...broken.env].sort().join(',');
    if (key !== untrack(() => keysSeen)) {
      keysSeen = key;
      keysProblem = '';
      keysOpen = true;
    }
  });

  $effect(() => {
    const view = proposal;
    syncAsk('view', chatLayout && view && !rolesState.asked ? [{ id: 'view', text: `pin ${view.label}? ${view.line}`, actions: [{ label: 'pin it as a tab', run: keepProposal }], dismiss: { label: 'no', run: declineProposal } }] : null);
  });

  $effect(() => {
    const difference = rolesState.asked;
    syncAsk('role', chatLayout && difference ? [{ id: 'role', text: `${differenceLine(difference)} ${difference.route}`, actions: [{ label: 'make it one', run: fixDifference }], dismiss: { label: 'keep it', run: keepDifference } }] : null);
  });

  $effect(() => {
    const wanted = chatLayout && sign !== null && signInOpen && !signInAsked;
    syncAsk('signin', wanted ? [{ id: 'signin', text: 'some pages of this app ask you to sign in. bring your sign in from the browser and I can open them.', actions: [{ label: 'sign in', run: () => (signInAsked = true) }], dismiss: { label: 'not now', run: skipSignIn } }] : null);
  });

  $effect(() => {
    const note = telemetryNotice;
    syncAsk('telemetry', chatLayout && note ? [{ id: 'telemetry', text: note, actions: [{ label: 'turn off', run: () => external.link(TELEMETRY_DOCS_URL) }], dismiss: { label: 'ok', run: () => (telemetryNotice = null) } }] : null);
  });

  $effect(() => {
    playBar.chat = chatLayout;
    playBar.locales = localeCodes;
    playBar.active = localeNow;
    playBar.pick = pickLocale;
    playBar.browser = openInBrowser;
  });

  let pendingSelect: Source | null = null;

  const selectPending = () => {
    const source = pendingSelect;
    pendingSelect = null;
    source && select(source);
  };

  const selectText = (selection: string, run: (source: Source) => void) => {
    const source = peerSourceOf(selection);
    source && run(source);
  };

  const CANVAS_OF_VIEW: Record<SharedView.PagesCanvas | SharedView.ComponentsCanvas, CanvasKind> = { [SharedView.PagesCanvas]: CanvasKind.Pages, [SharedView.ComponentsCanvas]: CanvasKind.Components };

  function matchLook(view: ViewState) {
    if (view.size && view.size in SIZES) {
      size = view.size as Size;
      custom = view.width ?? custom;
    }
    if (view.scheme && Object.values(Scheme).includes(view.scheme as Scheme)) {
      switchScheme(view.scheme as Scheme);
    }
  }

  const jumpEnv: JumpEnv = {
    openPage,
    openComponent: (component) => enterFocus(componentFocus(component)),
    showCanvas: (kind) => openCanvas(CANVAS_OF_VIEW[kind]),
    look: matchLook,
    select: (selection) => selectText(selection, select),
    selectOnLoad: (selection) => selectText(selection, (source) => (pendingSelect = source))
  };

  const jumpToPeer = (target: { selection?: string; view?: ViewState }) => jumpTo(target, { route, shown, focus, size, custom, scheme: userScheme }, jumpEnv);

  let seeing = $state(false);

  async function seeInPreview(at: string) {
    seeing = true;
    await select(sourceFrom(at));
  }

  $effect(() => {
    if (!cms) {
      seeing = false;
    }
  });

  async function select(source: Source, instance = 0) {
    if (flowsCanvas && canvasUp) {
      await flowsCanvas.pickSource(source, instance);
      return;
    }
    bridge.reveal(source, instance);
    const found = await bridge.again(source, instance);
    if (found) {
      setSingle(found);
    }
  }

  async function selectRow(source: Source, instance: number, e?: MouseEvent) {
    const ref = refOf(source, instance);
    const click = e ? clickOf(e, isMac, Surface.Layers) : Click.Single;
    const next: Record<Click, () => Selection | null> = {
      [Click.Single]: () => null,
      [Click.Toggle]: () => toggle(selection, ref),
      [Click.Range]: () => extend(selection, ref, visibleRows(layers, layersOpen))
    };
    const chosen = next[click]();
    if (chosen) {
      applySelection(chosen);
      return;
    }
    await select(source, instance);
  }

  async function moveSelection(move: Move) {
    if (picked) {
      const moved = await bridge.move(picked.source, move);
      if (moved) {
        setSingle(moved);
      }
    }
  }

  async function selectParent() {
    const parent = picked ? await bridge.move(picked.source, Move.Parent) : null;
    setSingle(parent);
  }

  function selectSiblings() {
    const head = primary(selection);
    if (head) {
      applySelection({ refs: siblingsOf(layers, head), anchor: head });
    }
  }

  function moveLayer(from: Source, to: Source, place: Place) {
    if (place === Place.Inside) {
      toHost({ kind: ToHost.Structure, op: StructureOp.MoveInto, at: sourceText(from), to: sourceText(to), ...handoff(null) });
      return;
    }
    toHost({ kind: ToHost.Move, from: sourceText(from), to: sourceText(to), place, ...handoff(null) });
  }

  function moveUsage(file: string, from: string, to: string, place: Place) {
    toHost({ kind: ToHost.Structure, op: StructureOp.MoveUsage, at: `${file}:1:1`, usage: { from, to, place }, ...handoff(null) });
  }

  let addMenu = $state<{ x: number; y: number } | null>(null);
  let pluginsOpen = $state(false);
  let libraryOpen = $state(false);
  let workspaceView = $state<{ layout: WorkspaceLayout; projects: Project[]; current: string | null } | null>(null);
  let logoMenu = $state<LogoMenu>();
  let loosePage = $state<LogoPage | null>(null);
  const openMenuPage = (page: LogoPage) => (logoMenu ? logoMenu.openAt(page) : (loosePage = page));
  routinesPort.open = () => openMenuPage(LogoPage.Routines);
  const askInChat = () => {
    logoMenu?.close();
    loosePage = null;
    allChats();
  };
  const pickApp = (app: string) => ((url = ''), toHost({ kind: ToHost.PickApp, app, route }));

  $effect(() => {
    presence.peers = peers;
    presence.me = selfAvatar(account.email);
    presence.viewOnly = isViewOnly(account);
    presence.jump = jumpToPeer;
  });
  let appChoices = $state<{ apps: AppOffer[]; current: string | null } | null>(null);

  $effect(() => {
    if (appOffers.asked) {
      appOffers.asked = false;
      appChoices = { apps: appOffers.apps, current: appOffers.current };
    }
  });
  let revertNeeds = $state<Extract<ViewMessage, { kind: ToView.RevertNeeds }> | null>(null);
  let libraryItems = $state<LibraryEntry[]>([]);

  function openLibrary() {
    libraryOpen = true;
    toHost({ kind: ToHost.LibraryList });
  }

  function insertLibrary(id: string, target: Source, place: AddPlace) {
    toHost({ kind: ToHost.LibraryInsert, id, at: sourceText(target), place });
  }

  const libraryAt = $derived(libraryTarget(picked?.source ?? null, layers));

  const canvasFrameEl = () => {
    const frames = [...document.querySelectorAll<HTMLIFrameElement>('[data-testid=pages-canvas] [data-key] iframe[data-ready=true]')];

    return frames.find((el) => el.closest('[data-key]')?.getAttribute('data-key')?.startsWith(`${shownRoute}::`)) ?? frames[0] ?? null;
  };

  function askCanvasTree() {
    const el = canvasFrameEl();
    el?.contentWindow?.postMessage({ type: TREE }, new URL(el.src).origin);
  }

  function heardCanvasTree(event: MessageEvent) {
    const data = event.data;
    if (!chatLayout || !canvasUp || event.source !== canvasFrameEl()?.contentWindow || data?.focus) {
      return;
    }
    data?.type === TREE_RESULT && (layers = data.tree);
    data?.type === TREE_PATCH && askCanvasTree();
  }

  $effect(() => {
    shownRoute;
    previewGeneration;
    if (!chatLayout || !canvasUp) {
      return;
    }
    const timers = [500, ...TREE_RETRY_MS].map((wait) => setTimeout(askCanvasTree, wait));

    return () => timers.forEach(clearTimeout);
  });

  let placing = $state<Placing | null>(null);

  function insertPlaced(what: Placing, target: Source) {
    placing = null;
    if (what.kind === PickKind.Library) {
      insertLibrary(what.id, target, AddPlace.After);
      return;
    }
    toHost({ kind: ToHost.ComponentInsert, file: what.row.file, name: what.row.name, at: sourceText(target), place: AddPlace.After });
  }

  function pickToInsert(what: Placing) {
    picked ? insertPlaced(what, picked.source) : (placing = what);
  }

  $effect(() => {
    const target = picked?.source;
    const waiting = untrack(() => placing);
    waiting && target && untrack(() => insertPlaced(waiting, target));
  });

  $effect(() => {
    add.open && add.tab === AddTab.Library && untrack(() => toHost({ kind: ToHost.LibraryList }));
    add.open && untrack(() => toHost({ kind: ToHost.Components }));
    add.open || (placing = null);
  });

  $effect(() => {
    where.pick = picked;
    where.onselect = (source) => void select(source, 0);
  });

  function insertPicked(id: string) {
    if (!libraryAt) {
      return;
    }
    insertLibrary(id, libraryAt.target, libraryAt.place);
    libraryOpen = false;
  }

  let pluginPopover = $state<{ plugin: string; popover: string; title: string; x: number; y: number } | null>(null);

  function openPopover(id: string) {
    const opens = popoverOf(plugins.addMenu, id);
    if (opens && addMenu) {
      pluginPopover = { ...opens, x: addMenu.x, y: addMenu.y };
    }
  }

  function pickAdd(id: string) {
    if (id === LIBRARY_ID) {
      openLibrary();
      return;
    }
    openPopover(id);
    if (runPluginItem(id, picked?.source ?? null)) {
      return;
    }
    if (id === StructureOp.AddItem) {
      restructure(StructureOp.AddItem);
      return;
    }
    addElement(id as AddKind);
  }

  function openAddMenu(x: number, y: number) {
    addMenu = { x, y };
  }

  function insertElement(kind: AddKind, target: Source, place: AddPlace) {
    const at = sourceText(target);
    toHost(kind === AddKind.Image ? { kind: ToHost.AddImage, at, place } : { kind: ToHost.Structure, op: StructureOp.Add, at, add: { kind, place }, ...handoff(null) });
  }

  function pasted(e: ClipboardEvent) {
    const html = e.clipboardData?.getData(HTML_TYPE) ?? '';
    if (!picked || editing || canvasShown || mode !== Mode.Design || typingIn(e.target as HTMLElement | null) || !html.includes(FIGMA_MARK)) {
      return;
    }

    e.preventDefault();
    toHost({ kind: ToHost.FigmaPaste, at: sourceText(picked.source), html });
  }

  function addElement(kind: AddKind, place = AddPlace.Auto) {
    if (picked) {
      insertElement(kind, picked.source, place);
    }
  }

  let addSpot = $state<InsertSpot | null>(null);
  let spotAsked = 0;

  const addDrag = (e: DragEvent) => (e.dataTransfer?.types.includes(ADD_DRAG_TYPE) || e.dataTransfer?.types.includes(LIBRARY_DRAG_TYPE) || e.dataTransfer?.types.includes(COMPONENT_DRAG)) ?? false;

  async function overAdd(e: DragEvent) {
    if (!addDrag(e)) {
      return;
    }
    e.preventDefault();
    const asked = ++spotAsked;
    const at = pagePoint(e);
    const target = await bridge.at(at.x, at.y);
    const owner = target?.ancestors.at(-1);
    const parent = owner ? await bridge.again(owner.source) : null;
    if (asked === spotAsked) {
      addSpot = target ? insertSpot(target, parent, at) : null;
    }
  }

  function dropAdd(e: DragEvent) {
    if (!addDrag(e)) {
      return;
    }
    e.preventDefault();
    spotAsked++;
    const kind = e.dataTransfer?.getData(ADD_DRAG_TYPE) as AddKind;
    const library = e.dataTransfer?.getData(LIBRARY_DRAG_TYPE);
    const spot = addSpot;
    const component = e.dataTransfer ? draggedComponent(e.dataTransfer) : null;
    addSpot = null;
    addMenu = null;
    if (component && spot) {
      toHost({ kind: ToHost.ComponentInsert, ...component, at: sourceText(spot.target), place: spot.place });
      return;
    }
    if (library && spot) {
      insertLibrary(library, spot.target, spot.place);
      return;
    }
    const dropped = kind && spot ? pluginDrop(kind, spot) : null;
    if (dropped) {
      plugins.host.menu(dropped.plugin, dropped.item, dropped.target, dropped.place);
      return;
    }
    if (kind && spot) {
      insertElement(kind, spot.target, spot.place);
    }
  }

  async function openLayerMenu(source: Source, instance: number, at: { x: number; y: number }) {
    if (!contains(selection, refOf(source, instance))) {
      await select(source, instance);
    }
    menu = { x: at.x, y: at.y, where: Where.Layers };
  }

  function nameLayer(source: Source, name: string) {
    toHost({ kind: ToHost.Attribute, at: sourceText(source), name: NAME_ATTR, value: name.replace(UNSAFE_IN_NAME, '').trim() });
  }

  function layerAdd(kind: AddKind, source: Source, place: AddPlace) {
    addMenu = null;
    insertElement(kind, source, place);
  }

  const targetsOf = () => selection.refs.map((r) => ({ at: sourceText(r.source), instance: r.instance }));

  function restructureMany(op: StructureOp, wrap?: WrapTag) {
    toHost({ kind: ToHost.StructureMany, op, targets: targetsOf(), wrap, ...handoff(null) });
    if (op === StructureOp.Delete) {
      setSingle(null);
    }
  }

  function wrapWith(tag: WrapTag) {
    if (several) {
      restructureMany(StructureOp.Wrap, tag);
      return;
    }
    if (picked) {
      toHost({ kind: ToHost.Structure, op: StructureOp.Wrap, at: sourceText(picked.source), instance: picked.instanceIndex, wrap: tag, ...handoff() });
    }
  }

  let mount = $state<Mounted | null>(null);
  let usageAsked = false;
  let showGrid = $state(false);
  let projectImages = $state<string[]>([]);
  let projectPreviews = $state<Record<string, string>>({});
  const propEnv = $derived({ palette, routes: pages.map((page) => page.route), images: projectImages, previews: projectPreviews, components: projectComponents.map((row) => row.name) });
  const variants = $derived(variantsOf(mount?.controls ?? []));

  function askUsageProps() {
    const ask = focus && !usageAsked ? readAskOf(focus) : null;
    if (ask) {
      usageAsked = true;
      toHost({ kind: ToHost.ReadProps, ask });
    }
  }

  function sendProps() {
    if (mount) {
      bridge.mountProps($state.snapshot(mount.values), showGrid ? $state.snapshot(variants.variants) : null);
    }
  }

  const propsChanged = propTally();
  let focusReported = false;

  function reportFocusOpened(mode: FocusMode) {
    if (focusReported) {
      return;
    }
    focusReported = true;
    toHost({ kind: ToHost.Usage, event: WebviewUsage.FocusOpened, dims: { variant: 'focus', mode } });
  }

  function reportPropsChanged() {
    propsChanged.drain().forEach((dims) => toHost({ kind: ToHost.Usage, event: WebviewUsage.FocusPropsChanged, dims }));
  }

  function setProp(name: string, value: PropValue | undefined) {
    if (!mount) {
      return;
    }
    const control = mount.controls.find((c) => c.name === name);
    if (control) {
      propsChanged.add(control.kind);
    }
    const { [name]: _, ...rest } = mount.values;
    mount = { ...mount, values: value === undefined ? rest : { ...rest, [name]: value }, touched: mount.touched.includes(name) ? mount.touched : [...mount.touched, name], dynamic: mount.dynamic.filter((d) => d !== name) };
    sendProps();
  }

  function applyInitialProps() {
    const wanted = initialProps;
    initialProps = null;
    wanted && Object.entries(wanted).forEach(([name, value]) => setProp(name, value));
  }

  function setGrid(on: boolean) {
    showGrid = on;
    if (on) {
      toHost({ kind: ToHost.Usage, event: WebviewUsage.FocusVariantsShown });
    }
    sendProps();
  }

  let focus = $state<Focus | null>(null);

  const applyPlan = $derived(focus && mount ? applyAskOf({ focus, controls: mount.controls, values: mount.values, touched: mount.touched }) : null);

  function applyToPage() {
    if (applyPlan) {
      const { skipped: _skipped, ...ask } = $state.snapshot(applyPlan);
      toHost({ kind: ToHost.ApplyProps, ask });
    }
  }
  let viewing = $state<View>(View.Page);
  let reopening = false;

  function lastSession(): LastSession {
    return { leftTab: leftTab as LeftTab, scheme: userScheme, theme: themeName, component: focus && viewing === View.Focus ? { name: focus.name, file: focus.source.file } : null };
  }

  const TAB_LIST: Record<LeftTab, (() => void) | null> = {
    [LeftTab.Layers]: () => (toHost({ kind: ToHost.Routes }), focus ? exitFocus() : returnToPage()),
    [LeftTab.Pages]: null,
    [LeftTab.Components]: () => toHost({ kind: ToHost.Components }),
    [LeftTab.Comments]: null
  };

  function returnToPage() {
    const target = pageFocus ?? pagedRoute();
    if (target === null || !PAGE_MODES.has(editorMode) || shown === ViewKind.PagesCanvas) {
      return;
    }
    openFromCanvas({ route: target, size });
  }

  const listTab = (tab: string) => TAB_LIST[tab as LeftTab]?.();

  function reopen(session: LastSession) {
    leftTab = session.leftTab === LeftTab.Pages ? LeftTab.Layers : session.leftTab;
    listTab(leftTab);
    userScheme = session.scheme;
    themeName = session.theme ?? themeName;
    if (!session.component) {
      return;
    }

    focus = componentFocus(session.component);
    viewing = View.Focus;
    bridge.useFocus(true);
  }

  function syncView() {
    bridge.mode(mode);
    showTheme();
    bridge.tree();
    bridge.palette();
    untrack(() => picked && elementState !== ElementState.Default && bridge.force(picked.source, elementState));
    refresh();
    untrack(rebindPage);
  }

  function showTab(next: View) {
    if (!focus || next === viewing) {
      return;
    }
    viewing = next;
    savePrefs();
    bridge.useFocus(next === View.Focus);
    bridge.focus(focus.source, next === View.Focus, focus.index, focus.alone);
    syncView();
  }

  let rootPick = RootPick.Idle;
  let focusFrom: string | null = null;

  function askFocusRoot() {
    if (rootPick !== RootPick.Entering) {
      return;
    }
    rootPick = RootPick.Mounted;
    bridge.tree();
  }

  function pickFocusRoot() {
    const root = layers[0]?.source;
    if (rootPick !== RootPick.Mounted || !root) {
      return;
    }
    rootPick = RootPick.Idle;
    mode !== Mode.Design && chooseTool(Mode.Design);
    void select(root);
  }

  function holdFocusTab() {
    if (sideTab === SideTab.Page) {
      return;
    }
    const page = workTabs.find((tab) => tab.kind === SideTab.Page) ?? newTab(SideTab.Page, null, TABS[SideTab.Page].label);
    workTabs.includes(page) || (workTabs = [...workTabs, page]);
    workTab = page.id;
    sideTab = SideTab.Page;
  }

  function showFocusTab() {
    if (!focus || focusUp) {
      return;
    }
    if (liveFrame && bridged) {
      focusFrom = sideTab === SideTab.Page ? null : workTab;
      rootPick = RootPick.Entering;
      holdFocusTab();
      setSingle(null);
      showView(ViewKind.Focus);
      bridge.focus(focus.source, true, focus.index, focus.alone);
      return;
    }
    const from = focusFrom;
    const edited = mount ? Object.fromEntries(mount.touched.map((name) => [name, mount!.values[name]])) : undefined;
    enterFocus({ ...$state.snapshot(focus), props: $state.snapshot(edited) });
    focusFrom = from;
  }

  function closeFocusTab() {
    const from = workTabs.find((tab) => tab.id === focusFrom);
    exitFocus();
    from && activateWork(from);
  }

  function selectWork(tab: WorkTab) {
    if (focusUp && tab.id === workTab) {
      setSingle(null);
      showTab(View.Page);
      showView(ViewKind.PagesCanvas);
      return;
    }
    activateWork(tab);
  }

  function enterFocus(next: Focus | null) {
    if (!next) {
      return;
    }
    if (chatLayout) {
      focusFrom = sideTab === SideTab.Page ? null : workTab;
      rootPick = RootPick.Entering;
      holdFocusTab();
    }
    reportPropsChanged();
    focusReported = false;
    canvasShown = null;
    focus = next;
    initialProps = next.props ?? null;
    viewing = View.Focus;
    reopening = false;
    mount = null;
    showGrid = false;
    usageAsked = false;
    transparentCanvas = false;
    setSingle(null);
    bridge.useFocus(true);
    bridge.focus(next.source, true, next.index, next.alone);
    bridge.zoom({ mode: 'set', value: REAL_SIZE });
    savePrefs();
  }

  function exitFocus() {
    if (!focus) {
      return;
    }
    reportPropsChanged();
    const wasFocused = viewing === View.Focus;
    focus = null;
    mount = null;
    showGrid = false;
    usageAsked = false;
    transparentCanvas = false;
    viewing = View.Page;
    bridge.useFocus(false);
    bridge.focus(null);
    savePrefs();
    if (wasFocused) {
      returnToPage();
      void tick().then(() => bridge.focus(null));
      syncView();
    }
  }

  const COMPONENTS_CANVAS_RELEASED = false;

  const CANVAS_VIEW: Record<CanvasKind, ViewKind> = { [CanvasKind.Pages]: ViewKind.PagesCanvas, [CanvasKind.Components]: ViewKind.ComponentsCanvas };
  const pageViewShown = $derived(canvasShown === CanvasKind.Pages && pageFocus !== null);
  const barDocked = $derived(pageViewShown && VIEW_MODES[pageView.mode].bar === BottomBar.Docked);
  const navShown = $derived(!pageViewShown);
  $effect(() => {
    address = shownRoute;
  });
  const shown = $derived(canvasShown ? CANVAS_VIEW[canvasShown] : focus && viewing === View.Focus ? ViewKind.Focus : ViewKind.Editor);
  const focusUp = $derived(shown === ViewKind.Focus && sideTab === SideTab.Page);
  const boardUp = $derived(!noTabs && boardUpAt(editorMode, boardOf(boards.open) ? boards.open : null));
  $effect.pre(() => {
    pageHeightShown = shown === ViewKind.PagesCanvas && pageFocus !== null && active === SwitchMode.Design && !boardUp && !phone && pageView.mode === PageMode.Canvas;
  });
  const viewsPage = $derived(shown === ViewKind.Editor && seoRoute !== null);
  const tabShown = $derived(elementTab === ElementTab.Seo && !viewsPage ? ElementTab.Style : elementTab);
  const branchNow = $derived(branch.view ? (triggerOf(branch.view)?.text ?? null) : null);
  $effect.pre(() => {
    editorMode = modeAfterView(shown, editorMode, pageFocus !== null);
  });
  const bare = $derived(chromeOf(shown) === Chrome.Bare);
  const slim = $derived(row.topBar === TopBar.Git || (bare && shown !== ViewKind.PagesCanvas));
  const beside = $derived(besideOf(shown));
  const canvasUp = $derived(!noTabs && shown === ViewKind.PagesCanvas && !boardUp && active !== SwitchMode.Boards);
  let heldFocus = $state<string | null>(null);
  let heldProject = '';
  $effect.pre(() => {
    const kept = heldProject === project ? untrack(() => heldFocus) : null;
    heldProject = project;
    heldFocus = canvasUp && pageFocus !== null ? pageFocus : kept;
  });
  const canvasStowed = $derived(chatLayout && heldFocus !== null && (!canvasUp || sideTab !== SideTab.Page));
  const focusKept = $derived(chatLayout && focus !== null && frameGeneration === previewGeneration);
  const frameUp = $derived(focusKept || (!bare && !(canvasStowed && FRAMELESS_IN_CHAT.has(active))));
  const viewTabs = $derived(tabsOf({ focus: focus?.name ?? null, components: componentsOpen }, shown));

  const SHOW_VIEW: Record<ViewKind, () => void> = {
    [ViewKind.Editor]: () => ((canvasShown = null), showTab(View.Page)),
    [ViewKind.PagesCanvas]: () => openCanvas(CanvasKind.Pages),
    [ViewKind.ComponentsCanvas]: () => (canvasShown = CanvasKind.Components),
    [ViewKind.Focus]: () => ((canvasShown = null), showTab(View.Focus))
  };

  const CLOSE_VIEW: Record<ViewKind, () => void> = {
    [ViewKind.Editor]: () => undefined,
    [ViewKind.PagesCanvas]: () => undefined,
    [ViewKind.ComponentsCanvas]: () => closeCanvas(CanvasKind.Components),
    [ViewKind.Focus]: exitFocus
  };

  const showView = (kind: ViewKind) => SHOW_VIEW[kind]();
  const closeView = (kind: ViewKind) => CLOSE_VIEW[kind]();


  let reportedViews = '';

  $effect(() => {
    if (viewsAt !== Presentation.ShellTabs) {
      return;
    }
    const state = chatLayout
      ? {
          tabs: tabOrdered(barTabs).map(({ id, title, pinned, kind, views }) => ({ id, title, closable: !pinned, kind, split: Boolean(views), pinned })),
          active: groupNow?.id ?? fullLayout.shown,
          branch: branchNow,
          mainBranch: treesState.view?.base ?? null
        }
      : { tabs: shellTabsOf(viewTabs).map(({ id, title, closable }) => ({ id, title, closable })), active: shown };
    if (chatLayout && (!workReady || !tabsApplied)) {
      return;
    }
    const signature = JSON.stringify(state);
    if (signature === reportedViews) {
      return;
    }
    reportedViews = signature;
    desktopShell?.views?.(state);
  });

  const sendView = viewSender((view) => toHost({ kind: ToHost.View, at: view }));

  $effect(() => {
    const view = viewOfState({ route, shown, focus, size, custom, scheme: userScheme });
    const crowded = peers.length > 0;
    untrack(() => (crowded ? sendView.push(view) : sendView.reset()));
  });

  desktopShell?.onShow?.((id) => showView(id as ViewKind));
  desktopShell?.onClose?.((id) => closeView(id as ViewKind));

  function detach() {
    if (picked?.component) {
      toHost({ kind: ToHost.Detach, at: sourceText(picked.source), usage: sourceText(picked.component), which: picked.usage });
    }
  }

  let impact = $state<Impact | null>(null);
  let impactId = 0;

  $effect(() => {
    void pickedAt;
    classesState.targetKey = null;
  });
  let held = $state<Held | null>(null);
  let heldRest = $state<Held[]>([]);

  function heldIn(incoming: Held) {
    const next = lineUp({ current: held, rest: heldRest }, incoming);
    held = next.current;
    heldRest = next.rest;
  }

  function heldNext() {
    const next = afterAnswer({ current: held, rest: heldRest });
    held = next.current;
    heldRest = next.rest;
  }

  const heldHere = $derived(held !== null && picked !== null && !isElsewhere(held, sourceText(picked.source)));
  const heldElsewhere = $derived(held !== null && !heldHere);

  const impactAsk = $derived(
    picked ? { at: sourceText(picked.source), scope, cls: classTarget ?? undefined, inner: picked.inner, page: picked.page, state: writtenState, breakpoint: target, theme: writtenThemeName } : null
  );
  const impactKey = $derived(JSON.stringify(impactAsk));

  $effect(() => {
    const ask: ImpactAsk | null = JSON.parse(impactKey);
    if (!ask) {
      impact = null;
      return;
    }
    toHost({ kind: ToHost.Impact, id: ++impactId, ask });
  });

  function waitForHost() {
    const waiting = picked;
    hostWait({
      set: (run, ms) => void setTimeout(run, ms),
      current: () => problem?.text,
      goBack: () => {
        if (waiting) {
          bridge.clear(waiting.source, writtenState);
          refresh();
        }
      },
      say: (text) => (problem = { text })
    }).start();
  }

  let leavingHeld = $state(false);

  const phoneAsking = $derived(held && heldHere ? { words: phoneWords(held, impact), leaving: leavingHeld, onall: allHeld, onhere: elementHeld, oncancel: cancelHeld } : null);

  function closeElementSheet() {
    if (held && heldHere) {
      leavingHeld = true;
      return;
    }
    setSingle(null);
  }

  $effect(() => {
    held === null && (leavingHeld = false);
  });

  $effect(() => {
    if (held === null) {
      return;
    }
    const keep = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', keep);

    return () => window.removeEventListener('beforeunload', keep);
  });

  function applyHeld() {
    if (held) {
      toHost(applyMessage(held));
      heldNext();
    }
  }

  function allHeld() {
    if (held) {
      toHost(allMessage(held));
      heldNext();
    }
  }

  function elementHeld() {
    const message = held && elementMessage(held);
    if (message) {
      toHost(message);
      heldNext();
    }
  }

  function cancelHeld() {
    if (!held) {
      return;
    }
    bridge.clear(sourceOfHeld(held), writtenState);
    heldNext();
    refresh();
  }

  function muteHeld() {
    toHost(muteMessage());
    applyHeld();
  }

  function showInFlows() {
    if (!picked) {
      return;
    }
    pickSwitch(SwitchMode.Flows);
    landing = { kind: FocusKind.Source, route: routeOf(lastPath, url), file: picked.source.file, line: picked.source.line };
  }

  function askWith(slug: string) {
    askSlug = slug;
    quickTick++;
  }

  function pickMenu(id: string) {
    if (runPluginItem(id, picked?.source ?? null)) {
      return;
    }
    const chosen = pickedOf(id);
    const run: Record<Command, () => void> = {
      [Command.Copy]: copyForAgent,
      [Command.Structure]: () => chosen.command === Command.Structure && restructure(chosen.op),
      [Command.Add]: () => chosen.command === Command.Add && addElement(chosen.kind, chosen.place),
      [Command.Wrap]: () => chosen.command === Command.Wrap && wrapWith(chosen.tag),
      [Command.Detach]: detach,
      [Command.Focus]: () => picked && viewing === View.Page && enterFocus(focusOf(picked)),
      [Command.CompareComponent]: compareSelected,
      [Command.Content]: addToContent,
      [Command.Flows]: showInFlows,
      [Command.Ask]: () => chosen.command === Command.Ask && askWith(chosen.slug)
    };
    run[chosen.command]();
  }

  let aiContext = $state<string | null>(null);
  let flowsContext = $state<string | null>(null);
  let proposalContext = $state<string | null>(null);
  let pendingProposalEdit = $state<PendingProposalEdit | null>(null);
  const boardContext = $derived(boardUp ? boardContextOf(boardOf(boards.open)!, boards.selected, (item) => BOARD_VIEWS[item.kind].name(item)) : null);
  const staticRoutes = $derived(listedPages.filter((page) => !page.dynamic).map((page) => page.route));
  const chatOffer = $derived(proposalContext === null && boardContext !== null && boards.selected.length === 0 ? boardOffer(boardOf(boards.open ?? '') ?? undefined, staticRoutes) : null);
  const chatContext = $derived(usedFrame !== null ? seenIn(usedFrame).context : proposalContext ?? boardContext ?? (shown === ViewKind.PagesCanvas && flowsContext !== null ? flowsContext : aiContext === null ? null : withImpact(aiContext, impact)));

  function clearProposalContext(reason: ContextClearReason) {
    if (reason === ContextClearReason.Sent && pendingProposalEdit) {
      toHost(withdrawMessage(pendingProposalEdit));
    }
    proposalContext = null;
    pendingProposalEdit = null;
  }

  let flowsDetails = $state(true);

  function menuInFlows(pick: Pick, at: { x: number; y: number }) {
    setSingle(pick);
    menu = { x: at.x, y: at.y, where: Where.Preview };
  }

  function adoptInside(key: string): boolean {
    const frame = insideFrameOf(key);
    frame && bridge.adopt(frame);

    return frame !== null;
  }

  $effect(() => {
    const inside = boards.inside;
    if (inside === null || untrack(() => adoptInside(inside))) {
      return;
    }
    const timer = setInterval(() => adoptInside(inside) && clearInterval(timer), ADOPT_POLL_MS);

    return () => clearInterval(timer);
  });

  async function pickInBoard(at: { x: number; y: number } | null) {
    const hit = at ? await unlockedAt(at) : null;
    setSingle(hit);
  }

  let litAsked = 0;
  async function litInBoard(at: { x: number; y: number } | null) {
    const asked = ++litAsked;
    const hit = at ? await bridge.at(at.x, at.y) : null;
    asked === litAsked && (boards.lit = hit && passThrough(hit, lockedNow) ? hit : null);
  }

  const ENTER_TIMEOUT_MS = 10000;

  async function enterFrame(key: string): Promise<boolean> {
    if (boardOf(boards.open)?.items.find((one) => one.id === key)?.locked) {
      return false;
    }
    if (boards.inside === key && insideFrameOf(key)?.getAttribute('data-ready') === 'true') {
      return true;
    }
    boards.selected = [key];
    boards.inside = key;
    revealItem(key);
    const deadline = Date.now() + ENTER_TIMEOUT_MS;
    while (Date.now() < deadline) {
      if (insideFrameOf(key)?.getAttribute('data-ready') === 'true') {
        adoptInside(key);

        return true;
      }
      await new Promise((done) => setTimeout(done, ADOPT_POLL_MS));
    }

    return false;
  }

  const revealsElement = (key: string): boolean => boardOf(boards.open)?.items.find((one) => one.id === key)?.kind === ItemKind.View;

  const frameBox = (key: string, rect: { x: number; y: number; width: number; height: number }) => {
    const item = boardOf(boards.open)?.items.find((one) => one.id === key);

    return item ? { x: item.x + rect.x, y: item.y + rect.y, w: rect.width, h: rect.height } : null;
  };

  const innerActions: InnerActions = {
    select: async (item, source, instance, e) => {
      if (!(await enterFrame(item))) {
        return;
      }
      await selectRow(source, instance, e);
      const box = picked && frameBox(item, picked.rect);
      box && revealItem(item, revealsElement(item) ? box : null);
    },
    edit: async (item, source, instance) => {
      if (!(await enterFrame(item))) {
        return;
      }
      await selectRow(source, instance);
      picked && editInCanvas({ x: picked.rect.x + picked.rect.width / 2, y: picked.rect.y + picked.rect.height / 2 });
    },
    hover: (item, source, instance) => {
      if (!item || !source || boards.inside !== item) {
        boards.lit = null;

        return;
      }
      void hoverLayer(source, instance).then(() => (boards.lit = hover));
    },
    move: moveLayer,
    remove: deleteRow,
    name: nameLayer,
    toggle: toggleFlag,
    context: async (item, source, instance, at) => {
      (await enterFrame(item)) && (await openLayerMenu(source, instance, at));
    }
  };

  async function frameImage(item: Item, scale: number): Promise<string | null> {
    const page = boards.open ? frameShotUrlOf(url || null, boards.open, item) : null;
    const capture = desktopShell?.capturePage;
    const desktop = page && capture ? () => capture({ url: page, width: item.w, height: item.h, scale }) : null;

    return framePicture(desktop, async () => {
      shotFrame = item.id;
      try {
        return await bridge.capture(null, 0, { selector: COMPONENT_ROOT, fit: exportScaleFit(item, scale) });
      } finally {
        shotFrame = null;
      }
    });
  }

  const frameShotOf = (item: Item) => (item.kind === ItemKind.View ? viewImage(item) : frameImage(item, 1));
  const viewNoteOf = (item: Item) => {
    const run = views.runs[item.id];

    return run ? (noteOf(run) && `${viewName(item)}: ${noteOf(run)}`) : '';
  };

  const frameShotUrl = (board: string, id: string): string | null => {
    const item = boardOf(board)?.items.find((one) => one.id === id);

    return item ? frameShotUrlOf(url || null, board, item) : null;
  };

  async function exportFrame(id: string, scale: number) {
    const item = boardOf(boards.open)?.items.find((one) => one.id === id);
    const board = boards.open;
    if (!item || !board || boards.exporting) {
      return;
    }
    boards.exporting = id;
    const save = desktopShell?.savePng;
    const done = await exportPicture({
      name: `${id}@${scale}x.png`,
      picture: () => frameImage(item, scale),
      keep: async (png) => saveExport(board, id, scale, png, !save),
      choose: save ? (name, png) => save({ name, png }) : null
    });
    boards.exporting = null;
    if (done.end === ExportEnd.Failed) {
      showToast(done.reason);
    }
    if (done.end === ExportEnd.Saved) {
      const reveal = done.revealable ? desktopShell?.reveal : undefined;
      showToast(`Saved ${done.file}`, reveal ? { label: 'Show in folder', run: () => reveal(done.file) } : null);
    }
  }

  function pickedInCanvas(pick: Pick | null, card: string | null, all: Pick[]) {
    if (!canvasUp) {
      return;
    }
    card && card !== pickedCard && (reach = homeReach(shell));
    pickedCard = card ?? pickedCard;
    const was = selection;
    setSingle(pick);
    selection = keepAnchor(selectionFrom(all.map((one) => refOf(one.source, one.instanceIndex))), was);
  }

  function editInCanvas(at: { x: number; y: number }) {
    beginText();
    editing = true;
    pageFrame()?.focus();
    bridge.mode(Mode.Design);
    bridge.editText(at.x, at.y);
  }

  const ADOPT_POLL_MS = 200;
  const activeCard = $derived(shown === ViewKind.PagesCanvas && pageFocus !== null ? cardOf(pageView, pageFocus, pickedCard) : null);

  $effect(() => {
    void pageView.mode;
    untrack(() => (pickedCard = null));
  });

  function adoptReady(): boolean {
    const card = pageFrame();
    if (card?.getAttribute('data-ready') !== 'true') {
      return false;
    }
    bridge.adopt(card);

    return true;
  }

  $effect(() => {
    if (activeCard === null || untrack(adoptReady)) {
      return;
    }
    const timer = setInterval(() => adoptReady() && clearInterval(timer), ADOPT_POLL_MS);

    return () => clearInterval(timer);
  });

  function replayPreview(key: string) {
    if (injected && key === activeCard) {
      bridge.preview(injected.source, injected.css, injected.inner, injected.state);
    }
  }

  function pickedInFlows(text: string | null) {
    flowsContext = text;
  }

  const whereText = $derived.by(() => {
    const facts = { [WhereField.Page]: shownRoute, [WhereField.Collection]: dataMode ? (dataAt?.id ?? null) : cmsAt.kind === CollectionKind.Entries ? cmsAt.id : cmsAt.kind, ...viewFacts.all };

    return JSON.stringify(viewContext(active, facts));
  });

  $effect(() => {
    toHost({ kind: ToHost.Where, where: JSON.parse(whereText) });
  });

  const shoot = (selection: boolean) => bridge.capture(selection && picked ? picked.source : null, picked?.instanceIndex);

  const visualScope = $derived(activeCard ?? String(size));
  const instanceOfText = (text: string) => (picked && sourceText(picked.source) === text ? picked.instanceIndex : 0);
  const CHANGE_PICTURE_ELEMENTS = 400;
  const visualCapture = visualShots({
    shoot: async (text) => {
      const source = sourceOfText(text);
      return source ? bridge.capture(source, instanceOfText(text), { limit: CHANGE_PICTURE_ELEMENTS }) : null;
    },
    found: async (text) => {
      const source = sourceOfText(text);
      return source ? (await bridge.again(source, instanceOfText(text))) !== null : false;
    },
    wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    keep: (change, before, after) => void downscaledPair({ before, after }).then((pair) => toHost({ kind: ToHost.VisualShots, change, ...pair }))
  });
  onWrite((at) => visualCapture.writing(at, visualScope));

  $effect(() => {
    const at = picked ? sourceText(picked.source) : null;
    const scope = visualScope;
    if (!bridged) {
      return;
    }

    return editPicture.want(() => void visualCapture.baseline(at, scope));
  });

  function applySuggestion(id: number) {
    const row = changes.find((change) => change.id === id);
    const review = row?.review;
    if (!row || review?.state !== ReviewState.Done || review.verdict.kind !== VerdictKind.Issue || !review.verdict.suggestion) {
      return;
    }
    askAiAbout(suggestionPrompt({ prop: row.prop, value: row.value, at: row.at, reason: review.verdict.reason, suggestion: review.verdict.suggestion }));
  }

  async function agentText(): Promise<string | null> {
    if (!picked) {
      return null;
    }
    const picks = several ? (await Promise.all(selection.refs.map((r) => bridge.again(r.source, r.instance)))).filter((p): p is Pick => p !== null) : [picked];
    return agentContexts(picks, agentView(), scope);
  }

  const agentView = (): AgentView => ({
    route,
    width: Math.round(fit.width),
    breakpoint: size === Size.Full ? undefined : reachBadge,
    theme: themeName === DEFAULT_THEME ? undefined : themeName,
    scheme: shownScheme === Scheme.Light || shownScheme === Scheme.Dark ? shownScheme : undefined,
    state: elementState === ElementState.Default ? undefined : elementState,
    focus: focus && viewing === View.Focus ? { name: focus.name, source: focus.source } : undefined,
    version: version ?? undefined
  });

  function handoff(pick: Pick | null = picked) {
    return {
      route,
      viewport: pick?.viewport ?? Math.round(fit.width),
      ...(pick ? { selector: selectorOf(pick) } : {})
    };
  }

  async function copySession() {
    toHost({ kind: ToHost.Usage, event: WebviewUsage.CopyForAgent });
    const text = sessionPrompt(handoffLines(changes, cloud.comments, route), { page: route, viewport: Math.round(fit.width) });
    if (inVscode) {
      toHost({ kind: ToHost.Copy, text });
    } else {
      void navigator.clipboard?.writeText(text);
    }
    showToast('Copied for your agent');
  }

  async function copyForAgent() {
    toHost({ kind: ToHost.Usage, event: WebviewUsage.CopyForAgent });
    const text = await agentText();
    if (text === null) {
      return;
    }
    if (inVscode) {
      toHost({ kind: ToHost.Copy, text });
    } else {
      void navigator.clipboard?.writeText(text);
    }
    showToast('Copied for your agent');
  }

  let quickTick = $state(0);
  const quickRect = $derived(picked && mode === Mode.Design && bridged && !cms ? unionOf([picked, ...others].map((p) => p.rect)) : null);

  $effect(() => {
    pickedAt;
    route;
    size;
    themeName;
    userScheme;
    elementState;
    focus;
    viewing;
    version;
    void agentText().then((text) => (toHost({ kind: ToHost.Context, text }), (aiContext = text ?? agentContexts([], agentView()))));
  });

  function restructure(op: StructureOp) {
    if (several) {
      restructureMany(op);
      return;
    }
    if (!picked) {
      return;
    }
    toHost({ kind: ToHost.Structure, op, at: sourceText(picked.source), instance: picked.instanceIndex, ...handoff() });
    if (op === StructureOp.Delete) {
      setSingle(null);
    }
  }

  const phoneStructure: Partial<Record<StructureOp, () => void>> = {
    [StructureOp.Wrap]: () => wrapWith(WrapTag.Div),
    [StructureOp.Delete]: () => (restructure(StructureOp.Delete), showToast('Deleted', { label: 'Undo', run: () => toHost({ kind: ToHost.Undo }) }))
  };
  const structureOnPhone = (op: StructureOp) => (phoneStructure[op] ?? (() => restructure(op)))();

  function deleteRow(source: Source, instance: number) {
    if (several || (picked && sourceText(picked.source) === sourceText(source) && picked.instanceIndex === instance)) {
      restructure(StructureOp.Delete);
      return;
    }
    toHost({ kind: ToHost.Structure, op: StructureOp.Delete, at: sourceText(source), instance, ...handoff(null) });
  }

  function pickFont(font: FontChoice) {
    if (!picked) {
      return;
    }
    const css = fontCss(font.family);
    bridge.preview(picked.source, { fontFamily: css });
    if (several) {
      const row = ROWS.find((r) => r.name === 'font-family')!;
      selectedPicks().forEach((each) => bridge.preview(each.source, { fontFamily: css }));
      toHost({ kind: ToHost.EditMany, asks: multiAsksOf(selectedPicks().map(marked), row, font.family, undefined, askContext), google: font.google });
      return;
    }
    toHost({ kind: ToHost.Font, google: font.google, ask: { at: sourceText(picked.source), prop: LiveProp.Class, family: ClassFamily.FontFamily, value: `font-['${font.family.replace(/\s+/g, '_')}']`, css: { 'font-family': css }, rem: picked.rem, viewport: picked.viewport, scope, breakpoint: target, theme: writtenThemeName } });
  }

  const SHORTCUTS: Partial<Record<Shortcut, () => void>> = {
    [Shortcut.Delete]: () => restructure(StructureOp.Delete),
    [Shortcut.Duplicate]: () => restructure(StructureOp.Duplicate),
    [Shortcut.Wrap]: () => wrapWith(WrapTag.Div),
    [Shortcut.Unwrap]: () => restructure(StructureOp.Unwrap),
    [Shortcut.Siblings]: selectSiblings,
    [Shortcut.Copy]: copyForAgent,
    [Shortcut.Escape]: selectParent
  };

  const copying = () => Boolean(window.getSelection()?.toString());

  const CANVAS_HIT = '[data-testid="canvas-open"]';

  function runShortcut(e: KeyboardEvent, shortcut: Shortcut | null): boolean {
    const live = picked && mode === Mode.Design && !editing && !typing(e);
    if (!shortcut || !live || (needsBareFocus(shortcut) && e.target instanceof HTMLButtonElement && !e.target.matches(CANVAS_HIT)) || (shortcut === Shortcut.Copy && copying())) {
      return false;
    }
    e.preventDefault();
    const move = MOVES[shortcut];
    if (move) {
      moveSelection(move);
      return true;
    }
    SHORTCUTS[shortcut]?.();
    return true;
  }

  const FONT_RECHECK_MS = 1500;
  const PALETTE_DEBOUNCE_MS = 400;
  let paletteTimer: ReturnType<typeof setTimeout> | undefined;

  function askPalette() {
    clearTimeout(paletteTimer);
    paletteTimer = setTimeout(() => bridge.palette(), PALETTE_DEBOUNCE_MS);
  }

  function replaceFont(from: string, to: FontChoice) {
    toHost({ kind: ToHost.FontReplace, from, to: to.family, google: to.google });
    setTimeout(() => bridge.palette(), FONT_RECHECK_MS);
  }

  function loadFont(family: string) {
    toHost({ kind: ToHost.FontLoad, family });
    setTimeout(() => bridge.palette(), FONT_RECHECK_MS);
  }

  $effect(() => {
    if (!motionOn || !bridged || !picked) {
      return;
    }
    const at = sourceText(picked.source);
    untrack(() => (toHost({ kind: ToHost.MotionScan }), bridge.motionRead(at)));
  });

  const MOTION_SETTLE_MS = 700;
  const MOTION_READ_GAP_MS = 120;

  const motionAfterWrite = () => {
    const at = motion.live.time;
    setTimeout(() => (bridge.motionRead(), setTimeout(() => bridge.motionSeek(at), MOTION_READ_GAP_MS)), MOTION_SETTLE_MS);
  };

  const motionAfterAdd = () => setTimeout(() => (bridge.motionRead(motion.focus), setTimeout(() => bridge.motionReplay(), MOTION_READ_GAP_MS)), MOTION_SETTLE_MS);

  wireLogs({ clear: () => toHost({ kind: ToHost.LogsClear }) });
  wireMotion({
    read: (source) => bridge.motionRead(source),
    seek: (time) => bridge.motionSeek(time),
    play: (playing) => bridge.motionPlay(playing),
    replay: () => bridge.motionReplay(),
    hover: (source) => bridge.motionHover(source),
    ease: (id, offset, easing) => bridge.motionEase(id, offset, easing),
    scan: () => toHost({ kind: ToHost.MotionScan }),
    trigger: () => {
      if (!picked) {
        return;
      }
      bridge.motionCatch(sourceText(picked.source));
      bridge.force(picked.source, ElementState.Hover);
    },
    edit: (edit) => (toHost({ kind: ToHost.MotionEdit, edit }), motionAfterWrite()),
    add: (at) => (motionOn || toHost({ kind: ToHost.Setting, key: SettingKey.Motion, value: true }), toHost({ kind: ToHost.MotionAdd, at }), motionAfterAdd())
  });

  const COMMENT_KEY = 'c';
  function toggleBadges() {
    badgeVisibility = badgeVisibility === BadgeVisibility.Shown ? BadgeVisibility.Hidden : BadgeVisibility.Shown;
    savePrefs();
  }

  const ARROWS = Object.values(Arrow);
  const HISTORY_LETTERS = new Set(['z', 'y']);

  const drafts = draftKeeper();
  const PANEL_FIELDS = '[data-field], .right, .panel, [data-testid="phone-element"]';

  const filesUndo = (e: KeyboardEvent) => undoOwner({ typing: typing(e), inPanel: Boolean((e.target as HTMLElement | null)?.closest?.(PANEL_FIELDS)), drafting: drafts.holds(e.target) }) === UndoOwner.Files;

  function onKey(e: KeyboardEvent) {
    if (escapeHeldByLayer(e)) {
      return;
    }
    if (beforeAfter.shown) {
      e.key === 'Escape' && closeBeforeAfter();
      return;
    }
    if (isCompareKey(e) && !typing(e)) {
      e.preventDefault();
      toggleCompare();
      return;
    }
    if (treesState.compare) {
      e.key === 'Escape' && document.querySelector('[role=menu]') === null && closeCompare();
      return;
    }
    const step = stepOf(e);
    if (step !== null && !typing(e)) {
      e.preventDefault();
      const next = neighbour(switchable(treesState.view), step);
      next?.path && toHost({ kind: ToHost.TreeOpen, path: next.path });
      return;
    }
    const cmdEarly = e.metaKey || e.ctrlKey;
    const earlyLetter = letterOf(e);
    if (cmdEarly && (earlyLetter === 'z' || (earlyLetter === 'y' && isRedo(e, isMac)))) {
      if (filesUndo(e)) {
        e.preventDefault();
        toHost({ kind: isRedo(e, isMac) ? ToHost.Redo : ToHost.Undo });
        return;
      }
    }
    if (cmdEarly && e.key === SETTINGS_LETTER && !inVscode) {
      e.preventDefault();
      openSettings();
      return;
    }
    if (isFlowsKey(e) && !typing(e) && !editing) {
      e.preventDefault();
      if (chatLayout) {
        void openWork(SideTab.Map, null);
        return;
      }
      pickSwitch(editorMode === EditorMode.Flows ? SwitchMode.Design : SwitchMode.Flows);
      return;
    }
    if (chatLayout && !typing(e) && !editing && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const tool = toolKeyOf(e);
      tool && (e.preventDefault(), chooseTool(tool));
    }
    if (atHome && home.fresh && e.key === 'Escape' && !e.defaultPrevented && document.querySelector('[role=menu]') === null) {
      greeter.unfreshen();
      return;
    }
    if (chatLayout && e.key === 'Escape' && column.face === Face.Comments) {
      e.preventDefault();
      typing(e) ? (document.activeElement as HTMLElement | null)?.blur() : closeComments();
      return;
    }
    if (chatLayout && e.key === 'Escape' && !editing && !picked && mode !== Mode.Navigate) {
      e.preventDefault();
      chooseTool(Mode.Navigate);
      return;
    }
    if (chatLayout && picked && e.key === 'Escape' && !editing) {
      e.preventDefault();
      closeElementSheet();
      return;
    }
    const arrow = ARROWS.find((one) => one === e.key);
    if (arrow && picked && !several && mode === Mode.Design && !editing && !typing(e) && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      void nudgeKey(arrow, e.shiftKey);
      return;
    }
    const sized = e.metaKey || e.ctrlKey || e.altKey || typing(e) || editing ? null : sizeKeyOf(e.key, { canvas: canvasShown !== null, single: pageViewShown && pageView.mode === PageMode.Single });
    if (sized) {
      e.preventDefault();
      SIZE_SINKS[sized.sink](sized.size);
      return;
    }
    if (canvasShown && pageFocus === null) {
      return;
    }
    if (e.altKey && e.code === SWIPE_CODE && !typing(e)) {
      e.preventDefault();
      swipe.open = !swipe.open;
      return;
    }
    const cmd = e.metaKey || e.ctrlKey;
    const focusKey = cmd || typing(e) || editing ? null : focusKeyOf(e.key, { open: focus !== null, available: Boolean(picked?.component) && mode === Mode.Design && !several });
    if (focusKey) {
      e.preventDefault();
      picked && enterFocus(focusOf(picked));
      return;
    }
    if (runShortcut(e, shortcutOf(e, isMac))) {
      return;
    }
    if (e.key === '/' && picked && mode === Mode.Design && !editing && !typing(e) && !cmd) {
      e.preventDefault();
      openAddMenu(window.innerWidth / 2, window.innerHeight / 3);
      return;
    }
    if (isBadgesKey(e) && !typing(e) && !editing) {
      e.preventDefault();
      toggleBadges();
      return;
    }
    const shortcuts: Record<string, () => void> = {
      z: () => toHost({ kind: isRedo(e, isMac) ? ToHost.Redo : ToHost.Undo }),
      y: () => isRedo(e, isMac) && toHost({ kind: ToHost.Redo }),
      '\\': () => (e.shiftKey ? toggleLeft() : toggleBar()),
      '|': () => toggleLeft(),
      h: () => e.shiftKey && picked && toggleFlag('hidden', picked.source),
      l: () => e.shiftKey && picked && toggleFlag('locked', picked.source),
      r: reloadPage,
      k: () => (askTargetOf(chatNow.open) === AskTarget.Chat ? (callChat(), (chatFocus += 1)) : quickRect && quickTick++)
    };
    const letter = letterOf(e);
    if (cmd && shortcuts[letter] && !(letter === 'z' && !filesUndo(e))) {
      e.preventDefault();
      shortcuts[letter]();
      return;
    }
    if (cmd || typing(e)) {
      return;
    }
    if (mayComment && letter === COMMENT_KEY && picked && mode === Mode.Design && !editing) {
      e.preventDefault();
      startComment();
      return;
    }
    const next = modeOfKey(letter);
    if (next) {
      setMode(next);
    }
  }

  const box = (p: Pick) => `left:${p.rect.x * fit.scale}px;top:${p.rect.y * fit.scale}px;width:${p.rect.width * fit.scale}px;height:${p.rect.height * fit.scale}px`;
  const authored = (classes: string) => authoredClasses(classes).join(' ');
  const fileName = (s: Source) => `${s.file.split('/').pop()}:${s.line}`;
</script>

{#snippet moreMenu(side: 'top' | 'bottom')}
      <DropdownMenu.Root bind:open={moreOpen}>
        <DropdownMenu.Trigger class={`more-toggle${motionOn || !warningsOn || logs.open ? " on" : ""}`} title="More" aria-label="More" data-testid="more-toggle">
          <Ellipsis size={13} />
          {#if logs.unseen}<span class="badge" data-testid="logs-badge">{logs.unseen > 99 ? '99+' : logs.unseen}</span>{/if}
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content class="dropdown-menu" side={side} sideOffset={8} data-testid="more-menu">
            {#if compareInMore}
              {#if treesState.compare}
                <DropdownMenu.Item class="dropdown-item" data-testid="compare-more" aria-checked="true" onSelect={closeCompare}><Columns2 size={13} /><span>Compare</span><Tick size={13} /></DropdownMenu.Item>
              {:else if barCompare.kind === BarCompare.Direct}
                <DropdownMenu.Item class="dropdown-item" data-testid="compare-more" onSelect={() => void openCompare(barCompare.target)}><Columns2 size={13} /><span>Compare with {barCompare.target.base.current ? barCompare.target.tree.branch : barCompare.target.base.branch}</span></DropdownMenu.Item>
              {:else if barCompare.kind === BarCompare.Menu}
                {#each barCompare.rows as row (row.branch)}<DropdownMenu.Item class="dropdown-item" data-testid="compare-more" onSelect={() => compareWith(row)}><Columns2 size={13} /><span>Compare with {row.branch}</span></DropdownMenu.Item>{/each}
              {/if}
            {/if}
            {#if inBottom(BottomItem.Motion)}<DropdownMenu.Item class="dropdown-item" data-testid="motion-toggle" aria-checked={motionOn} onSelect={toggleMotion}><Clapperboard size={13} /><span>Motion</span>{#if motionOn}<Tick size={13} />{/if}</DropdownMenu.Item>{/if}
            {#if inBottom(BottomItem.Warnings)}<DropdownMenu.Item class="dropdown-item" data-testid="warnings-toggle" aria-checked={warningsOn} onSelect={() => (warningsOn = !warningsOn)}><TriangleAlert size={13} /><span>Warnings</span>{#if warningsOn}<Tick size={13} />{/if}</DropdownMenu.Item>{/if}
            {#if pageHeightShown}<DropdownMenu.Group data-testid="page-height"><DropdownMenu.GroupHeading class="dropdown-heading">Page height</DropdownMenu.GroupHeading>{#each Object.values(PageHeight) as choice (choice)}<DropdownMenu.Item class="dropdown-item" data-testid={`page-height-${choice}`} aria-checked={pageView.height === choice} onSelect={() => (pageView.height = choice)}>{@const Icon = PAGE_HEIGHT_ICONS[choice]}<Icon size={13} /><span>{PAGE_HEIGHTS[choice]}</span>{#if choice === RECOMMENDED}<span class="recommended">recommended</span>{/if}{#if pageView.height === choice}<Tick size={13} />{/if}</DropdownMenu.Item>{/each}</DropdownMenu.Group>{/if}
            {#if inBottom(BottomItem.Logs)}<DropdownMenu.Item class="dropdown-item" data-testid="logs-toggle" aria-checked={logs.open} onSelect={() => openLogs(!logs.open)}><TerminalIcon size={13} /><span>Logs</span>{#if logs.open}<Tick size={13} />{/if}{#if logs.unseen}<span class="badge inline">{logs.unseen > 99 ? '99+' : logs.unseen}</span>{/if}</DropdownMenu.Item>{/if}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
{/snippet}


<svelte:window onpagehide={() => draftKept?.flush()} bind:innerWidth={windowW} bind:innerHeight={windowH} onpopstate={() => backGesture.popped() && sheetsClose()} onmessage={(e) => (noteLoader(e), noteBridge(e), heardCanvasTree(e))} onpointermovecapture={editPicture.stir} onkeydowncapture={(e) => (editPicture.stir(), noteEscape(e))} onkeydown={(e) => (railShortcut(e), onKey(e))} onpaste={pasted} oninputcapture={drafts.typed} onchangecapture={drafts.kept} onfocusout={(e) => (drafts.kept(e), fieldBlurred(e))} />
<StillThere />

{#if rowShown}<TabBar tabs={rowTabsOf(project || VIEWS[ViewKind.Editor].title(''), viewTabs)} onselect={showView} onclose={closeView} bind:height={rowH} />{/if}
{#snippet phoneMore()}
  {#if picked}<Properties {format} {formatHint} onformat={changeFormat} {translation} ontranslate={translate} onopentranslations={openTranslations} pick={picked} {breakpoints} {scales} {palette} {elementState} {baseline} onstate={chooseState} onpreview={preview} onchange={change} onsavevar={saveVar} onhint={(h) => (hint = h)} onfont={pickFont} onfontreplace={replaceFont} onfontload={loadFont} onnotice={showToast} device={frameScope?.device} onreset={resetOverride} onresettext={resetText} {rereading} />{/if}
{/snippet}

{#snippet barBody()}
  {@const { picked, several } = barShown}
  {#if mount && viewing === View.Focus && focus && projectComponents.find((row) => row.file === focus!.source.file)}
    <button type="button" class="link board-add" data-testid="focus-add-to-board" title="Put this component on a board with its current props" onclick={() => putOnBoard({ file: focus!.source.file, name: focus!.name }, $state.snapshot(mount!.values))}>Add to board</button>
  {/if}
  {#if mount && viewing === View.Focus && mount.controls.length}
    <ComponentProps controls={mount.controls} values={mount.values} grid={showGrid} {variants} dynamic={mount.dynamic} apply={{ ready: Boolean(applyPlan), usage: Boolean(focus?.usage), skipped: applyPlan?.skipped ?? [] }} onchange={setProp} ongrid={setGrid} onapply={applyToPage} closed={sectionsClosed} ontoggle={toggleSection} touched={mount.touched} env={propEnv} />
  {/if}
  {#if pickedComponent && !picked}
    {@const spec = componentSpecOf(pickedComponent)}
    {#if spec}
      <ComponentItemBar board={boards.open!} item={pickedComponent} {spec} controls={(componentView.controls[pickedComponent.id] ?? null) as ItemControl[] | null} env={propEnv} onopen={(file) => toHost({ kind: ToHost.Open, at: { file, line: 1, col: 1 } })} />
    {/if}
  {/if}
  {#if pickedFrame && !picked}
    <FrameSizeBox size={{ w: pickedFrame.w, h: pickedFrame.h }} onsize={(size) => setFrameSize(boards.open!, pickedFrame.id, size)} />
  {/if}
  {#if several}
    <div class="what" data-testid="multi-selection">
      <strong>{selection.refs.length} elements selected</strong>
      <span class="where">Edits apply to every selected element. <button type="button" class="link" data-testid="multi-keep-primary" onclick={() => picked && setSingle(picked)}>Keep only &lt;{picked?.tag}&gt;</button></span>
      <div class="multi-actions" data-testid="multi-actions">
        <button type="button" data-action="duplicate" onclick={() => restructure(StructureOp.Duplicate)}>Duplicate</button>
        <button type="button" data-action="wrap" onclick={() => wrapWith(WrapTag.Div)}>Wrap</button>
        <button type="button" data-action="unwrap" onclick={() => restructure(StructureOp.Unwrap)}>Unwrap</button>
        <button type="button" data-action="delete" onclick={() => restructure(StructureOp.Delete)}>Delete</button>
        <button type="button" data-action="copy" onclick={copyForAgent}>Copy for agent</button>
      </div>
    </div>
    {#if picked}
      {#if styleLine}<p class="style-note" data-testid="style-note">{styleLine}</p>{/if}
      <Properties {format} {formatHint} onformat={changeFormat} {translation} ontranslate={translate} onopentranslations={openTranslations} pick={picked} {others} {breakpoints} {scales} {palette} {baseline} onpreview={preview} onchange={change} onsavevar={saveVar} onhint={(h) => (hint = h)} onfont={pickFont} onfontreplace={replaceFont} onfontload={loadFont} onnotice={showToast} device={frameScope?.device} onreset={resetOverride} onresettext={resetText} {rereading} />
    {/if}
  {:else if picked}
    {#if !chatLayout}<ElementTabs value={tabShown} issues={pickedProblems.length} changes={changes.length} onPage={viewsPage} onpick={(next) => (elementTab = next)} />{/if}
    {#if !chatLayout && tabShown === ElementTab.Changes}
      {@render changesTab()}
    {:else if !chatLayout && tabShown === ElementTab.Issues}
      <ElementIssues items={pickedProblems} ignored={pickedIgnored} onact={act} />
    {:else if !chatLayout && tabShown === ElementTab.Seo}
      <div class="element-seo" data-testid="element-seo"><SeoPanel seo={seoShown} route={seoRoute!} origin={url} base={url} developer={role !== Role.Client} uploads onsave={saveSeo} onupload={uploadSeoImage} onopen={(at) => toHost({ kind: ToHost.Open, at })} /></div>
    {:else}
    {#if chatLayout && pickedProblems.length}<ElementIssues items={pickedProblems} ignored={pickedIgnored} onact={act} />{/if}
    <div class="what" data-testid="selection">
      {#if insideComponent}<span class="where" data-testid="component-inner-scope">Editing {insideComponent.file}. Every variant of {insideComponent.export || 'the component'} changes. Variant props stay as they are.</span>{/if}
      <Breadcrumb pick={picked} onselect={select} state={elementState} />
      <div class="meta-row">
        <div class="meta-source">
          <button type="button" class="source-pill" title={picked.component ? `In ${picked.component.file.split('/').pop()} · Open ${picked.source.file.split('/').pop()}:${picked.source.line}` : `Open ${picked.source.file.split('/').pop()}:${picked.source.line}`} onclick={() => toHost({ kind: ToHost.Open, at: picked!.source })}>
            <FileText size={11} />
            <span>{picked.source.file.split('/').pop()}:{picked.source.line}</span>
          </button>
          {#if authored(picked.classes)}<code class="classes" title={authored(picked.classes)}>{authored(picked.classes)}</code>{/if}
        </div>
        <div class="meta-actions" role="toolbar" aria-label="Element actions">
          {#if selectedComponent}<button type="button" class="icon-act" data-testid="compare-component" aria-label="Compare component" title="Compare this component with another version" onclick={compareSelected}><Columns2 size={13} /></button>{/if}
          {#if picked.component && viewing === View.Page}<button type="button" class="icon-act" data-testid="focus-component" aria-label="Focus" title="Open this component alone (F)" onclick={() => enterFocus(focusOf(picked!))}><Maximize2 size={13} /></button>{/if}
          <button type="button" class="icon-act accent" data-testid="ask-agent" aria-label="Ask agent" title="Ask your agent to change this element. Its work waits for your approval." onclick={() => askAgentAboutSelection()}><Sparkles size={13} /></button>
          <button type="button" class="icon-act" data-testid="copy-for-agent" aria-label="Copy for agent" title="Copy file, selector and view for your coding agent" onclick={copyForAgent}><Copy size={13} /></button>
          <button type="button" class="icon-act" data-testid="add-to-content" aria-label="Add to CMS" title="Let the client edit this" onclick={addToContent}><Database size={13} /></button>
          {#if mayComment}<button type="button" class="icon-act" data-testid="comment-start" aria-label="Comment" title="Comment on this element (C)" onclick={startComment}><MessageSquare size={13} /></button>{/if}
        </div>
      </div>
      <ImpactLabel {impact} instances={picked.instances} detachable={!classInfo && detachState(picked).show} detachReason={detachState(picked).reason} ondetach={detach} onopen={(at) => toHost({ kind: ToHost.Open, at })} />
    </div>
    <div class="edit-scope-bar">
      {#if !boardUp || boards.inside === null}<BreakpointBar bare badge={reachBadge} theme={themeBadge(themeName)} items={reachItems(breakpoints)} choice={reach} onchoose={(id) => (reach = id)} />{/if}
      {#if classInfo}
        <div class="scope editing" data-testid="class-editing">
          <span class="editing-label">{editingLabel(classInfo)}</span>
          <button type="button" class="on" data-action="class-stop" onclick={() => (classesState.targetKey = null)}>This element</button>
        </div>
      {:else}
      {@const sharedClass = authoredClasses(picked.classes)[0]}
      <div class="scope" role="radiogroup" aria-label="Edit scope" data-testid="scope">
        <button type="button" class:on={scope === Scope.Element} onclick={() => (scope = Scope.Element)} title="Only this element (every instance of its component: {picked.instances})">This element{picked.instances > 1 ? ` ×${picked.instances}` : ''}</button>
        <button type="button" class:on={scope === Scope.Class} disabled={!sharedClass || !picked.classCount || styling === Styling.Tailwind} onclick={() => (scope = Scope.Class)} title={styling === Styling.Tailwind ? 'Class scope needs CSS rules, not Tailwind' : `Every element with this class: ${picked.classCount}`}>All .{sharedClass ?? 'class'}{sharedClass && picked.classCount ? ` (${picked.classCount})` : ''}</button>
      </div>
      {/if}
    </div>
    {#if held && heldHere}<PreviewBar {held} onapply={applyHeld} oncancel={cancelHeld} onmute={muteHeld} onelement={elementMessage(held) ? elementHeld : null} />{/if}
    {#if styleLine}<p class="style-note" data-testid="style-note">{styleLine}</p>{/if}
    <Properties {format} {formatHint} onformat={changeFormat} {translation} ontranslate={translate} onopentranslations={openTranslations} pick={picked} {breakpoints} {scales} {palette} {elementState} {baseline} onstate={chooseState} onpreview={preview} onchange={change} onsavevar={saveVar} onhint={(h) => (hint = h)} onfont={pickFont} onfontreplace={replaceFont} onfontload={loadFont} onnotice={showToast} device={frameScope?.device} onreset={resetOverride} onresettext={resetText} {rereading} />
    <ClassesSection pick={picked} {changes} onselect={select} closed={sectionsClosed} ontoggle={toggleSection} />
    <Attributes pick={picked} {palette} closed={sectionsClosed} ontoggle={toggleSection} />
    <PluginSections {plugins} {palette} closed={sectionsClosed} ontoggle={toggleSection} />
    <Interactions pick={picked} closed={sectionsClosed} ontoggle={toggleSection} />
    <VariantsSection pick={picked} closed={sectionsClosed} ontoggle={toggleSection} />
    <MotionSection pick={picked} closed={sectionsClosed} ontoggle={toggleSection} />
    <AnimationsSection pick={picked} enabled={motionOn} closed={sectionsClosed} ontoggle={toggleSection} />
    {/if}
  {:else}
    <ElementTabs value={tabShown} issues={0} changes={changes.length} onPage={viewsPage} onpick={(next) => (elementTab = next)} />
    {#if tabShown === ElementTab.Changes}
      {@render changesTab()}
    {:else if active === SwitchMode.Flows || active === SwitchMode.Boards}
      {#if boardUp}<p class="empty" data-testid="board-state">{boardSummaryOf(boardOf(boards.open)!)}</p>{/if}
    {:else if previewState === Preview.Ready}
      <button type="button" class="swipe-link" data-testid="swipe-link" onclick={() => openSwipe()}>{swipe.cards.length > 0 ? `${swipe.cards.length} to review in Swipe` : 'Open Swipe'}</button>
      <PageHub route={hubFacts.route} title={pageTitle(shownRoute, localeCodes)} file={hubPage?.file ?? null} rows={hubRows(hubFacts)} hint={emptyText(previewState)} onopen={openHub} />
    {:else}
      <p class="empty">{emptyText(previewState)}</p>
    {/if}
  {/if}
{/snippet}

{#snippet elementColumn(above?: import('svelte').Snippet)}
  {#if picked && elementUp}
    <PhoneElement place={ElementPlace.Column} {above} bar={controlsPanel ? barBody : undefined} pick={picked} {palette} {editing} {scales} advanced={phoneMore} images={projectImages} previews={projectPreviews} onpreview={preview} onchange={change} {canUndo} {canRedo} onundo={() => toHost({ kind: ToHost.Undo })} onredo={() => toHost({ kind: ToHost.Redo })} ontext={writeText} onask={askFromSheet} onclose={closeElementSheet} ondone={finishText} onheight={() => undefined} onlift={() => undefined} asking={phoneAsking} onfont={pickFont} onstructure={structureOnPhone} focusTick={chatFocus} scope={{ label: scopeLabel(frameScope?.device), all: reach === ALL_SIZES, onall: () => (reach = ALL_SIZES), onthis: () => (reach = FOLLOW) }} />
  {:else if chatItem && boards.open}
    {@const boardId = boards.open}
    <div class="board-item-column" data-testid="board-item-column">
      {@render above?.()}
      <PhoneBoardItem item={chatItem} onwrite={(content) => writeContent(boardId, chatItem.id, content)} onask={controlsPanel ? null : askBoardItem} onduplicate={() => duplicateOnBoard(boardId, chatItem.id)} onremove={() => removeItems(boardId, [chatItem.id])} onclose={() => (boards.selected = [])} />
    </div>
  {/if}
{/snippet}

{#snippet commentsList()}
  <CommentsList onsnap={openSnapThread} {cloud} {picked} page={commentPage} activeId={activePin} access={commentsAccess} {composing} onsubmit={(draft) => (draft.parentId ? toHost({ kind: ToHost.CommentAdd, draft }) : sendComment(draft))} oncancel={cancelComment} onresolve={(id, as) => toHost({ kind: ToHost.CommentResolve, id, as })} onselect={select} oncopy={copyComment} onsend={sendCommentToAgent} onpublish={(summary) => toHost({ kind: ToHost.RevisionPublish, summary })} />
{/snippet}

{#snippet branchRow()}
  <div class="changes-branch"><BranchMenu bind:open={changesPanel} edits={changes.length} oncommit={() => (toHost({ kind: ToHost.GitOpen, open: true }), (changesPanel = true))} />{#if editView && editView.choice === EditDestination.Worktree}<EditDestinationMenu view={editView} session={sessionView} ask={editAsk} onanswer={(id, yes) => ((editAsk = null), toHost({ kind: ToHost.EditAnswer, id, yes }))} onapply={() => toHost({ kind: ToHost.SessionApply })} ondiscard={() => toHost({ kind: ToHost.SessionDiscard })} onchanges={() => (changesPanel = true)} onchoose={(destination) => toHost({ kind: ToHost.EditDestination, destination })} onend={(ending) => toHost({ kind: ToHost.EditEnd, ending })} />{/if}</div>
{/snippet}

{#snippet changesGit()}
  {@render branchRow()}
  {#if cloudWork.work}<CloudSave />{:else}<GitCommit {changes} onai={openAgents} onscm={() => toHost({ kind: ToHost.SourceControl })} />{/if}
  <ChangesSession {changes} copyable={threadsOf(cloud.comments, false).length > 0} oncopy={copySession} ondiscardall={() => toHost({ kind: ToHost.Revert, id: null })} />
{/snippet}

{#snippet branchChip()}
  {#if projectDrawn && treesState.view?.state !== GitState.Off && (pagesShown() || treesState.view?.state === GitState.Ready)}
    <button type="button" class="branch-chip" title="Switch worktree (⌥[ ⌥])" aria-label="Active branch" aria-expanded={worktrees.switcher} data-testid="worktree-indicator" onclick={() => (worktrees.switcher = !worktrees.switcher)}><GitBranchIcon size={13} /><span>{treesState.view ? currentBranch() : 'branch'}</span></button>
    {#if worktrees.switcher}<WorktreeSwitcher onclose={() => (worktrees.switcher = false)} oncompare={compareWith} onmanage={() => ((worktrees.switcher = false), (worktrees.open = true))} />{/if}
  {/if}
{/snippet}

{#snippet changesTab()}
  <div class="changes-tab" data-testid="changes-tab">
    {@render branchRow()}
    {@render changeRows(false)}
  </div>
{/snippet}

{#snippet changeRows(rowsOnly: boolean)}
  <ChangesList {changes} {rowsOnly} asking={revertNeeds?.id ?? null} onselect={select} onopen={(at) => toHost({ kind: ToHost.Open, at })} ondiff={(id) => toHost({ kind: ToHost.Diff, id })} onrevert={(id) => toHost({ kind: ToHost.Revert, id })} onrevertall={() => toHost({ kind: ToHost.Revert, id: null })} onscm={() => toHost({ kind: ToHost.SourceControl })} onai={openAgents} onvisual={(id) => toHost({ kind: ToHost.VisualGet, change: id })} onreview={(id) => toHost({ kind: ToHost.ReviewAsk, change: id })} onfix={applySuggestion} copyable={threadsOf(cloud.comments, false).length > 0} oncopy={copySession} />
{/snippet}

{#snippet changeEdits()}
  {@render changeRows(true)}
{/snippet}

{#snippet seoEditor()}
  {#if seoRoute !== null}<section class="seo-bar" data-testid="seo-bar"><h3>Page SEO</h3><SeoPanel seo={seoShown} route={seoRoute} origin={url} base={url} developer={role !== Role.Client} uploads onsave={saveSeo} onupload={uploadSeoImage} onopen={(at) => toHost({ kind: ToHost.Open, at })} /></section>{:else}<p class="empty">Open a page to edit its SEO.</p>{/if}
{/snippet}

<CloudSaveBar onheight={(px) => (cloudBarPx = px)} onopen={openTab} />
{#snippet sharePanelRow()}
  {#if canShare(account)}<SharePanel testid={null} {...sharePanel} />{/if}
{/snippet}

{#snippet handoffBlock()}
    {#if !account.visitor}<HandoffMenu bind:this={handoffPopover} anchor={shareAnchor} panel={panelLayout} menu={handoffMenu} onshow={() => toHost({ kind: ToHost.HandoffFacts })} onsignin={() => toHost({ kind: ToHost.SignIn })} oninvite={(handoff) => { inviteRequest = { site: handoff.site, emails: parseEmails(handoff.emails).valid, uploadKeys: handoff.uploadKeys }; inviteOpen = true; }} onstudio={() => handoffFacts?.studio && external.link(handoffFacts.studio)} onagent={askAgentToHandoff} oncopy={copyPrompt} ondocs={(url) => external.link(url)} />{/if}
{/snippet}

{#snippet shareBlock(look: ShareLook = ShareLook.Label)}
  {#if !pieceShown(Piece.Share)}{:else if !ownPage}
    {#if canShare(account)}<button type="button" class="review-trigger" aria-label="Share project" data-testid="front-share" onclick={() => deskBridge?.act(DeskAct.ProjectMenu, seat!.page, undefined, MenuPart.Share)}>Share</button>{/if}
  {:else if panelLayout}
    {#if canShare(account)}<SharePanel bind:this={sharePane} {look} bind:anchor={shareAnchor} onhandoff={account.visitor ? undefined : () => handoffPopover?.reveal()} {...sharePanel} />{/if}
    {@render handoffBlock()}
  {:else}
    <ShareMenu {look} bind:anchor={shareAnchor} items={shareItems} disabled={waitingForHost} onpick={(item) => SHARE_ACTION[item]()} />
    {#if canShare(account)}<SharePopover bind:this={shareMenu} {...sharePopover} anchor={shareAnchor} />{/if}
    {@render handoffBlock()}
  {/if}
{/snippet}

{#snippet feegaBlock()}
  <FeegaMenu onmemory={() => openMenuPage(LogoPage.Goals)} onprojectsignin={sign?.installed.length ? () => (signInAsked = true) : undefined} notes={notices ? { whatsNew: notices.notices.whatsNew ?? null, update: notices.notices.update ?? null, updateHow: notices.updateHow ?? null } : null} comments={cloudOn ? { unread: tabCount(unreadComments, COMMENTS_BADGE_CAP)?.text ?? '' } : null} oncomments={() => ((leftTab = LeftTab.Comments), savePrefs())} branch={branchNow} onbranch={openBranches} onconnect={() => (reopened = true)} {github} ongithub={openGithub} cloud={cloudNow()} oncloud={runCloud} onsettings={() => openSettings()} commands={plugins.commands} oncommand={(plugin, command) => plugins.host.command(plugin, command)} onplugins={() => (pluginsOpen = true)} {facts} {account} {support} {teams} onteam={(id) => toHost({ kind: ToHost.ChooseTeam, id })} onmanage={manageTeam} onaccount={accountAction} onsupport={external.support} onlink={(link) => external.link(link)} />
{/snippet}

{#snippet signInRows()}
  {#if sign}<SignInRows {sign} onsync={(browser) => toHost({ kind: ToHost.SignInSync, browser })} onforget={() => toHost({ kind: ToHost.SignInForget })} onaccess={() => toHost({ kind: ToHost.SignInOpenAccess })} />{/if}
{/snippet}

{#snippet goalsPage()}
  <div data-testid="memory-dialog">
    <AgentGoals goals={ai.goals} tohost={toHost} />
    {#if chatLead}<AgentMemory slug={chatLead.slug} name={chatLead.name} view={ai.memory[chatLead.slug]} tohost={toHost} />{/if}
  </div>
{/snippet}

{#snippet routinesPage()}
  <div data-testid="routines-panel">
    <RoutinesPanel routines={routineRows} problems={routineProblems} note={routineNote} now={Date.now()} tohost={toHost} onask={askInChat} />
  </div>
{/snippet}

{#snippet phoneRoutines(onask: () => void)}
  <RoutinesPanel routines={routineRows} problems={routineProblems} note={routineNote} now={Date.now()} tohost={toHost} {onask} />
{/snippet}

{#snippet logoBlock(place: LogoPlace)}
  <LogoMenu bind:this={logoMenu} shell={shellNow} pages={{ [LogoPage.Goals]: goalsPage, [LogoPage.Routines]: routinesPage }} rows={logoRows({ memory: () => openMenuPage(LogoPage.Goals), connectors: openConnectors, routines: () => openMenuPage(LogoPage.Routines), github, ongithub: openGithub, teams, onteam: (id) => toHost({ kind: ToHost.ChooseTeam, id }), onmanage: manageTeam, cloud: cloudNow(), oncloud: runCloud })} signIn={sign?.installed.length ? { status: statusOf(sign), synced: sign.synced !== null, ask: () => (signInAsked = true), rows: signInRows } : undefined} project={deskBridge && currentKey ? { reveal: () => deskBridge?.act(DeskAct.ShowFolder, currentKey), close: () => deskBridge?.act(DeskAct.CloseProject, currentKey) } : undefined} {place} summon={logoSummon} {account} onaccount={accountAction} {facts} onsettings={() => openSettings()} commands={plugins.commands} oncommand={(plugin, command) => plugins.host.command(plugin, command)} onplugins={() => (pluginsOpen = true)} onconnect={() => (reopened = true)} onlink={(link) => external.link(link)} updates={updateRow()} />
{/snippet}

{#snippet updatePill()}
  <button type="button" class="desk-update" data-testid="desk-update" onclick={() => deskBridge?.act(DeskAct.InstallUpdate)}>update ready, restart</button>
{/snippet}

{#snippet publishBlock()}
  {#if !account.visitor}<PublishButton publish={publishing} disabled={waitingForHost} oninfo={() => toHost({ kind: ToHost.PublishInfo })} ondeploy={(target) => request({ kind: ToHost.Publish, target }, [ToView.Publish], { done: (reply) => reply.kind === ToView.Publish && reply.running === null })} onagent={askAgentToHandoff} oncopy={copyPrompt} onopen={(url) => external.link(url)} plain={chatLayout} />{/if}
{/snippet}

{#snippet layersList()}
  <LayersTree nodes={layers} flags={problemFlags} {picked} selected={selectedKeys} badge={badgeOf(elementState)} open={layersOpen} onselect={selectRow} onhover={hoverLayer} onopen={(at) => toHost({ kind: ToHost.Open, at })} onmove={moveLayer} onusage={moveUsage} dragging={layerDrag} hidden={hiddenNow} locked={lockedNow} ontoggle={toggleFlag} oncontext={openLayerMenu} onadd={layerAdd} onfocus={(node) => viewing === View.Page && enterFocus(rowFocus(node))} ondelete={deleteRow} onname={nameLayer} />
{/snippet}
{#snippet followPill()}
  <FollowPill follow={follows.state} agents={followable} onfollow={followAgent} onstop={() => (follows.state = trail.stopped(follows.state))} />
{/snippet}

{#snippet dataBody(at: DataSelection | null)}
      {#if at?.kind === DataKind.Dashboard}
        {#if dashboardResults[at.id] && hasNoRows(dashboardResults[at.id])}
          <DataEmpty kind={DataEmptyKind.NoRows} title={dashboardResults[at.id].title} onagent={draftForAgent} />
        {:else if dashboardResults[at.id]}
          <ViewTabHost base={url || null} onagent={draftForAgent} onlink={(link) => external.link(link)} result={dashboardResults[at.id]} onrefresh={() => at && runDashboard(at.id)} oncontrols={(next) => at && runDashboard(at.id, next)} preview={actionPreview} note={actionNote} onact={(request) => at && prepareAction(at.id, request)} onenable={(id) => toHost({ kind: ToHost.ActionEnable, id })} onconfirm={(token, quiet) => toHost({ kind: ToHost.ActionConfirm, token, ...(quiet && { quiet }) })} onedit={(request) => at && toHost({ kind: ToHost.TableEdit, id: at.id, ...request })} onapprove={(key) => at && toHost({ kind: ToHost.FnApprove, id: at.id, key })} onsecret={(key) => at && toHost({ kind: ToHost.SecretAllow, id: at.id, key })} onviewsource={(file) => toHost({ kind: ToHost.Open, at: { file, line: 1, col: 1 } })} onshare={(html) => at && toHost({ kind: ToHost.PageShare, id: at.id, html })} onunshare={() => at && toHost({ kind: ToHost.PageUnshare, id: at.id })} onauto={(on) => at && toHost({ kind: ToHost.PageAuto, id: at.id, on })} oncopy={copyLink} oncancel={() => (actionPreview = null)} ondismiss={() => (actionNote = null)} />
        {:else}
          <p class="data-hint" data-testid="data-pick">Loading…</p>
        {/if}
      {:else if at?.kind === DataKind.View}
        {#if dataResults[at.id]}
          <DataPanel onsecret={(key) => at && toHost({ kind: ToHost.SecretAllow, id: at.id, key })} result={dataResults[at.id]} busy={dataBusy} outcomes={dataOutcomes} onrefresh={() => refreshView(at.id)} onmore={() => moreRows(at.id)} onsave={(changes) => saveCells(changes, at.id)} onshow={null} onagent={draftForAgent} />
        {:else}
          <p class="data-hint" data-testid="data-pick">Loading…</p>
        {/if}
      {:else if at?.kind === DataKind.Table}
        {@const set = collectionSets.find((one) => one.id === at.id)}
        {#if set}
          <CollectionsView port={mdEntries.port} collection={set} previewBase={url} onopen={(title) => viewFacts.set(WhereField.Entry, title)} />
        {:else}
          <CollectionSkeleton shape={SkeletonShape.Rows} />
        {/if}
      {:else}
        {#if chatLayout && isEmpty(dataLists)}<EmptyState line="no data here yet" action="ask your agent to show it" onaction={() => draftForAgent(dataAgentPrompt(DataEmptyKind.Fresh, ''))} />{:else}<DataHome empty={isEmpty(dataLists)} onagent={draftForAgent} />{/if}
      {/if}
{/snippet}
{#snippet designBody()}
  {#if chatLayout}<ChecksMenu inline {...checks} seo={seoEditor} />{/if}
  {#if chatLayout}<RolesList rules={rolesState.rules} exceptions={rolesState.exceptions} onforget={forgetException} onwrite={() => toHost({ kind: ToHost.RolesPublish, block: rulesBlock(rolesState.rules) })} />{/if}<DesignPanel items={design} {palette} theme={shownScheme ?? themeName} onedit={(edit) => toHost({ kind: ToHost.DesignApply, ...edit })} onopen={(at) => toHost({ kind: ToHost.Open, at })} onpreview={bridge.token} onsettle={bridge.settleToken} onfigma={openFigma} onpenpot={openPenpot} {drift} {typography} {textDrift} {scaleDrift} {buttons} onlink={(scope, token, at) => toHost({ kind: ToHost.DriftLink, scope, token, at })} onexcept={(scope, token, at) => toHost({ kind: ToHost.DriftExcept, scope, token, at })} onrestore={(scope, token, at) => toHost({ kind: ToHost.DriftRestore, scope, token, at })} onbutton={(at) => toHost({ kind: ToHost.ButtonExcept, at })} onagent={askAiAbout} components={projectComponents} onfocus={openComponent} previews={shots} />
{/snippet}
{#snippet opening(slug: string | null, chatName: string | null)}
  {#if slug === follows.state.agent && follows.state.mode === Following.Asked}
    <FollowAsk onfollow={() => followAgent(slug!)} onalone={() => (follows.state = trail.declined(follows.state))} />
  {/if}
  {#if hasHome && slug === QUICK_ASK_SLUG}<HomeAsks talk={greeter} />{/if}
  {#if welcomeUp({ slug, chatLayout, atHome, pagesShown: pagesShown() })}
  <WelcomeCard {welcome} name={chatName ?? roster.defs.find((def) => def.slug === QUICK_ASK_SLUG)?.name ?? ''} facts={welcomeFacts} agent={setupAgent} signedIn={account.state === AccountState.SignedIn} working={welcome.phase === WelcomePhase.Working} onstart={startSetup} onlater={(ask) => toHost({ kind: ToHost.WelcomeLater, ask })} onfinish={() => toHost({ kind: ToHost.WelcomeFinish })} onclose={() => toHost({ kind: ToHost.WelcomeClose })} ontry={(goal, made) => PLACES[GOALS[goal].place](made)} asks={postAsks(staticRoutes)} onask={(text) => toChat((store) => aiDraft(text, store))} onconnect={(app) => (account.state === AccountState.SignedIn ? toHost({ kind: ToHost.ConnectApp, toolkit: app.toolkit }) : openConnectors())} onagent={() => (reopened = true)} onsignin={() => toHost({ kind: ToHost.SignIn })} onfigma={openFigma} arrived={figma?.step === FigmaStep.Applied ? (figma.applied?.kinds ?? null) : null} />
  {#if !chatLayout}<ProfileAsk view={welcome.phase === WelcomePhase.Closed && !reopened && !fromRequest ? profileView : null} edited={welcomed || changes.length > 0} {editing} pointerAt={canvasPointerAt} onanswer={(answer) => toHost({ kind: ToHost.ProfileAnswer, ...answer })} onskip={() => toHost({ kind: ToHost.ProfileSkip })} />{/if}
  {/if}
{/snippet}
{#snippet appPage()}
  <section class="view" class:docked={barDocked}>
  <AreaBoundary>
    {@render followPill()}
    <LiveStrip oncompare={mainTarget ? () => void openCompare(mainTarget) : undefined} item={treesState.compare ? null : treeItem} branch={currentBranch()} follow={worktrees.follow} ontoggle={() => (worktrees.follow = !worktrees.follow)} />
    <SwitchVeil switching={ai.switching} runs={ai.runs} entered={ai.entered} chats={ai.chats} defs={roster.defs} oncancel={() => toHost({ kind: ToHost.AgentRunLeave })} />
    {#if phone && carry && sheetOn === SheetKind.Carry}
      <PhoneFrame title={carryTitle(carry)} label="Carry on" testid="phone-carry" onclose={sheetsClose}>
        <CarryNotice view={carry} layout={Layout.Phone} {...carryActions} onlater={sheetsClose} ondismiss={sheetsClose} />
      </PhoneFrame>
    {/if}
    {#if phone && carry && carryPlace === CarryPlace.Note}
      <div class="carry-note" role="status" data-testid="phone-carry-note">
        <CarryNotice view={carry} layout={Layout.Phone} {...carryActions} />
      </div>
    {/if}
    {#if phone && feegoSeen}
      {@const def = chatDef()}
      <PhoneFeego open={feegoShown(sheetOn)} over={sheetOn} onover={sheetsOpen} routines={phoneRoutines} where={inCloud ? FeegoWhere.Cloud : FeegoWhere.Computer} {def} store={def ? wins.store(def.slug) : null} cloud={cloudPresent ? cloudAgentView : null} onundo={(id) => toHost({ kind: ToHost.AgentUndo, id })} onclose={sheetsClose} offer={chatOffer} onsee={seeChange} onclearcontext={clearProposalContext} context={chatContext} focusTick={chatFocus} tohost={toHost} capture={() => shoot(false)} onconnect={() => (reopened = true)} />
    {/if}
    {#if phone && picked && mode === Mode.Design && sheetOn === SheetKind.Element}
      <PhoneElement pick={picked} {palette} {editing} advanced={phoneMore} images={projectImages} previews={projectPreviews} onpreview={preview} onchange={change} {canUndo} {canRedo} onundo={() => toHost({ kind: ToHost.Undo })} onredo={() => toHost({ kind: ToHost.Redo })} ontext={writeText} onask={askFromSheet} onclose={closeElementSheet} ondone={finishText} onfade={() => inApp?.haptic(Haptic.Select)} onheight={(px) => (elementPx = px)} onlift={reveal} asking={phoneAsking} onfont={pickFont} onstructure={structureOnPhone} />
    {/if}
    {#if translationsOpen && translationsTable}<TranslationsPanel table={translationsTable} selected={translation ? { file: translation.file, key: translation.key } : null} onwrite={writeCell} onclose={() => (translationsOpen = false)} />{/if}
    {#snippet structureMenu()}
      {#if menu}<StructureMenu x={menu.x} y={menu.y} items={[...askItem(askDefs), ...contextMenuItems(menuFor(selection.refs.length, detachState(picked)), plugins.contextMenu, menu.where)]} onpick={pickMenu} onclose={() => (menu = null)} />{/if}
    {/snippet}
    {#if boardUp && !boardGone}{#key `${boards.open}|${boards.tick}`}<BoardCanvas {phone} review={boardReview} only={soloFrame} onalone={chatLayout ? (id) => openFrame(boards.open!, id) : null} pages={flowsPages.filter((page) => !page.dynamic && !isExternal(page.route) && !isInternalRoute(page.route)).map((page) => ({ route: page.route, label: page.route }))} changed={filesChanged} board={boardOf(boards.open)!} focus={boards.item} base={url || null} {picked} onpick={pickInBoard} onlit={litInBoard} onexport={exportFrame} onedit={editInCanvas} components={projectComponents} app={server} generation={previewGeneration} />{/key}{:else if active === SwitchMode.Boards}{#if boards.loaded && boards.list.length === 0}<BoardsEmpty />{/if}{/if}
    {#if (canvasUp || canvasStowed) && url && !phoneFlowsOn}<div class="canvas-hold" class:stowed={canvasStowed} inert={canvasStowed} onloadcapture={(event) => event.target === pageFrame() && noteLoad()}>{#key project}<AreaBoundary><PagesCanvas {version} {speak} stowed={canvasStowed} onwantedit={() => chooseTool(Mode.Design)} bind:this={flowsCanvas} generation={previewGeneration} flash={canvasFlash} warm={warmRoute} focus={canvasStowed ? heldFocus : pageFocus} lead={opensOf(shell) === Opens.Phone ? Size.Phone : Size.Desktop} warnings={warningsOn && badgeVisibility === BadgeVisibility.Shown} tool={mode} {proposals} synced={sign?.synced != null} account={flows.state.account} details={flowsDetails} onselect={pickedInFlows} onmenu={menuInFlows} onpick={pickedInCanvas} onspacing={editSpacing} onspacingpreview={previewSpacing} {scales} onsize={editSize} onsizepreview={previewSize} onhug={hugSize} current={picked} company={several ? Company.Others : Company.Alone} layerHover={hover} onedit={editInCanvas} {editing} ondrop={(pick, done) => (setSingle(null), toHost(DROP_MESSAGES[done.kind](pick, done)))} onframe={replayPreview} {swarmLink} swarm={swarmScenario} pageVariants={pageVariantView} onvariant={(id) => toHost({ kind: ToHost.PageVariantUse, id })} onnewvariant={(name, route) => toHost({ kind: ToHost.PageVariantNew, name, route })} restored={flowsView} onstate={saveFlowsView} cacheStamp={flowsCacheStamp} cacheStale={flowsCacheStale} onsnaps={(entries) => toHost({ kind: ToHost.FlowsCacheSave, entries })} landOn={landing} flows={flows.state.flows} analyzing={ai.state === AiState.Busy} results={flows.state.results} marks={flowMarks} replaying={flows.state.replaying} onask={askAiAbout} hintDismissed={flowsHintDismissed} ondismisshint={() => ((flowsHintDismissed = true), savePrefs())} onrecord={recordFlow} onreplay={(slug) => flows.replay(slug)} onretake={(slug, step) => flows.retake(slug, step)} onbranch={(slug, step) => void branchFrom(slug, step)} onsignin={() => (signInAsked = true)} signinIcon={sign ? sign.icons[sign.defaultBrowser ?? sign.installed[0]] : undefined} layout={flows.state.layout} layoutResets={layoutResets} onlayout={flows.setLayout} rows={flowsPages} base={url} onexample={chooseExample} onlinks={(paths) => (linked = linkedRoutes(linked, paths))} onopen={openFromCanvas} onadd={typedExample} oncomment={commentOnPage} onclose={closePages} onwander={(path) => visited(routeOf(path, url))} changed={filesChanged} askAgent={hides(Part.Agent) || editing ? null : askAgentAboutSelection} appearance={bridge.appearance} appearanceKey={`${userScheme}|${themeName}`} voice={toHost} /></AreaBoundary>{/key}</div>{/if}
    {#if canvasUp && pageFocus !== null}{@render notLoaded()}{/if}
    {#snippet addMenuView()}
      {#if addMenu}<StructureMenu x={addMenu.x} y={addMenu.y} items={insertMenu({ canAdd: picked !== null, base: picked && picked.instances > 1 ? [ADD_LOOP_ITEM] : [], contributed: plugins.addMenu })} label="add" draggable={true} onpick={pickAdd} onclose={() => (addMenu = null)} />{/if}
    {/snippet}
    {#if shown === ViewKind.PagesCanvas}{@render structureMenu()}{@render addMenuView()}{/if}
    {#if shown !== ViewKind.PagesCanvas && url && !canvasStowed}<SiteChecks pages={probePagesOf(flowsPages)} base={url} changed={filesChanged} moving={false} current={route} />{/if}
    {#if shown === ViewKind.ComponentsCanvas && url}<ComponentsCanvas rows={projectComponents} props={componentProps} base={url} onopen={openFromComponentsCanvas} onclose={() => showView(ViewKind.Editor)} changed={filesChanged} generation={previewGeneration} />{/if}

    {#if nativeLine}
      <div class="notice native-missing" role="status" data-testid="native-missing">
        <span>{nativeLine}</span>
      </div>
    {/if}
    {#if flowBroken}
      <div class="notice bad flow-broken" role="status" data-testid="flow-broken">
        <span>Flow '{flowBroken.name}' broke at step {flowBroken.step}</span>
        <button type="button" class="link" data-testid="flow-broken-show" onclick={() => showBrokenFlow(flowBroken!.slug)}>Show</button>
        <CloseButton onclose={() => (flowBroken = null)} />
      </div>
    {/if}
    {#if pendingExternal}
      <div class="notice external-link-guard" role="dialog" aria-label="Open external link" data-testid="external-link-guard">
        <span>Open {pendingExternal.host} in your browser?</span>
        <button type="button" class="link" data-testid="external-link-open" onclick={openPendingExternal}>Open in browser</button>
        <button type="button" class="link" data-testid="external-link-cancel" onclick={() => (pendingExternal = null)}>Cancel</button>
      </div>
    {/if}
    {#if flows.state.phase !== RecordPhase.Idle && shown !== ViewKind.PagesCanvas}<RecordingBar phase={flows.state.phase} steps={flows.state.rec?.actions.length ?? 0} onstop={() => flows.stop()} onsave={saveFlowAs} ondiscard={() => flows.discard()} />{/if}
    <ForcedStateFrame active={pageState} onreset={() => pickPageState(PageStateChoice.Default)} />
    <div class="backdrop" role="presentation" bind:this={stageEl} bind:clientWidth={stage.w} bind:clientHeight={stage.h} onpointermove={resizeFrame} onpointerup={endDrag}>
      <div class="frame" class:framed={size !== Size.Full} class:device={deviceFrame} style={`width:${fit.width * fit.scale}px;height:${fit.height * fit.scale}px${deviceFrame ? `;--bezel:${deviceFrame.bezel * fit.scale}px;--screen-radius:${deviceFrame.radius * fit.scale}px` : ''}`}>
        <div class="screen">
        <div class="page" style={`left:${pageBox.left * fit.scale}px;top:${pageBox.top * fit.scale}px;width:${pageBox.width * fit.scale}px;height:${pageBox.height * fit.scale}px`}>
        {#if url && frameUp}<AppFrame generation={previewGeneration} bind:frame={liveFrame} mounted={mountLive} loaded={noteLoad} style={`width:${pageBox.width}px;height:${pageBox.height}px;transform:scale(${fit.scale})`} />{/if}
        {#if mode === Mode.Design && bridged && shown !== ViewKind.PagesCanvas}<AgentCursors cursors={agentCursorsScaled} clock={spots.clock} />{/if}
        {#if agentFlash}{#key agentFlash.id}<div class="outline agent-flash" data-testid="agent-flash" style={`left:${agentFlash.rect.x * fit.scale}px;top:${agentFlash.rect.y * fit.scale}px;width:${agentFlash.rect.width * fit.scale}px;height:${agentFlash.rect.height * fit.scale}px`}></div>{/key}{/if}
        {#if url && !everBridged && previewState === Preview.Loading}<div class="loading" data-testid="preview-loading" role="status"><span class="spinner"></span><span class="loading-text">{LOADING_LINE}</span></div>{/if}
        {#if !canvasUp}{@render notLoaded()}{/if}
        {#if cms && bridged}
          <ContentEditor scale={fit.scale} base={url ?? ''} {editing} writing={contentWriting} focusing={contentFocus} slash={contentSlash} at={bridge.at} again={(source) => bridge.again(source)} {probe} onedit={editContent} oninsert={insertBlock} onmedia={(at, attribute, value) => toHost({ kind: ToHost.ContentMedia, at, attribute, value })} onupload={uploadImage} ondone={() => ((contentFocus = null), (contentSlash = null))} seen={cms && seeing && picked && !lostSlots[Slot.Selected] ? picked.rect : null} onscroll={(dx, dy) => bridge.scroll(dx, dy)} followed={cmsHover} ontrack={(source) => ((cmsHover = null), bridge.track(CMS_HOVER_SLOT, source))} />
        {:else if mode === Mode.Design && bridged && !editing}
          <div class="overlay" role="presentation" onpointerdown={(e) => ((canvasPointerAt = Date.now()), pressOverlay(e))} onpointermove={(e) => (pointed(e), dragOverlay(e))} onpointerleave={() => ((hover = null), toHost({ kind: ToHost.Cursor, at: null }))} onclick={onPick} oncontextmenu={onMenu} ondragstart={(e) => e.preventDefault()} ondragover={overAdd} ondragleave={() => (addSpot = null)} ondrop={dropAdd} ondblclick={onDouble} onwheel={wheelOnFocus} ontouchstart={panStart} ontouchmove={panMove}>
            {#if hover && !lostSlots[Slot.Hovered]}<div class="outline hover" style={box(hover)}>{#if hoverTranslation}<div class="tags"><TranslationBadge name={hoverTranslation.key} /></div>{/if}</div>{/if}
            {#if addSpot}
              <div class="drop-line box" data-testid="add-outline" style={`left:${addSpot.outline.x * fit.scale - 1}px;top:${addSpot.outline.y * fit.scale - 1}px;width:${Math.max(2, addSpot.outline.w * fit.scale)}px;height:${Math.max(2, addSpot.outline.h * fit.scale)}px`}></div>
              {#if addSpot.place !== AddPlace.Child}<div class="drop-line" data-testid="add-line" style={`left:${addSpot.line.x * fit.scale - 1}px;top:${addSpot.line.y * fit.scale - 1}px;width:${Math.max(2, addSpot.line.w * fit.scale)}px;height:${Math.max(2, addSpot.line.h * fit.scale)}px`}></div>{/if}
            {/if}
            {#if drop}<div class="drop-line" class:box={drop.kind === DropKind.Inside} style={`left:${drop.line.x * fit.scale - 1}px;top:${drop.line.y * fit.scale - 1}px;width:${Math.max(2, drop.line.w * fit.scale)}px;height:${Math.max(2, drop.line.h * fit.scale)}px`}></div>{/if}
          {#if picked && hint}{#each hintBoxes(picked, hint) as area, i (i)}<div class="hint {hint.group}" style={`left:${area.x * fit.scale}px;top:${area.y * fit.scale}px;width:${area.w * fit.scale}px;height:${area.h * fit.scale}px`}></div>{/each}{/if}
          {#if picked}<PluginOverlay {plugins} {picked} scale={fit.scale} />{/if}
          {#each others as other (keyOf(refOf(other.source, other.instanceIndex)))}<div class="outline picked" data-testid="selected-outline" style={box(other)}></div>{/each}
          <PeerLayer {peers} rects={peerRects} scale={fit.scale} />
          {#if warningsOn}<ProblemBadges area={stageEl} viewKey={`${route}|${zoomNow}`} pins={badgePins} rects={problemTrack.rects} scale={fit.scale} onact={act} onselect={(pin) => ((wantIssues = true), select(pin.source))} onopen={(at) => toHost({ kind: ToHost.Open, at })} />{/if}
          <ReviewPins pins={reviewPins} rects={reviewTrack.rects} notes={personasShared.notes} folk={personaFolk} scale={fit.scale} onfix={(note) => askAiAbout(fixNotePrompt(note, fileOfRoute(note.route)))} onreview={(note) => askAiAbout(reviewPrompt(note.route, note.persona, note.device ?? 'desktop', personasShared.notes))} onresolve={(note) => personasShared.update(note.id, { status: ReviewStatus.Resolved })} />
          {#if picked && !lostSlots[Slot.Selected]}<div class="outline picked" style={box(picked)}><div class="tags">{#if !(viewing === View.Focus && showGrid)}<span class="label"><Breadcrumb pick={picked} onselect={select} compact state={elementState} /></span>{/if}{#if translation}<TranslationBadge name={translation.key} onopen={openTranslations} />{/if}</div></div>{/if}
          
          {#each pins as pin (pin.id)}
            {@const rect = pinRects[pin.id]}
            {#if rect}
              <button type="button" class="pin" data-testid="comment-pin" title="Open comment" style={`left:${(rect.x + rect.width) * fit.scale - PIN_SIZE_PX / 2}px;top:${rect.y * fit.scale - PIN_SIZE_PX / 2 + pin.stack * PIN_STACK_PX}px`} onpointerdown={(e) => e.stopPropagation()} onclick={(e) => (e.stopPropagation(), openPin(pin.id))}>{pin.number}</button>
            {/if}
          {/each}
          </div>
        {/if}
        <QuickAsk defs={askDefs} slug={askSlug} onslug={(next) => (askSlug = next)} rect={quickRect} scale={fit.scale} hidden={editing || moving || dragging !== null || held !== null} onchat={askOpenChat} selection={selectionId} focusTick={quickTick} context={aiContext === null ? null : withImpact(aiContext, impact)} tohost={toHost} oncopy={copyText} onnote={showToast} />
        </div>
        {#if deviceFrame}<DeviceChrome frame={deviceFrame} scale={fit.scale} landscape={fit.width > fit.height} />{/if}
        </div>
        {#if size !== Size.Full}
          <span class="handle left" role="separator" aria-label="Resize" title="Drag to resize, Shift for 10px, double-click for Full" onpointerdown={(e) => startDrag(e, -1)} ondblclick={() => pickSize(Size.Full)}></span>
          <span class="handle right" role="separator" aria-label="Resize" title="Drag to resize, Shift for 10px, double-click for Full" onpointerdown={(e) => startDrag(e, 1)} ondblclick={() => pickSize(Size.Full)}></span>
          {#if dragging}<span class="width-label live">{fit.width} × {fit.height}</span>{/if}
        {/if}
      </div>

      {#if !url && !chatLayout}{#if openingProblem}{@render openingStopped(openingProblem)}{:else}<StageWait line={waitingForHost ? boot.stepLine : ''} picture={home.arrival?.stage} keyFor={stageKeyFor} />{/if}{/if}
      {#if shown !== ViewKind.PagesCanvas}{@render structureMenu()}{/if}
      {#if pluginPopover}
        {@const open = pluginPopover}
        {@const tree = plugins.ui(open.plugin, open.popover)}
        {#if tree.length}<PluginPopover x={open.x} y={open.y} plugin={open.plugin} id={open.popover} title={open.title} {tree} {palette} onsend={(plugin, id, control, value, live) => plugins.host.control(plugin, id, control, value, live)} onclose={() => (pluginPopover = null)} />{/if}
      {/if}
      {#if shown !== ViewKind.PagesCanvas}{@render addMenuView()}{/if}
      {#if editing && !phone}<div class="toast" role="status" data-testid="text-edit-hint"><span>{TEXT_EDIT_HINT}</span></div>{:else if toast && !figmaOpen}<div class="toast" class:acts={toastAction !== null} role="status"><span>{toast}</span>{#if toastAction}<button type="button" class="toast-action" data-testid="toast-action" onclick={() => (toastAction?.run(), (toast = null))}>{toastAction.label}</button>{/if}<CloseButton onclose={() => (toast = null)} /></div>{/if}
      {#if carry && carryShown && !phone}
        <div class="carry-card" role="status" data-testid="carry">
          <CarryNotice view={carry} {...carryActions} />
        </div>
      {/if}
      {#if starShown}<StarPrompt onstar={() => closeStar(true)} ondismiss={() => closeStar(false)} />{/if}

      {#if barClosed && picked && skin !== Skin.Chat}
        <button type="button" class="pill" onclick={toggleBar} data-testid="selection-pill">&lt;{picked.tag}&gt; {fileName(picked.source)} · Edit</button>
      {/if}

      {#if held && heldElsewhere}
        <div class="held-bar" role="alertdialog" aria-label="Change not saved yet" data-testid="held-bar">
          <span>Not saved yet</span>
          <button type="button" class="link" data-action="held-all" onclick={applyHeld}>{elementMessage(held) ? 'Change all' : 'Apply'}</button>
          {#if elementMessage(held)}<button type="button" class="link" data-action="held-here" onclick={elementHeld}>Only here</button>{/if}
          <button type="button" class="link" data-action="held-undo" onclick={cancelHeld}>Undo</button>
        </div>
      {/if}

      <div class="notices" class:expanded={noticesExpanded} class:waiting={!!treesState.compare} role="group" aria-label="Notices" onpointerenter={() => (noticesExpanded = true)} onpointerleave={() => (noticesExpanded = false)} onfocusin={() => (noticesExpanded = true)} onfocusout={() => (noticesExpanded = false)}>
        {#each arrived as id, index (id)}
        {@const depth = arrived.length - 1 - index}
        {@const layer = layerOf(depth, noticesExpanded)}
        <div class="layer" class:behind={depth > 0} class:hidden={!layer.visible} style:--y="{layer.y}px" style:--scale={layer.scale} style:z-index={arrived.length - depth} style:--front-h="{frontNoticeHeight}px" bind:clientHeight={null, (h) => (noticeHeights[id] = h ?? undefined)}>
        {#if id === CanvasNotice.NoSource}
          <div class="notice nosource" data-testid="no-source">
            <span>{matchedGuess ? MATCHED_NOTICE : noticeOf(serverInfo?.framework ?? null, attachedGuess)}</span>
            <CloseButton onclose={() => (noSourceDismissed = true)} />
            {#if matchedGuess}
              <button type="button" class="link" data-action="ask-agent" onclick={openAgents}>Ask the agent</button>
            {:else}
              <button type="button" class="link" data-action="add-plugin" onclick={() => toHost({ kind: ToHost.AddPlugin })}>Add the Feega plugin</button>
            {/if}
          </div>
        {/if}
        {#if id === CanvasNotice.SkillHint}
          <div class="notice skillhint" data-testid="skill-hint">
            <span>Let your agent drive Feega: <code>{skillHint}</code></span>
            <button type="button" class="link" data-action="skill-hint-copy" onclick={() => toHost({ kind: ToHost.Copy, text: skillHint! })}>Copy command</button>
            <button type="button" class="link" data-action="skill-hint-never" onclick={() => (toHost({ kind: ToHost.SkillHintNever }), (skillHint = null))}>Don't show again</button>
            <button type="button" class="link" data-action="skill-hint-dismiss" onclick={() => (toHost({ kind: ToHost.SkillHintDismiss }), (skillHint = null))}>Dismiss</button>
            <CloseButton onclose={() => (toHost({ kind: ToHost.SkillHintDismiss }), (skillHint = null))} />
          </div>
        {/if}
        {#if id === CanvasNotice.TelemetryNotice}
          <div class="notice telemetrynotice" data-testid="telemetry-notice">
            <span>{telemetryNotice}</span>
            <button type="button" class="link" data-action="telemetry-notice-learn" onclick={() => external.link(TELEMETRY_DOCS_URL)}>Turn off</button>
            <CloseButton onclose={() => (telemetryNotice = null)} />
          </div>
        {/if}
        {#if id === CanvasNotice.MissingFont}
          {@render missingFont()}
        {/if}
        {#if id === CanvasNotice.RemoteWrite && remoteWrite}
          <div class="notice" data-testid="remote-write">
            <span>{remoteWrite.agent} changed {remoteWrite.path}</span>
            <button type="button" class="link" data-testid="remote-write-undo" onclick={undoRemoteWrite}>Undo</button>
            <CloseButton onclose={() => (remoteWrite = null)} />
          </div>
        {/if}
        {#if id === CanvasNotice.CloudNewer && cloudNewer}
          <NoticeLine line={cloudLine(cloudNewer)} />
        {/if}
        {#if id === CanvasNotice.Status}
          <div class="notice" class:bad={problem} data-testid="status" role="presentation" {...problemFade.holds}>
            {#if problem}
              <span>{problem.text}</span>
              {#if problem.at}<button type="button" class="link" onclick={() => toHost({ kind: ToHost.Open, at: problem!.at! })}>Open in editor</button>{/if}
            {:else}
              {#if look.saved === SavedNote.Plain}
                {#if saved}<span class="saved-plain"><span data-testid="saved-note">Saved</span><button type="button" class="link" data-testid="saved-undo" onclick={() => toHost({ kind: ToHost.Undo })}>Undo</button></span>{/if}
              {:else}
              <button type="button" class="link" onclick={() => toHost({ kind: ToHost.Open, at: saved! })}>{saved ? `Saved to ${fileName(saved)}` : ''}</button>
              {/if}
              {#if warning}<span class="warn">{warning}</span>{/if}
            {/if}
            <CloseButton onclose={() => ((problem = null), (saved = null), (warning = ''))} />
          </div>
        {/if}
        </div>
        {/each}
      </div>
    </div>
    {#if bottomPanel !== BottomPanel.None && inBottom(ITEM_OF_PANEL[bottomPanel])}{@const Panel = BOTTOM_PANELS[bottomPanel]}<div class="bottom-panel" data-testid="bottom-panel"><Panel /></div>{/if}
    {#if !loneMore && skin === Skin.Classic}
    <footer class="strip" class:docked={barDocked} class:over-compare={treesState.compare !== null} data-testid="strip">
      {#if inBottom(BottomItem.Talk)}<TalkButton tohost={toHost} />{/if}
      {#if inBottom(BottomItem.AskAgent) && !hides(Part.Agent)}<button type="button" class="wide" title="Ask your agent. With an element selected, it comes along." data-testid="ask-agent-bar" onclick={askAgentFromBar}><Sparkles size={13} /><span>Ask</span></button>{/if}
      {#if boardBar}<BoardTools room={boardRoom} onchat={chatBoard} />{/if}
      {#if inBottom(BottomItem.DesignSwitch) && !tinyBar}<span class="sep" aria-hidden="true"></span>{/if}
      {#if inBottom(BottomItem.DesignSwitch) && !tinyBar && !hides(Part.DesignSwitch)}<ModeSwitch {mode} onmode={setMode} />{/if}
      {#if inBottom(BottomItem.Compare) && !narrowBar && barCompare.kind !== BarCompare.Hidden}<CompareButton entry={barCompare} open={treesState.compare !== null} component={selectedComponent !== undefined} oncomponent={compareSelected} onopen={(target) => void openCompare(target)} onclose={closeCompare} />{/if}
      {#if inBottom(BottomItem.Undo) || inBottom(BottomItem.Redo)}<span class="sep" aria-hidden="true"></span>{/if}
      {#if inBottom(BottomItem.Undo)}<button type="button" class="icon" title="Undo (⌘Z)" disabled={!canUndo} onclick={() => toHost({ kind: ToHost.Undo })}><Undo2 size={13} /></button>{/if}
      {#if inBottom(BottomItem.Redo)}<button type="button" class="icon" title="Redo (⇧⌘Z)" disabled={!canRedo} onclick={() => toHost({ kind: ToHost.Redo })}><Redo2 size={13} /></button>{/if}
      {#if hasMore && !loneMore}{@render moreMenu('top')}{/if}
    </footer>
    {/if}
  </AreaBoundary>
  </section>
{/snippet}

{#snippet centreBody()}
  {#if row.centre === Centre.Cms}
    <div class="cms-main" data-testid="cms-main">
      <div class="cms-bar">
        <span class="spacer"></span>
        {#if localeNow && localeInfo}<LocaleSwitch locales={localeInfo.locales} active={localeInfo.active} onpick={pickLocale} />{/if}
        {#if role !== Role.Client}<button type="button" class="chip" data-testid="invite-client" onclick={() => (inviteOpen = true)}>Invite client</button>{/if}
        <button type="button" class="chip" class:on={changesOpen} aria-expanded={changesOpen} data-testid="changes-toggle" onclick={() => (changesOpen = !changesOpen)}>Changes{#if changeCount}<span class="chip-count">{changeCount}</span>{/if}</button>
        {#if contentState?.team}<ScheduleBox disabled={(contentState?.changed.length ?? 0) === 0} onschedule={(runAt) => toHost({ kind: ToHost.ContentSchedule, runAt })} />{/if}
        {#if look.finish}<button type="button" class="publish" data-action="finish" data-testid="cms-finish" disabled={(role === Role.Client || contentState?.team ? (contentState?.changed.length ?? 0) === 0 : entries.length === 0) || finished} onclick={finishContent}>{finished ? 'Sent for review' : look.finish}</button>{/if}
      </div>
      <div class="cms-body">
        {#if cmsAt.kind === CollectionKind.Data}
          {#if dataResults[cmsAt.id]}
            <DataPanel onsecret={(key) => cmsAt.kind === CollectionKind.Data && toHost({ kind: ToHost.SecretAllow, id: cmsAt.id, key })} result={dataResults[cmsAt.id]} busy={dataBusy} outcomes={dataOutcomes} onrefresh={() => refreshView()} onmore={() => moreRows()} onsave={(changes) => saveCells(changes)} onshow={role !== Role.Client && dataResults[cmsAt.id].highlight ? showRow : null} onagent={draftForAgent} />
          {:else if dataViews.length}
            <p class="data-hint" data-testid="data-pick">Loading…</p>
          {:else}
            <DataEmpty onlink={(link) => external.link(link)} onagent={draftForAgent} />
          {/if}
        {:else if cmsAt.kind === CollectionKind.Entries}
          {#if openSet}
            <CollectionsView port={mdEntries.port} collection={openSet} previewBase={url} onopen={(title) => viewFacts.set(WhereField.Entry, title)} />
          {:else if !collectionsListed}
            <CollectionSkeleton shape={SkeletonShape.Rows} />
          {:else}
            <p class="data-hint" data-testid="collection-missing">This collection is no longer in the project.</p>
          {/if}
        {:else}
          <div class="cms-scroll"><PageForm title={pageTitle(cmsAt.route, localeCodes)} onsibling={setSibling} sections={formSections} base={url ?? ''} ready={bridged || role === Role.Client} uploads={role !== Role.Client} onset={setText} onsrc={setSrc} onalt={(item, value) => toHost({ kind: ToHost.ContentMedia, at: item.at, attribute: MediaAttribute.Alt, value })} onupload={(item, file) => uploadImage(item.at, file)} trailOf={trailFor} peers={peers} agents={cloudAgent.feed.present} ontyping={(item, value) => bridge.previewText(sourceFrom(item.at), value)} onpicture={(item, src) => bridge.previewSrc(sourceFrom(item.at), src)} onsee={(item) => seeInPreview(item.at)} viewer={access.viewer} onhold={holdField} onagent={askAgentToHandoff} oncopy={copyPrompt} />{#if seoRoute !== null}<section class="seo-form" data-testid="seo-form"><h3>SEO</h3><SeoPanel seo={seoShown} route={seoRoute} origin={url} base={url} developer={role !== Role.Client} uploads={role !== Role.Client} onsave={saveSeo} onupload={uploadSeoImage} onopen={(at) => toHost({ kind: ToHost.Open, at })} /></section>{/if}</div>
        {/if}
      </div>
      {#if changesOpen}
        <div class="cms-changes" data-testid="cms-changes">
          <ContentSide entries={draftEntries} content={contentState} history={historyNow} scope={cmsAt.kind === CollectionKind.Pages ? pageTitle(cmsAt.route, localeCodes) : ''} {peers} agents={cloudAgent.feed.present} {role} finish={null} finishReady={false} {finished} onundo={(id) => toHost({ kind: ToHost.Revert, id })} onfinish={finishContent} onagent={openAgents} onpublishundo={(commit) => toHost({ kind: ToHost.ContentUndo, commit })} onapprove={(branch) => request({ kind: ToHost.ContentApprove, branch }, [ToView.ContentState])} onreject={(branch) => request({ kind: ToHost.ContentReject, branch }, [ToView.ContentState])} onpolicy={(policy) => toHost({ kind: ToHost.ContentPolicy, policy, deploy: customDeploy })} ondeploy={(deploy) => toHost({ kind: ToHost.ContentPolicy, policy: contentState?.policy, deploy: deploy === contentState?.base ? undefined : deploy })} />
        </div>
      {/if}
      {#if showPreview}<span class="preview-edge" role="separator" aria-orientation="vertical" aria-label="Resize preview" title="Drag to resize" onpointerdown={(e) => ((e.currentTarget as HTMLElement).setPointerCapture(e.pointerId), (previewSizing = { x: e.clientX, width: previewPx }))} onpointermove={(e) => previewSizing && (previewWidth = previewSizing.width - (e.clientX - previewSizing.x))} onpointerup={() => (previewSizing = null)}></span>{/if}
    </div>
  {:else if row.centre === Centre.Designs}
    <div class="agents-main"></div>
  {:else if row.centre === Centre.Data}
    <div class="agents-main" data-testid="data-main">
      {#if dataGone}<p class="data-gone" data-testid="data-gone" role="status">This {dataAt?.kind === DataKind.Table ? 'table' : 'view'} was removed elsewhere. What you see is its last state.</p>{/if}
      <div class="pill-layer">{@render followPill()}</div>
      <DataCursors open={dataAt?.id ?? null} drawn={dataAt !== null && dashboardResults[dataAt.id] !== undefined} />
      {@render dataBody(dataAt)}
    </div>
  {:else if row.centre === Centre.DesignSystem}
    <div class="agents-main" data-testid="design-system-main">{@render designBody()}</div>
  {/if}
{/snippet}

{#snippet dialogs()}
  {#if chatLayout}<PageVariantDialogs view={pageVariantView} refused={pageVariantRefused} bind:saving={variantSaving} bind:confirming={variantConfirming} ondiscard={discardVariant} onsave={(id, route, shared, dynamic) => toHost({ kind: ToHost.PageVariantToPage, id, route, shared, dynamic })} />{/if}
  <InviteClient open={inviteOpen} request={inviteRequest} onclose={() => { inviteOpen = false; inviteRequest = null; }} />
  {#if pageSheet}<Dialog label={pageSheet} testid="page-sheet" size={DialogSize.Small} onescape={() => (pageSheet = null)} onclose={() => (pageSheet = null)}>{#if pageSheet === PageSheet.New}<NewPage items={libraryItems} oncreate={createPage} ondone={() => (pageSheet = null)} />{:else if pageSheet === PageSheet.Seo}{@render seoEditor()}{:else}<AddWebPage bind:editing={() => true, (on) => on || (pageSheet = null)} added={flowsView.externals} offers={externalOffers} oncheck={() => toHost({ kind: ToHost.ExternalOffersList })} onadd={addExternal} onremove={removeExternal} onopen={(at) => ((pageSheet = null), openExternal(at))} />{/if}</Dialog>{/if}
  {#if loosePage}<RailPopover label={loosePage} testid="loose-page" onclose={() => (loosePage = null)}>{#if loosePage === LogoPage.Goals}{@render goalsPage()}{:else}{@render routinesPage()}{/if}</RailPopover>{/if}
  {#if appChoices}<AppPicker apps={appChoices.apps} current={appChoices.current} onpick={(app) => toHost({ kind: ToHost.PickApp, app })} onclose={() => (appChoices = null)} />{/if}
  {#if keysOpen && missingEnvNames.length && canSaveKeys}
    <KeysAsk
      names={missingEnvNames}
      saving={keysSaving}
      problem={keysProblem}
      onsave={(vars) => {
        keysSaving = true;
        keysProblem = '';
        toHost({ kind: ToHost.SaveKeys, vars });
      }}
      onask={() => {
        keysOpen = false;
        if (trouble) {
          askAiAbout(fixAsk(trouble));
        }
      }}
      onclose={() => {
        keysOpen = false;
        keysProblem = '';
      }}
    />
  {/if}
  {#if connectors.open}<ConnectorsDialog view={connectors.view} onsignin={() => (home.place === HomePlace.Project ? toHost({ kind: ToHost.SignIn }) : greeter.ports.signIn())} onlist={(filter) => toHost({ kind: ToHost.AppsList, filter })} onconnect={(toolkit) => toHost({ kind: ToHost.AppsConnect, toolkit })} ondisconnect={(toolkit, filter) => toHost({ kind: ToHost.AppsDisconnect, toolkit, filter })} onclose={closeConnectors} />{/if}
  <DesignSwipe pageUrl={url ?? ''} />
  {#if figmaOpen}<FigmaImport start={figmaStart} onsource={(source) => source === ImportSource.Penpot && openPenpot()} withPenpot={settings?.[SettingKey.Penpot] === true} onfeego={(file) => handOff({ source: DesignKind.Figma, file })} view={figma} onsignin={() => toHost({ kind: ToHost.SignIn })} onconnect={() => toHost({ kind: ToHost.FigmaConnect })} ondiff={(file) => (designSeen(file), toHost({ kind: ToHost.FigmaDiff, file }))} onpaste={(html) => toHost({ kind: ToHost.FigmaImportPaste, html })} onfile={(base64) => toHost({ kind: ToHost.FigmaImportFile, base64 })} onpictures={(files) => toHost({ kind: ToHost.FigmaImportPictures, files })} onapply={(keys) => toHost({ kind: ToHost.FigmaApply, keys })} onpick={(id, edit) => toHost({ kind: ToHost.FigmaPick, id, edit })} onrecheck={() => toHost({ kind: ToHost.FigmaStatus })} onclose={() => (figmaOpen = false)} onundo={() => toHost({ kind: ToHost.Undo })} onopen={openMade} onplace={(name) => ((leftTab = LeftTab.Components), showToast(`Select an element, then press + on ${name} in Components`))} >{#snippet penpotFlow()}<PenpotImport view={penpot} onkey={(instance, key) => toHost({ kind: ToHost.PenpotKey, instance, key })} onread={(file, consent) => toHost({ kind: ToHost.PenpotRead, file, consent })} ontokens={() => toHost({ kind: ToHost.PenpotTokens })} onboard={(board) => toHost({ kind: ToHost.PenpotBoard, board, at: picked ? sourceText(picked.source) : null })} onapply={(keys) => toHost({ kind: ToHost.PenpotApply, keys })} onfeego={(file) => handOff({ source: DesignKind.Penpot, file })} onopen={(url) => toHost({ kind: ToHost.External, url })} onclose={() => (figmaOpen = false)} />{/snippet}{#snippet pencilFlow()}<PencilImport files={penFiles} error={handoffError} onlist={() => toHost({ kind: ToHost.DesignFiles })} onfile={(file) => handOff({ source: DesignKind.Pencil, file })} onupload={(name, base64) => handOff({ source: DesignKind.Pencil, upload: { name, base64 } })} />{/snippet}</FigmaImport>{/if}
  {#if replaceAsk}<ImportReplaceDialog replaced={replaceAsk.replaced} onanswer={(yes) => answerReplace(replaceAsk!.id, yes)} />{/if}
  {#if sign && signInOpen && (signInAsked || !chatLayout)}<SignInDialog {sign} kind={signInShown} onsync={(browser) => toHost({ kind: ToHost.SignInSync, browser })} onopen={(browser) => toHost({ kind: ToHost.SignInOpenApp, browser })} onskip={skipSignIn} onaccess={() => toHost({ kind: ToHost.SignInOpenAccess })} />{/if}
  {#if revertNeeds}<RevertDialog needs={revertNeeds} onconfirm={(id) => (toHost({ kind: ToHost.RevertThrough, id }), (revertNeeds = null))} oncancel={() => (revertNeeds = null)} />{/if}
  {#if libraryOpen}<LibraryDialog items={libraryItems} canInsert={!!libraryAt} oninsert={insertPicked} onlink={(link) => external.link(link)} onclose={() => (libraryOpen = false)} />{/if}
  {#if bringing.url !== null}<BringDialog url={bringing.url} />{/if}
  {#if pairing && yourPhoneOpen}<PhoneDialog phase={pairing.state} link={pairing.link} phones={pairing.phones} onshow={() => toHost({ kind: ToHost.PairShow })} onremove={(id) => toHost({ kind: ToHost.PairRemove, id })} onbrowsersoff={() => toHost({ kind: ToHost.PairBrowsersOff })} onsignin={() => toHost({ kind: ToHost.SignIn })} onclose={() => (yourPhoneOpen = false)} />{/if}
  {#if settingsAt}<SettingsDialog start={settingsAt} values={settings} hidden={hiddenSettings} actions={settingActions()} shortcuts={chatLayout ? shortcutRows(shellNow) : CLASSIC_SHORTCUTS.map(({ keys, does }) => ({ keys, name: does }))} preferences={desktopShell?.preferences} onsetting={changeSetting} tohost={toHost} onclose={() => (settingsAt = null)} />{/if}
  {#if pluginsOpen}<PluginBrowser cards={cardsOf(plugins.rows)} problems={plugins.problems} canInstall={plugins.canInstall} onenable={(id, enabled) => toHost({ kind: ToHost.PluginEnable, id, enabled })} onremove={(id) => toHost({ kind: ToHost.PluginRemove, id })} oninstall={(source) => toHost({ kind: ToHost.PluginInstall, source })} onlink={(link) => external.link(link)} onclose={() => (pluginsOpen = false)} />{/if}

{/snippet}

{#snippet appChoice()}
  <ProjectMenu workspace={workspaceView} onpick={pickApp} />
{/snippet}

{#snippet chatColumn()}
  {#if paneId === null}
  <ChatColumn bind:this={mainColumn} {barred} alone={chatOnly} floating={chatFloats} onfloat={toggleWide} bind:allOpen={chatList} allAnchor={chatListAnchor} panels={!phone} defs={roster.defs} onsee={seeChange} update={deskNow.state?.updateReady && !((barred || wide) && home.place === HomePlace.Project) ? updatePill : undefined} branch={branchChip} apps={(phone || !deskBridge) && workspaceView?.projects.length ? appChoice : undefined} sheet={controlsPanel} home={homeChat} scroll={landed?.first?.scroll ?? null} controls={elementColumn} comments={commentsList} oncloseface={closeComments} logo={headerLogo} project={atHome ? (product.flow ? PRODUCT_TITLE : HOME_TITLE) : chatProject} folders={workFolders} def={chatLead ?? LEAD} store={wins.store(QUICK_ASK_SLUG) ?? firstStore} offer={chatOfferHere} {opening} greeting={!atHome && welcome.phase === WelcomePhase.New && (chatLayout || pagesShown())} context={chatContext} focusTick={chatFocus} onclearcontext={clearProposalContext} tohost={chatToHost} capture={() => shoot(false)} onconnect={() => (reopened = true)} {atHome} {phone} />
  {/if}
{/snippet}

{#snippet boardLead()}<BoardTools room={boardRoom} adds={soloFrame === null} onchat={chatBoard} />{/snippet}

{#snippet homeHead()}
  {#if atHome && !product.flow && !home.fresh}<HomeList view={home.view} talk={greeter} talked={home.talked} />{/if}
  {#if atHome && product.flow}<ProductHead onleave={() => greeter.maker()?.leave()} oncancel={() => greeter.maker()?.cancel()} onfill={(text) => aiDraft(text, firstStore)} />{/if}
{/snippet}

{#snippet contextMenu()}
  {#if atHome}<MenuRows groups={homeMenu(home.view?.recents ?? [], greeter.ports)} onclose={() => (worktrees.switcher = false)} />{/if}
  {#if workspaceView?.projects.length}<ProjectMenu inline workspace={workspaceView} onpick={(path) => ((worktrees.switcher = false), pickApp(path))} />{/if}
  {#if projectDrawn && treesState.view?.state !== GitState.Off}<WorktreeSwitcher onclose={() => (worktrees.switcher = false)} oncompare={compareWith} onmanage={() => ((worktrees.switcher = false), (worktrees.open = true))} />{/if}
  {#if !account.visitor && !atHome}<button type="button" class="fm-row" role="menuitem" data-testid="publish-row" disabled={waitingForHost} onclick={openPublishRow}><span class="fm-name">publish {pillTitle()}</span></button>{/if}
{/snippet}

{#snippet topPublish()}
  {#if !account.visitor}<span class="publish-anchor"><PublishButton publish={publishing} disabled={waitingForHost} oninfo={() => toHost({ kind: ToHost.PublishInfo })} ondeploy={(target) => request({ kind: ToHost.Publish, target }, [ToView.Publish], { done: (reply) => reply.kind === ToView.Publish && reply.running === null })} onagent={askAgentToHandoff} oncopy={copyPrompt} onopen={(url) => external.link(url)} plain={chatLayout} trigger={PublishTrigger.Hidden} summon={publishSummon} /></span>{/if}
{/snippet}

{#snippet topRow()}
  <div class="bar-lead">
    {#if railOn}<button type="button" class="rail-toggle" aria-label="Toggle sidebar" aria-expanded={railOpen} data-testid="rail-toggle" onclick={toggleRail}><PanelLeft size={16} /></button>{/if}
    {#if headerLogo}<span class="mark-slot" data-testid="header-logo">{@render headerLogo(LogoPlace.Header)}</span>{/if}
    <TopBarPill shell={Boolean(deskBridge)} {atHome} project={pillTitle()} branch={projectDrawn && treesState.view?.state === GitState.Ready ? currentBranch() : null} open={worktrees.switcher} onopen={(next) => (worktrees.switcher = next)} menu={contextMenu} {publishMark} publish={topPublish} />
    <TopChats shown={!railShown} label={CHATS_LABEL} expanded={chatList} activity={activityOf(ai.chats, leadStore.chat ?? null)} onchats={() => (chatList = !chatList)} bind:anchor={chatListAnchor} />
  </div>
  {@render workTabsRow()}
{/snippet}

{#snippet viewStrip()}
  {#if !barred}{@render workTabsRow()}{/if}
{/snippet}

{#snippet workTabsRow()}
  {#if paneId === null}
  {#if home.place === HomePlace.Project}<WorkTabs pieces={SHELL.zones[Zone.Tabs].filter(pieceShown)} pageActions={slugActions} share={shareBlock} publish={inVscode ? publishBlock : undefined} update={deskNow.state?.updateReady && (wide || barred) ? updatePill : undefined} tabs={barTabs} active={groupNow?.id ?? fullLayout.shown} entries={tabEntries} lists={tabLists} focus={focus ? { name: focus.name, on: focusUp, show: showFocusTab, close: closeFocusTab } : null} {seat} onselect={(entry) => (callPage(), selectWork(entry.views ? tabOf(entry.views.focus)! : entry))} onclose={closeWork} onpin={pinWork} onduplicate={duplicateWork} onothers={othersWork} onreopen={() => (callPage(), reopenWork())} recent={closedTabs} onrestore={(id) => (callPage(), restoreWork(id))} onmove={barMove} onopen={(kind, entry) => (callPage(), void openWork(kind, entry))} onlist={(tab, key, how) => (callPage(), void listWork(tab, key, how))} cansplit={(id, drop) => canPlace(id, fullLayout.shown, drop)} onsplit={(id, drop) => placeWork(id, fullLayout.shown, drop)} ondetach={detachWork} onscatter={(id) => arrange(scattered(fullLayout, id))} onbar={runBar} onback={() => go(history.back())} onforward={() => go(history.forward())} onreload={reloadPage} canback={canBack} canforward={canForward} apps={workspaceView && workspaceView.projects.length > 1 ? workspaceView.projects : []} currentApp={workspaceView?.current ?? null} onpickapp={pickApp} appNow={workspaceView && workspaceView.projects.length > 1 ? (workspaceView.projects.find((app) => app.path === workspaceView?.current) ?? null) : null} mainBranch={treesState.view?.base ?? null} publishMark={publishMark} canPublish={!account.visitor && !atHome} publishDisabled={waitingForHost} onpublish={openPublishRow} onmanage={() => ((worktrees.switcher = false), (worktrees.open = true))} oncompare={compareWith} hasGit={projectDrawn && treesState.view?.state !== GitState.Off} />{/if}
  {/if}
{/snippet}

{#snippet paneSwitch(ids: string[], id: string)}
  <div class="pane-switch" data-testid="pane-switch"><Segmented options={ids.map((one) => ({ value: one, label: tabOf(one)?.title ?? '' }))} value={id} label="View" onpick={(one) => activateWork(tabOf(one)!)} /></div>
{/snippet}

{#snippet paneHead(id: string)}
  {@const tab = paneId === null ? tabOf(id) : undefined}
  {#if tab && narrow && groupNow}
    {@render paneSwitch(membersIn(groupNow), id)}
  {:else if tab}
    <PaneHead tab={id} title={tab.title} icon={TABS[tab.kind].icon} on={id === viewsNow.focus} groups={paneRows(tab)} />
  {/if}
{/snippet}

{#snippet sideRail()}
  {#if paneId !== null}<div style:width="{paneNow.state?.left ?? 0}px"></div>{:else}
  {#if railOn}<AreaBoundary><SideRail open={railOpen} bind:width={railWidth} onsave={saveRailWidth} ondrag={railDragState} projects={railProjects} chats={railChats} rail={railData} currentChat={leadStore.chat ?? null} currentProject={currentKey ?? projectName} filter={deskNow.state?.filter} selections={deskNow.state?.selections ?? []} local={!deskBridge} ontoast={showToast} onnewchat={newRailChat} onusage={openUsage} {usageOpen} ring={account.visitor === undefined ? usageRing : null} account={account.state === AccountState.SignedIn ? (account.email ?? null) : null} team={teamMenuOf(teams)?.current.name ?? null} onact={railAct} waiting={account.state === AccountState.Waiting} onsignin={() => accountAction(ToHost.SignIn)} oncancel={() => accountAction(ToHost.CancelSignIn)} onsignout={() => accountAction(ToHost.SignOut)} onsettings={() => openSettings()} oninvite={home.place === HomePlace.Project ? manageTeam : null} onconnect={account.visitor === undefined ? openConnectors : null} pairing={account.visitor ? null : pairing} onpair={() => toHost({ kind: ToHost.PairShow })} logo={logoBlock} /></AreaBoundary>{/if}
  {#if railOn && usageOpen && account.visitor === undefined}<AreaBoundary><UsagePanel report={usageReport} credits={ai.credits} agents={ai.agents} signedIn={account.state === AccountState.SignedIn} by={usageBy} onclose={() => (usageOpen = false)} onbuy={buyCredits} onsignin={() => accountAction(ToHost.SignIn)} onperiod={usagePeriod} /></AreaBoundary>{/if}
  {/if}
{/snippet}

{#snippet openingStopped(problem: { message: string })}
  <StageWait><EmptyState testid="opening-problem" line={problem.message} action={boot.back ? 'See what it needs' : undefined} onaction={() => boot.back && location.assign(boot.back)} /></StageWait>
{/snippet}

{#snippet notLoaded()}
  {#if url && previewState === Preview.PageNotLoaded}
    <div class="not-loaded" data-testid="preview-not-loaded" role="alert"><EmptyState line={emptyText(previewState)} action={TRY_AGAIN.label} onaction={retryPage} /></div>
  {/if}
{/snippet}

{#snippet workArea()}
  {#if atHome && !product.flow}
    <HomeStart projects={deskBridge && deskNow.state ? { desk: deskBridge, snapshot: deskNow.state } : null} line={home.problem} onfolder={greeter.ports.pickFolder} onproject={greeter.freshen} bare={home.fresh} />
  {:else if home.place !== HomePlace.Project}
    <StageWait />
    {#if product.flow}<div class="product" transition:fade={{ duration: STAGE_FADE_MS }}><ProductStage flow={product.flow} /></div>{/if}
  {:else if sideTab === SideTab.Page && (url ? hasHome && !stageSeen : true)}
    <div class="stage-wait" out:fade={{ duration: STAGE_FADE_MS }}>{#if openingProblem}{@render openingStopped(openingProblem)}{:else}<StageWait line={url ? LOADING_LINE.toLowerCase() : waitingForHost ? boot.stepLine : server === ServerState.Running || server === ServerState.Stopped ? '' : server === ServerState.Detecting && serverReason ? serverReason : serverLook(server).label} picture={home.arrival?.stage} keyFor={stageKeyFor} />{/if}</div>
  {/if}
  {#if row.centre === Centre.Cms}{@render centreBody()}{/if}
    {#if workTabs.length === 0 && !noTabs}<div class="tab-view" data-testid="pages-coming"><p class="pages-coming">pages show up here as they are made</p></div>{/if}
    {#if sideTab === SideTab.Studio && !studio.editing}
      {@const TabView = TABS[sideTab].view!}
      <div class="tab-view" data-testid="tab-view"><AreaBoundary><TabView /></AreaBoundary></div>
    {/if}
    {#if boardGone}
      <div class="tab-view" data-testid="tab-view"><EmptyState testid="board-gone" line={GONE[boardGone].line} action={GONE[boardGone].action} onaction={GONE[boardGone].run} /></div>
    {:else if soloFrame && boards.open !== null}
      <button type="button" class="boards-back" title="back to the whole board" data-testid="frame-back" onclick={() => wholeBoard(boards.open!)}><ArrowLeft size={16} /><span>{boardOf(boards.open)?.title ?? 'board'}</span></button>
    {:else if sideTab === SideTab.Boards && boards.open !== null && (pagesShown() || boards.list.length > 1)}
      <button type="button" class="boards-back" data-testid="boards-back" onclick={boardsBack}><ArrowLeft size={16} />boards</button>
    {/if}
{/snippet}

{#snippet viewBody(id: string)}
  {@const tab = paneId === null && !framed.includes(id) ? tabOf(id) : undefined}
  {#if tab}
    {@const TabView = TABS[tab.kind].view}
    <div class="tab-view" class:compare-tab={tab.kind === SideTab.Compare} data-testid="tab-view">
      {#if holdsCanvas(id)}
        <EmptyState testid="view-waiting" line="one page or board at a time." action="show it here" onaction={() => activateWork(tab)} />
      {:else if TabView}
        <AreaBoundary><TabView /></AreaBoundary>
      {:else if tab.kind === SideTab.Document && tab.arg}
        <DocumentTab path={tab.arg} />
      {:else if tab.kind === SideTab.Plugin && tab.arg}
        {@render pluginPanel(tab.arg)}
      {:else if tab.kind === SideTab.Changes}
        <ChangesTab git={changesGit} edits={changes.length ? changeEdits : undefined} />
      {:else if tab.kind === SideTab.Compare && treesState.compare}
        <CompareView {route} env={propEnv} onclose={closeCompare} />
      {:else if tab.kind === SideTab.DesignSystem}
        {@render designBody()}
      {:else if tab.kind === SideTab.Boards && !(workBack && id === workTab)}
        <BoardsGrid boards={boards.list} onopen={(board) => boardInTab(board, id)} onnew={async () => { const board = await newBoard(); board && boardInTab(board, id); }} />
      {:else if tab.kind === SideTab.Data}
        {#if id === workTab}
          {#if dataGone}<p class="data-gone" data-testid="data-gone" role="status">This {dataAt?.kind === DataKind.Table ? 'table' : 'view'} was removed elsewhere. What you see is its last state.</p>{/if}
          <div class="data-pill">{@render followPill()}</div>
          <DataCursors open={dataAt?.id ?? null} drawn={dataAt !== null && dashboardResults[dataAt.id] !== undefined} />
        {/if}
        {@render dataBody(dataOfTab(tab))}
      {/if}
    </div>
  {/if}
{/snippet}

{#snippet pluginPanel(key: string)}
  {@const panel = plugins.sidePanel.find((one) => panelKey(one) === key)}
  {#if panel}
    <iframe class="plugin-panel" title={panel.entry.title} sandbox="allow-scripts" srcdoc={panel.entry.html}></iframe>
  {:else}
    <EmptyState line="this plugin panel is not available" />
  {/if}
{/snippet}

{#snippet boardLayers(part: BoardsPart)}
  <BoardsBar {part} live={layers} {picked} selected={selectedKeys} hidden={hiddenNow} locked={lockedNow} open={layersOpen} dragging={layerDrag} inner={innerActions} />
{/snippet}

{#snippet pagePanels()}
    {#if sideTab === SideTab.Page || boardUp || fieldsUp}
      <div class="side-panels" data-testid="side-panels">
        {#if sideTab === SideTab.Page && strip.open}
          <LayersStrip open={true} ontoggle={toggleStrip}><div class="layers" role="tree" aria-label="Layers" data-testid="layers">{@render layersList()}</div></LayersStrip>
        {/if}
        {#if boardUp && strip.open}
          <LayersStrip open={true} ontoggle={toggleStrip}><div class="layers">{@render boardLayers(BoardsPart.Layers)}</div></LayersStrip>
        {/if}
        {#if sideTab === SideTab.Page && add.open}
          <PickerPanel tab={add.tab} ontab={(tab) => (add.tab = tab)} onclose={() => showAdd(false)} library={libraryItems} rows={projectComponents} previews={shots} waiting={placing?.name ?? null} onlibrary={(item) => pickToInsert({ kind: PickKind.Library, id: item.id, name: item.name })} oncomponent={(row) => pickToInsert({ kind: PickKind.Component, row, name: row.name })} oncancel={() => (placing = null)} />
        {/if}
        {#if fieldsUp}<FieldsPanel>{@render elementColumn()}</FieldsPanel>{/if}
      </div>
    {/if}
{/snippet}

{#snippet missingFont()}
  {#if fontNotice}
    <div class="notice missingfont" data-testid="font-notice">
      <MissingFont missing={fontNotice} project={palette.fonts.filter((name) => !palette.missing.some((m) => m.family === name))} onreplace={replaceFont} onload={loadFont} />
      <CloseButton onclose={() => dismissedFonts.add(fontNotice!.family)} />
    </div>
  {/if}
{/snippet}

{#snippet overViews()}
    <div class="over-pill">{#if inUse && !pillMenu && !playNav.active}{#if noticeLine}<NoticeLine line={noticeLine} />{:else if chatLayout}{@render missingFont()}{/if}{/if}{#if !pillMenu}<ViewLine />{/if}</div>
{/snippet}

{#snippet pill()}
    {#if projectDrawn && inUse && url && !playNav.active && (sideTab === SideTab.Page || (sideTab === SideTab.Boards && boards.open !== null))}<ActionPill pieces={SHELL.zones[Zone.Pill]} bind:open={pillMenu} {canUndo} {canRedo} groups={pillGroups} language={localeNow} onundo={() => toHost({ kind: ToHost.Undo })} onredo={() => toHost({ kind: ToHost.Redo })} onpreview={previewPage} oncomments={openComments} unread={tabCount(unreadComments, COMMENTS_BADGE_CAP)?.text} {mode} onmode={chooseTool} chat={chatFloat} lead={sideTab === SideTab.Boards ? boardLead : undefined} />{/if}
{/snippet}

<div class="shell {frameClasses(chatLayout)}" class:phone class:chat-layout={chatLayout} class:rail-on={railOn} class:rail-open={railOpen} class:rail-resizing={railDragging} class:guest class:covered style={`--row: ${rowPx}px; --cloud-bar: ${cloudBarPx}px; --rail-width: ${railWidthNow}px`}>
{#if skin === Skin.Chat}
{#if guest && seat?.cut?.chats.length}<PageCut cut={seat.cut} />{/if}
{#if seat && !guest}<ShellHole {covered} reached={seat.reached === true} />{/if}
<ChatShell side={fullLayout.chat} onside={(side) => (layout = withChat(fullLayout, side))} bind:room={viewRoom} bind:floatAt={chatFloat} views={{ layout: fullLayout, views: viewsNow, keeps: groupNow ? membersIn(groupNow) : [], lead: workTab, headed: groupNow !== null, holds: holdsCanvas, strip: viewStrip, head: paneHead, body: viewBody, onlayout: arrange, onfocus: (id) => (layout = shownTab(fullLayout, id)), onplace: placeWork, canplace: canPlace }} over={overViews} plan={SHELL} width={columnWidth} bind:dragged={chatWidth} resumed={paneNow.state?.chatPx ?? resumedWidth} widthKey={paneId === null ? widthKey : null} bind:chatPx bind:left={shellLeft} floating={chatFloats} alone={chatOnly} bare={guest} floatKey={projectName || 'project'} resumedFloat={workFloat} onfloatchange={(one) => (savedWorkFloat = one)} onback={toggleWide} onfloat={toggleWide} page={appPage} pageHidden={row.view !== ViewRole.Main} {projectDrawn} thumbing={!!thumbing} bar={barred ? topRow : undefined} pieces={{ [Piece.Projects]: sideRail, [Piece.Chat]: chatColumn, [Piece.Work]: workArea, [Piece.Layers]: pagePanels }} {pill} {dialogs} />
{#each framed as id (id)}
  {@const tab = tabOf(id)}
  {#if tab}<PagePane {id} title={tab.title} state={{ ...paneState, used: usedFrame === id }} onfocus={() => usedFrame === id || (layout = shownTab(fullLayout, id))} ontab={paneMoved} ontool={(next) => next === mode || setMode(next)} onask={({ text, pictures, context, mode }) => toChat((store) => aiRun(text, pictures, context, store, mode))} ondraft={(text) => toChat((store) => aiDraft(text, store))} />{/if}
{/each}
{:else}
<AreaBoundary><ModeRail mode={active} news={follows.state.news.map((place) => MODE_OF_PLACE[place])} onmode={pickSwitch} modes={!hides(Part.ModeSwitch)} pins={railPins} active={pinActive} onpin={openNavPin} onunpin={(target) => writeNav(unpinned(nav, target))} onpinmove={(dragged, onto) => writeNav(dropPin(nav, dragged, onto))}>
  {#snippet agents()}
  <AgentRail defs={roster.defs} chats={ai.chats} unread={agentFocus.unread} current={wins.front} open={wins.visible} minimised={wins.minimised} waiting={wins.waiting} onpick={pickRailAgent} onedit={editRailAgent} onchat={chatWith} onnew={newRailAgent} onscan={scanAgents} onall={allChats} swipe={swipe.cards.length} swipeOpen={swipe.open} onswipe={() => (swipe.open ? (swipe.open = false) : openSwipe())} found={agentImport.found} ignored={agentImport.ignored} onimport={importAgents} onskipimport={ignoreAgents} onrestore={restoreAgents} onstate={setAgentState} />
  {/snippet}
  {#snippet top()}
  <RailTip label="Feega menu: settings and account">{@render feegaBlock()}</RailTip>
  {/snippet}
  <BranchesButton open={worktrees.open} ontoggle={() => (worktrees.open = !worktrees.open)} />
  <ConnectorsButton disabled={waitingForHost} />
</ModeRail></AreaBoundary>
<div class="win-gap" style:width="{phone ? 0 : wins.insets.left}px" aria-hidden="true"></div>
<main bind:clientWidth={viewW} class:phone data-sheet={sheetOn ?? 'closed'} style={`--row: ${rowPx}px; grid-template-columns: ${LEFT_COLUMN[row.left]()}px minmax(0, 1fr) ${rightPx}px; grid-template-rows: auto minmax(0, 1fr); --bar: ${barPx}px; --left: ${leftPx}px`} class:sizing={sizing || leftSizing || modeSwitching} class:bare class:slim-bar={slim} class:beside class:flows={shown === ViewKind.PagesCanvas} class:paged={shown === ViewKind.PagesCanvas && pageFocus !== null} data-server={server} data-mode={active} data-left={row.left} data-view={row.view} data-thumbing={thumbing ? '' : undefined} data-aside={row.rightAside ? 'on' : 'off'} class:preview={showPreview} class:variant={pageVariantView?.active != null}>
  {#if !phone}
  <header class="toolbar" bind:clientHeight={toolbarH} data-testid="toolbar">
    <div class="tb-left">
    <SideToggle side={Side.Left} on={listed ? !cmsLeftClosed : !leftClosed} title={cms ? 'Collections' : dataMode ? 'Tables and views' : 'Layers (⇧⌘\\)'} label="Toggle sidebar" testid="left-toggle" onclick={() => ((listed ? (cmsLeftClosed = !cmsLeftClosed) : (leftClosed = !leftClosed)), savePrefs())} />
    <div class="pill-wrap">
    {#if pagesShown() || treesState.view?.state === GitState.Ready}<button type="button" class="branch-pill" title="Switch worktree (⌥[ ⌥]). Compare ({COMPARE_KEY_LABEL})" aria-label="Active branch" data-testid="worktree-indicator" class:on={worktrees.switcher} onclick={() => (worktrees.switcher = !worktrees.switcher)}><GitBranchIcon size={13} /><span>{treesState.view ? currentBranch() : 'Branch'}</span>{#if othersLive}<i class="pill-live" data-testid="pill-live"></i>{/if}</button>{/if}
    {#if worktrees.switcher}<WorktreeSwitcher onclose={() => (worktrees.switcher = false)} oncompare={compareWith} />{/if}
    </div>
    </div>
    {#if shown === ViewKind.PagesCanvas && pageFocus === null && active === SwitchMode.Flows}<div class="tb-flows"><FlowsDeviceSwitch mode={deviceModeOf(deviceChoice.chosen, flows.state.flows)} onmode={(next) => (deviceChoice.chosen = next)} /><button type="button" class="tb-record" title="Record a flow: use the page, Feega draws each step" data-testid="canvas-record" onclick={recordFlow}><span class="rec" aria-hidden="true"></span>Record flow</button></div>{/if}
    <div class="tb-center">
    {#if !hides(Part.TopBar)}
    {#if !hides(Part.Navigation)}
    <div class="nav">
      {#if navShown}
      <button type="button" class="icon" title="Back (⌘[)" disabled={!canBack} onclick={() => go(history.back())}><ArrowLeft size={15} /></button>
      <button type="button" class="icon" title="Forward (⌘])" disabled={!canForward} onclick={() => go(history.forward())}><ArrowRight size={15} /></button>
      {/if}
      <button type="button" class="icon" title="Reload (⌘R)" onclick={() => go(route)}><RotateCw size={14} /></button>
    </div>
    {/if}
    {#if !hides(Part.Address)}
    <form class="address" onsubmit={(e) => (e.preventDefault(), goTyped(address))}>
      <ServerPopover state={server} reason={serverReason} info={serverInfo} onopen={(link) => external.link(link)} onaction={serverAction} onattach={serverReach === ServerReach.Any ? (address) => toHost({ kind: ToHost.AttachUrl, url: address }) : null} />
      <BadgesToggle visibility={badgeVisibility} ontoggle={toggleBadges} />
      <ChecksMenu bind:open={checksOpen} {...checks} seo={seoEditor} />
      {#if focusRow}<ComponentParams row={focusRow} props={componentProps} />{:else}<PageAddress bar={pageBar} bind:address path={shownRoute} onopen={openPicked} onadd={typedExample} />{/if}
      {#if sign}<SignInMenu {sign} onsync={(browser) => toHost({ kind: ToHost.SignInSync, browser })} onforget={() => toHost({ kind: ToHost.SignInForget })} onaccess={() => toHost({ kind: ToHost.SignInOpenAccess })} />{/if}
      <PageMenu onchat={() => addToChat(currentPageSpec())} pageState={pageState} {proposals} {proposalRefused} variantView={pageVariantView} variantRefused={pageVariantRefused} onstate={pickPageState} onreview={() => askAiAbout(reviewPagePrompt(shownRoute))} onideas={() => askAiAbout(ideasPrompt(shownRoute))} onproposalopen={openProposal} onproposalaccept={(id) => toHost({ kind: ToHost.ProposalAccept, id })} onproposaldiscard={(id) => toHost({ kind: ToHost.ProposalDiscard, id })} onvariantuse={(id) => toHost({ kind: ToHost.PageVariantUse, id })} onvariantnew={(name) => toHost({ kind: ToHost.PageVariantNew, name, route })} onvariantapply={(id) => toHost({ kind: ToHost.PageVariantApply, id })} onvariantdiscard={(id) => toHost({ kind: ToHost.PageVariantDiscard, id })} onvariantshare={(id, shared) => toHost({ kind: ToHost.PageVariantShare, id, shared })} onvariantsave={(id, route, shared, dynamic) => toHost({ kind: ToHost.PageVariantToPage, id, route, shared, dynamic })} />
      <button type="button" class="open-external" title="Open in a browser" aria-label="Open in a browser" data-testid="open-in-browser" onclick={openInBrowser}><ExternalLink size={13} /></button>
    </form>
    {/if}
    {#if localeNow && localeInfo && !cms}<LocaleSwitch locales={localeInfo.locales} active={localeInfo.active} onpick={pickLocale} />{/if}
    <div class="tb-optional">
    {#if !hides(Part.DeviceSize) && pageViewShown}<PageModeSwitch mode={pageView.mode} device={pageView.device} custom={pageView.custom} area={pageView.area} onmode={(next) => (pageView.mode = next)} ondevice={(next) => (pageView.device = next)} onwidth={(w) => ((pageView.custom = snapped(w)), (pageView.device = Size.Custom))} />{/if}
    {#if !hides(Part.DeviceSize) && !pageViewShown}<DeviceBar {size} {fit} onsize={shown === ViewKind.PagesCanvas ? focusDevice : pickSize} onwidth={(w) => ((custom = snapped(w)), (size = Size.Custom), savePrefs())} />{/if}
    {#each plugins.topBar as item (item.plugin + item.entry.id)}<button type="button" class="plugin-action" data-testid="plugin-action" onclick={() => plugins.host.action(item.plugin, item.entry.id)}>{item.entry.title}</button>{/each}
    {#if !hides(Part.Theme)}<SchemeToggle scheme={shownScheme} extras={extraThemesOf(themes)} choice={extraChosen ? themeName : null} onscheme={switchScheme} onchoose={chooseExtra} />{/if}
    </div>
    {#if isViewOnly(account)}<span class="zoom" data-testid="view-only">View only</span>{/if}
    {/if}
    </div>
    <div class="tb-right">
    {#if loneMore}{@render moreMenu('bottom')}{/if}
    <PeerAvatars {peers} me={selfAvatar(account.email)} onjump={jumpToPeer} />
    {#if pageViewShown}<AddToBoard capture={viewOfPage} testid="page-add-to-board" />{/if}
    {#if pageViewShown}<button type="button" class="tb-play" title="Play the page (P)" data-testid="page-play" aria-label="Play" onclick={() => pageCommand.play++}><Play size={14} /></button>{/if}
    {@render shareBlock()}
    {@render publishBlock()}
    {#if row.right !== RightPanel.None}<SideToggle side={Side.Right} on={cms ? showPreview : !barClosed && !barYields && !barIdle} disabled={cms && !canTogglePreview(cmsAt)} title={cms ? 'Preview' : 'Sidebar (⌘\\)'} testid="bar-toggle" onclick={() => (cms ? ((previewChoice = togglePreview(cmsAt, previewChoice)), savePrefs()) : toggleBar())} />{/if}
    </div>
  </header>
  {/if}
  {#if !phone}
  <aside class="left" class:closed={listed ? cmsLeftClosed : leftClosed}>
  <AreaBoundary>
    {#if flowsBar}
      <FlowsBar missing={missingPictures} onfill={() => void pictures.poke()} rows={flows.state.flows.map((entry) => ({ slug: entry.flow.slug, name: entry.flow.name, mark: flowMarks[entry.flow.slug] ?? FlowMark.None }))} onopen={(slug) => (landing = { kind: FocusKind.Flow, slug })} onrecord={recordFlow} onfind={() => askAiAbout(FLOWS_PROMPT)} onagents={() => askAiAbout(AGENT_FLOWS_PROMPT)} />
    {:else if boardsBar}
      {@render boardLayers(BoardsPart.All)}
    {:else if row.left === LeftPanel.Tables}
      <DataBar lists={dataLists} selection={dataAt} onpick={pickData} onmove={(dragged, onto) => writeNav({ ...nav, views: movedBefore(dataLists.views.map((v) => v.id), dragged, onto) })} />
    {:else if row.left === LeftPanel.Collections}
      <CollectionsBar pages={contentPages} views={dataViews} dots={pageDotsNow} selection={cmsAt} sets={collectionSets} onset={(id) => (cmsAt = { kind: CollectionKind.Entries, id })} onpage={pickPage} onview={openView} onlink={(link) => external.link(link)} />
    {:else if row.left === LeftPanel.Editor}
    <Tabs.Root class="left-root" bind:value={leftTab} onValueChange={(value) => (savePrefs(), listTab(value))}>
    <div class="left-head">
    <ScrollTabs class="tab-list left-tabs">
      <Tabs.Trigger value={LeftTab.Layers} class="tab" data-testid="layers-tab">Pages</Tabs.Trigger>
      <Tabs.Trigger value={LeftTab.Components} class="tab" data-testid="components-tab">Components</Tabs.Trigger>
    </ScrollTabs>
    <button type="button" class="icon insert" title="Insert" aria-label="Insert" data-testid="insert-button" onclick={(e) => openAddMenu(e.currentTarget.getBoundingClientRect().left, e.currentTarget.getBoundingClientRect().bottom + 4)}><Plus size={15} /></button>
    </div>
    <Tabs.Content value={LeftTab.Layers} class="pages-layers-tab">
    <PagesAndLayers share={pagesShare} onshare={(next) => (pagesShare = next)}>
      {#snippet pages()}
      <ProjectMenu workspace={workspaceView} onpick={pickApp} />
      <PagesList onimport={openFigma} onwarm={(route) => (warmRoute = route)} pagesNav={nav.pages} rows={listedPages} items={libraryItems} open={pageFolders} onfolders={(open) => ((pageFolders = open), savePrefs())} onopen={openPage} onlibrary={() => toHost({ kind: ToHost.LibraryList })} onweb={() => (addingWeb = true)} oncreate={createPage} problems={siteChecks.problems(listedPages)} onissue={(page) => openIssue(page, page.issues[0])} />
      <AddWebPage bind:editing={addingWeb} added={flowsView.externals} offers={externalOffers} oncheck={() => toHost({ kind: ToHost.ExternalOffersList })} onadd={addExternal} onremove={removeExternal} onopen={openExternal} />
      {/snippet}
      {#snippet layersTree()}
      <LayersHead disabled={!picked} onadd={(kind) => addElement(kind)} onlibrary={openLibrary} />
      <div class="layers" role="tree" aria-label="Layers" data-testid="layers">
        {@render layersList()}
      </div>
      {/snippet}
    </PagesAndLayers>
    </Tabs.Content>
    <Tabs.Content value={LeftTab.Components} class="scroll-tab">
      <ComponentsList onimport={openFigma} rows={projectComponents} listing={componentsListing} closed={componentFoldersClosed} onfolders={(closed) => ((componentFoldersClosed = closed), savePrefs())} onopen={openComponent} oninsert={picked ? (row) => toHost({ kind: ToHost.ComponentInsert, file: row.file, name: row.name, at: sourceText(picked!.source), place: AddPlace.After }) : undefined} onboard={(row) => putOnBoard({ file: row.file, name: row.name })} oncompare={barCompare.kind === BarCompare.Hidden ? undefined : compareComponent} oncanvas={COMPONENTS_CANVAS_RELEASED ? () => openCanvas(CanvasKind.Components) : undefined} />
    </Tabs.Content>
    <Tabs.Content value={LeftTab.Comments} class="scroll-tab">
      {@render commentsList()}
    </Tabs.Content>
    </Tabs.Root>
    {/if}
    {#if notices || heavyInStack || pairing?.joined}<NoticesStack phone={chatLayout ? null : (pairing?.joined ?? null)} onphoneremove={removePhone} heavyPages={heavyInStack} onheight={answerHeight} whatsNew={notices?.notices.whatsNew ?? null} update={notices?.notices.update ?? null} updateHow={notices?.updateHow ?? null} askEmail={emailDue} onlink={(url) => external.link(url)} onemail={answerEmail} />{/if}
    {#if !leftClosed && !listed}<span class="edge-right" role="separator" aria-orientation="vertical" aria-label="Resize Layers" title="Drag to resize, double-click to reset" onpointerdown={(e) => ((e.currentTarget as HTMLElement).setPointerCapture(e.pointerId), (leftSizing = { x: e.clientX, width: leftPx }))} onpointermove={(e) => leftSizing && (leftWidth = leftSizing.width + (e.clientX - leftSizing.x))} onpointerup={() => leftSizing && ((leftSizing = null), (leftWidth = leftPx), savePrefs())} ondblclick={() => ((leftWidth = LEFT_DEFAULT_PX), savePrefs())}></span>{/if}
  </AreaBoundary>
  </aside>
  {/if}
{@render appPage()}
{@render dialogs()}
  {#if !phone}
  <aside class="right" class:closed={(barClosed || barYields || barIdle) && !resultsOn} inert={isViewOnly(account)} onpointerenter={editPicture.now} onfocusin={editPicture.now} data-testid="right-bar" data-view-only={isViewOnly(account) ? "true" : undefined}>
  <AreaBoundary>
    {#if resultsOn}
      <div class="results" data-testid="swarm-results">
        <header><span>Test results</span><button type="button" class="results-close" aria-label="Close results" data-testid="swarm-results-close" onclick={() => swarmDock.hidePanel()}><X size={14} /></button></header>
        <div class="results-body"><SwarmTests onask={askAiAbout} fileOf={(route) => pages.find((row) => row.route === route)?.file ?? null} /></div>
      </div>
    {/if}
    {#if !barClosed}<span class="edge" role="separator" aria-orientation="vertical" aria-label="Resize sidebar" title="Drag to resize, double-click to reset" onpointerdown={grabEdge} onpointermove={dragEdge} onpointerup={dropEdge} ondblclick={() => ((barWidth = BAR_DEFAULT_PX), savePrefs())}></span>{/if}
    <Tabs.Root bind:value={tab} class="tabs">
      {#if plugins.sidePanel.length}
      <ScrollTabs class="tab-list">
        <Tabs.Trigger value={Tab.Properties} class="tab" data-testid="style-tab">{TAB_LABEL[Tab.Properties]}</Tabs.Trigger>
        {#each plugins.sidePanel as panel (panel.plugin + panel.entry.id)}<Tabs.Trigger value={`plugin:${panel.plugin}/${panel.entry.id}`} class="tab" data-testid="plugin-tab">{panel.entry.title}</Tabs.Trigger>{/each}
      </ScrollTabs>
      {/if}
      <Tabs.Content value={Tab.Properties}>
        {#if !chatLayout}{@render barBody()}{/if}
      </Tabs.Content>
      {#each plugins.sidePanel as panel (panel.plugin + panel.entry.id)}
        <Tabs.Content value={`plugin:${panel.plugin}/${panel.entry.id}`}>
          <iframe class="plugin-panel" title={panel.entry.title} sandbox="allow-scripts" srcdoc={panel.entry.html}></iframe>
        </Tabs.Content>
      {/each}
    </Tabs.Root>
  </AreaBoundary>
  </aside>
  {/if}
{@render centreBody()}
</main>
<div class="win-gap" style:width="{phone ? 0 : wins.insets.right}px" aria-hidden="true"></div>
<AreaBoundary><ChatWindows windows={wins} {phone} offer={chatOffer} {opening} greeting={!atHome && welcome.phase === WelcomePhase.New && (chatLayout || pagesShown())} defs={roster.defs} chats={ai.chats} unread={agentFocus.unread} preview={pageUrlOf(route, url)} bind:area={winArea} bind:settingsSlug cloud={cloudPresent ? cloudAgentView : null} onundo={(id) => toHost({ kind: ToHost.AgentUndo, id })} onsave={(next) => toHost({ kind: ToHost.AgentDefSave, agent: next })} onremove={removeAgentDef} onclearcontext={clearProposalContext} context={chatContext} focusTick={chatFocus} tohost={toHost} capture={() => shoot(false)} onconnect={() => (reopened = true)} /></AreaBoundary>
{/if}
<WorktreeFrame oncompare={mainTarget ? () => void openCompare(mainTarget) : undefined} entered={worktreeEntered} onback={() => toHost({ kind: ToHost.AgentRunLeave })} />
{#if beforeAfter.shown}
  <BeforeAfterView shown={beforeAfter.shown} />
{/if}
</div>

{#if worktrees.open}
  <WorktreePanel onclose={() => (worktrees.open = false)} onchat={openInMainChat} />
{/if}

{#if chatLayout && swarmDock.panel}
  <aside class="results results-float" data-testid="swarm-results">
    <header><span>Test results</span><button type="button" class="results-close" aria-label="Close results" data-testid="swarm-results-close" onclick={() => swarmDock.hidePanel()}><X size={14} /></button></header>
    <div class="results-body"><SwarmTests onask={askAiAbout} fileOf={(route) => pages.find((row) => row.route === route)?.file ?? null} /></div>
  </aside>
{/if}

{#if treesState.compare && !chatLayout}
  <CompareView {route} env={propEnv} onclose={closeCompare} />
{/if}

<SwipesFeed />

{#if swipe.open}
  <SwipeOverlay onclose={() => (swipe.open = false)}>
    {#snippet children()}
      <ReviewDeck base={url ?? ''} project={projectName} pageUrl={swipePageUrl} doing={swipeDoing} onchange={swipeChat} onask={() => ((swipe.open = false), allChats())} onclose={() => (swipe.open = false)} />
    {/snippet}
  </SwipeOverlay>
{/if}

{#if sessionEnded && (cutOff.cut === Cut.None || cutOff.cut === Cut.Over)}<SessionEnded />{/if}
<CutOff />
<LostEdits lost={wayBack?.lost ?? []} />
<RefCard />


{#if phone}
  <PhoneTop name={phoneName} line={phoneSaved} {mode} onleave={leave} onname={() => PHONE_TAB[phoneHere]()} onmode={setMode}>
    {#snippet share()}{@render shareBlock(ShareLook.Round)}{/snippet}
  </PhoneTop>
  {#if phoneViews.length > 1 && sheetOn === null}<div class="phone-views">{@render paneSwitch(phoneViews, workTab)}</div>{/if}
  {#if sheetOn !== SheetKind.Element}<PhoneNav def={fromAgent ? chatDef() : null} life={sheetOn !== null || wins.visible.length > 0 ? Life.Still : Life.Alive} on={sheetOn === SheetKind.Project ? projectTab : sheetOn === SheetKind.More ? NavTab.More : barTabOf(active, boardUp ? NavTab.Boards : active === SwitchMode.Flows ? NavTab.Flows : NavTab.Pages)} onpick={(tab) => PHONE_TAB[tab]()} />{/if}
  {#if sheetOn === SheetKind.Project}
    <PhoneFrame title="your project" label="Your project" testid="phone-project" full onclose={sheetsClose}>
      <PhoneProject tone={phoneTone} tab={projectTab} pages={phonePages} boards={phoneBoards} flows={phoneFlows} ontab={(tab) => (projectTab = tab)} onopen={phoneOpen} onnew={phoneNew} />
    </PhoneFrame>
  {/if}
  {#if phoneFlowsOn}
    <PhoneFlow flow={phoneFlow} onopen={(route) => phoneOpen(NavTab.Pages, route)} onask={() => PHONE_TAB[NavTab.Feego]()} />
  {/if}
  {#if phoneBoardOn && sheetOn === null && !phoneItem}
    <button type="button" class="board-plus" aria-label="Add to board" data-testid="phone-board-plus" onclick={() => sheetsOpen(SheetKind.Add)}>+</button>
  {/if}
  {#if phoneBoardOn && sheetOn === SheetKind.Add && boardTools.api}
    {@const api = boardTools.api}
    <PhoneBoardAdd pages={api.pages} onnote={() => addAndClose(api.text)} onpicture={(file) => addAndClose(() => api.imageFile(file))} onlink={(address) => addAndClose(() => api.link(address))} onpage={(route) => addAndClose(() => api.view(route, Size.Phone))} onclose={sheetsClose} />
  {/if}
  {#if phoneItem && boards.open && sheetOn === null}
    {@const boardId = boards.open}
    <PhoneBoardItem item={phoneItem} onwrite={(content) => writeContent(boardId, phoneItem.id, content)} onask={askBoardItem} onduplicate={() => duplicateItems(boardId, [phoneItem.id])} onremove={() => removeItems(boardId, [phoneItem.id])} onclose={() => (boards.selected = [])} />
  {/if}
  {#if sheetOn === SheetKind.More}
    <PhoneSheet {route} scheme={shownScheme} places={hides(Part.ModeSwitch) ? [] : placesOf(SWITCH_SHOWN.filter(modeShown))} publish={account.visitor || panelLayout ? null : publishBlock} account={feegaBlock} onconnect={account.visitor === undefined ? () => (sheetsClose(), openConnectors()) : null} onplace={(mode) => ((sheets = []), pickSwitch(mode as SwitchMode))} {canBack} {canForward} {canUndo} {canRedo} sharing={sharePopover} panel={panelLayout ? sharePanelRow : null} onclose={sheetsClose} ongo={go} onback={() => go(history.back())} onforward={() => go(history.forward())} onundo={() => toHost({ kind: ToHost.Undo })} onredo={() => toHost({ kind: ToHost.Redo })} onscheme={switchScheme} onbrowser={openInBrowser} />
  {/if}
{/if}

<AgentImportAsk aside={barPx} lift={loneMore ? 0 : STRIP_CLEARANCE_PX} found={agentImport.found} asked={agentImport.asked} blocked={chatLayout || fromRequest || welcome.phase !== WelcomePhase.Closed || followable.length > 0 || reopened || boardUp || !!treesState.compare || (!!profileView?.ask && changes.length > 0)} onadd={importAgents} onignore={ignoreAgents} onlater={() => toHost({ kind: ToHost.AgentImportAsked })} />
{#if reopened}
  <OnboardingDialog start={OnboardingStep.Agents} {account} profile={profileView} invited={teamInvited} oninvite={(invite) => toHost({ kind: ToHost.TeamInvite, ...invite })} {support} {agents} local={ai.agents} {adapters} oncopy={copyText} onlink={(url) => external.link(url)} onaccount={(kind, provider) => toHost(kind === ToHost.SignIn ? { kind, provider } : { kind })} onsupport={external.support} onstep={heardStep} ondone={() => (reopened = false)} />
{/if}

<style>
  .pages-coming {
    display: grid;
    place-content: center;
    height: 100%;
    margin: 0;
    color: var(--ui-text-2);
    font-size: var(--sh-t14);
  }

  main {
    --float-gap: 16px;
    --top-row: 40px;
    display: grid;
    height: calc(100vh - var(--row, 0px) - var(--cloud-bar, 0px));
    overflow: hidden;
  }

  main.bare:not(.flows) {
    --top-row: 0px;
  }

  main.variant > .view {
    box-shadow: inset 0 0 0 2px var(--ui-orange, var(--ui-accent));
  }

  main.flows {
    --canvas-top: 0px;
  }

  main[data-thumbing][data-view='hidden'] > .view {
    display: block;
    position: fixed;
    top: 0;
    left: -10000px;
    width: 640px;
    height: 480px;
  }

  main[data-aside='off'] > .right,
  main[data-view='preview'] > .view,
  main[data-view='hidden'] > .view,
  main[data-left='none'] > .left {
    display: none;
  }

  .shell {
    --rail-w: 44px;
    --rail-top: 40px;
    --topbar-control-h: 28px;
    display: flex;
    height: calc(100vh - var(--row, 0px) - var(--cloud-bar, 0px));
  }

  .rail-toggle {
    display: grid;
    flex: none;
    place-items: center;
    width: var(--sh-h28);
    height: var(--sh-h28);
    padding: 0;
    border: 0;
    border-radius: 8px;
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .rail-toggle:hover {
    background: var(--ui-hover);
    color: var(--ui-text);
  }

  .publish-anchor {
    position: absolute;
    top: 100%;
    left: 0;
    width: 0;
    height: 0;
  }

  .publish-anchor :global(.publish .panel) {
    right: auto;
    left: 0;
    z-index: 95;
  }

  .shell > main {
    flex: 1 1 0;
    min-width: 0;
  }

  .win-gap {
    flex: none;
  }

  .shell.phone > :global(.rail) {
    display: none;
  }

  .agents-main {
    position: relative;
    grid-column: 2;
    grid-row: 2;
    display: flex;
    flex-direction: column;
    align-items: center;
    min-width: 0;
    min-height: 0;
    background: var(--ui-panel);
  }

  .agents-main > :global(*) {
    width: 100%;
    flex: 1 1 0;
    min-height: 0;
  }

  .agents-main > .pill-layer {
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: 32;
  }

  main[data-left='none'] > .view {
    grid-column: 2;
    grid-row: 2;
  }

  main[data-view='preview'].preview > .view {
    display: grid;
    grid-column: 3;
    grid-row: 2;
  }

  main[data-left='collections'] > .left,
  main[data-left='tables'] > .left {
    grid-column: 1;
    grid-row: 2;
  }

  .board-item-column {
    display: flex;
    flex-direction: column;
    min-height: 0;
    padding: 16px;
  }

  .board-item-column :global([data-testid='phone-board-item']) {
    position: static;
    border: 0;
    background: #1c1c1c;
    box-shadow: none;
  }

  :global(.fields) > .board-item-column {
    padding: 0;
  }

  :global(.fields) > .board-item-column :global([data-testid='phone-board-item']) {
    background: none;
  }

  .boards-back {
    position: absolute;
    top: 16px;
    left: 16px;
    z-index: 60;
    display: flex;
    align-items: center;
    gap: 6px;
    height: 36px;
    padding: 0 14px 0 10px;
    border: 0;
    border-radius: 18px;
    background: #1c1c1c;
    color: var(--ui-text);
    font: inherit;
    font-size: 15px;
    cursor: pointer;
  }

  .boards-back span {
    max-width: 240px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .phone-views {
    position: fixed;
    top: calc(var(--cloud-bar, 0px) + env(safe-area-inset-top) + 56px);
    left: 50%;
    z-index: 29;
    max-width: calc(100vw - 24px);
    overflow-x: auto;
    border-radius: 999px;
    background: var(--ui-panel);
    transform: translateX(-50%);
  }

  .pane-switch :global(button) {
    flex: 1 0 auto;
  }

  .pane-switch {
    display: flex;
    align-items: center;
    height: 100%;
    padding: 0 8px;
    overflow-x: auto;
  }

  .data-pill {
    position: absolute;
    inset: 0;
    z-index: 32;
    pointer-events: none;
  }


  .tab-view {
    position: absolute;
    inset: 0;
    z-index: 21;
    overflow: auto;
    background: var(--cl-stage, var(--ui-bg));
  }

  .compare-tab :global(.compare) {
    position: absolute;
    z-index: auto;
    inset: 0;
  }

  .swipe-link {
    margin: var(--ui-space-3) var(--ui-space-4);
    padding: 6px 10px;
    border: 0;
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .cms-main {
    position: relative;
    grid-column: 2;
    grid-row: 2;
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    background: var(--ui-panel);
  }

  .cms-bar {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: none;
    height: 44px;
    padding: 0 14px 0 20px;
    border-bottom: 1px solid var(--ui-divider);
  }

  .cms-bar .spacer {
    flex: 1;
  }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 26px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .chip:hover {
    color: var(--ui-text);
  }

  .chip.on {
    background: color-mix(in srgb, var(--ui-accent) 16%, transparent);
    color: var(--ui-accent);
  }

  .chip .chip-count {
    min-width: 16px;
    padding: 0 5px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font-size: 10px;
    line-height: 16px;
    text-align: center;
  }

  .publish {
    height: 26px;
    padding: 0 14px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .publish:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .cms-body {
    flex: 1;
    min-height: 0;
    min-width: 0;
  }

  .cms-scroll {
    height: 100%;
    overflow-y: auto;
  }

  .seo-form {
    max-width: 680px;
    margin: 0 auto;
    padding: 18px 32px 48px;
    border-top: 1px solid var(--ui-divider);
    box-sizing: border-box;
  }

  .seo-form h3,
  .seo-bar h3 {
    margin: 0 0 12px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-sm);
    font-weight: 600;
  }

  .element-seo {
    padding: 12px 12px 24px;
  }

  .seo-bar {
    padding: 16px 12px 24px;
    border-top: 1px solid var(--ui-divider);
  }

  .cms-changes {
    position: absolute;
    top: 44px;
    right: 0;
    bottom: 0;
    z-index: 5;
    width: 340px;
    border-left: 1px solid var(--ui-divider);
    background: var(--ui-panel);
    box-shadow: -12px 0 24px rgb(0 0 0 / 0.12);
  }

  .preview-edge {
    position: absolute;
    top: 0;
    right: -3px;
    bottom: 0;
    z-index: 6;
    width: 6px;
    cursor: col-resize;
  }

  .preview-edge:hover {
    background: color-mix(in srgb, var(--ui-accent) 40%, transparent);
  }

  .data-gone {
    margin: 0;
    padding: 8px 24px;
    color: var(--ui-text-3);
    border-bottom: 1px solid var(--ui-divider);
  }

  .data-hint {
    margin: 0;
    padding: 24px;
    color: var(--ui-text-3);
  }

  main.bare:not(.beside) .left,
  main.bare:not(.beside) .right {
    visibility: hidden;
  }

  main.slim-bar .tb-center,
  main.slim-bar .tb-right,
  main.slim-bar .tb-left > :global(.side-toggle) {
    display: none;
  }

  main.flows:not(.paged) .tb-center,
  main.flows:not(.paged) .tb-right > :global(:not([data-testid='share-button']):not([data-testid='bar-toggle']):not([data-testid='more-toggle'])) {
    display: none;
  }

  .canvas-hold {
    display: contents;
  }

  .canvas-hold.stowed,
  .canvas-hold.stowed :global(iframe) {
    visibility: hidden;
  }

  main.bare .backdrop {
    visibility: hidden;
  }

  main.bare .backdrop .notices {
    visibility: visible;
    z-index: 30;
    bottom: 96px;
  }

  .view {
    position: relative;
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }

  .toolbar {
    --toolbar-center-max: 600px;
    --topbar-control-h: 28px;
    --topbar-seg-pad: 2px;
    container: toolbar / inline-size;
    display: flex;
    align-items: center;
    gap: 4px;
    grid-column: 1 / -1;
    height: var(--top-row);
    box-sizing: border-box;
    padding: 0 var(--ui-space-2);
    border-bottom: 1px solid var(--ui-divider);
    background: var(--ui-panel);
  }

  .tb-left,
  .tb-center,
  .tb-right {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .tb-left {
    flex: 1 1 0;
  }

  .tb-center {
    flex: 0 1 var(--toolbar-center-max);
    min-width: 0;
  }

  .tb-flows {
    display: flex;
    flex: none;
    align-items: center;
  }

  .tb-right :global(.more-toggle) {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: var(--topbar-control-h);
    height: var(--topbar-control-h);
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    cursor: pointer;
  }

  .tb-play {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: var(--topbar-control-h);
    height: var(--topbar-control-h);
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
  }

  .tb-play:hover {
    background: var(--ui-input-hover);
  }

  .branch-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    max-width: 130px;
    height: var(--sh-stack);
    padding: 0 10px;
    border: 0;
    border-radius: 999px;
    background: var(--sh-card);
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--sh-t13);
    cursor: pointer;
  }

  .branch-chip:hover,
  .branch-chip[aria-expanded='true'] {
    background: var(--sh-hover);
    color: var(--ui-text);
  }

  .branch-chip span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .branch-pill {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 6px;
    max-width: 180px;
    height: var(--topbar-control-h);
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: 12px;
    cursor: pointer;
  }

  .pill-wrap {
    position: relative;
    display: flex;
  }

  .pill-live {
    flex: none;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--ui-success, #30d158);
  }

  .branch-pill span {
    overflow: hidden;
    font-family: var(--vscode-editor-font-family, ui-monospace, SFMono-Regular, Menlo, monospace);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .branch-pill:hover,
  .branch-pill.on {
    background: var(--ui-input-hover);
  }

  .tb-record {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: var(--topbar-control-h);
    margin-left: 12px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    font-weight: 500;
    cursor: pointer;
  }

  .tb-record:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .tb-record:focus-visible {
    outline: 1px solid var(--ui-accent);
    outline-offset: -1px;
  }

  .tb-record .rec {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--ui-danger, #e5484d);
  }

  .tb-optional {
    display: flex;
    align-items: center;
    flex: none;
    gap: 4px;
  }

  @container toolbar (max-width: 1100px) {
    .tb-optional {
      display: none;
    }
  }

  .tb-right {
    flex: 1 1 0;
    min-width: max-content;
    justify-content: flex-end;
  }

  .nav {
    display: flex;
    flex: none;
  }

  .nav .icon {
    width: 24px;
  }

  .icon,
  :global(.side-toggle) {
    display: grid;
    place-items: center;
    width: var(--topbar-control-h);
    height: var(--topbar-control-h);
    flex: none;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .icon:hover:not(:disabled),
  .icon.on,
  :global(.side-toggle:hover:not(:disabled)),
  :global(.side-toggle.on) {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .logs-toggle {
    position: relative;
  }

  .badge {
    position: absolute;
    top: 1px;
    right: 0;
    min-width: 13px;
    height: 13px;
    padding: 0 3px;
    box-sizing: border-box;
    border-radius: 7px;
    background: #e5484d;
    color: #fff;
    font-size: 9px;
    line-height: 13px;
    text-align: center;
  }

  .icon:disabled,
  :global(.side-toggle:disabled) {
    opacity: 0.35;
    cursor: default;
  }

  .address {
    display: flex;
    flex: 1 1 360px;
    align-items: center;
    gap: 4px;
    min-width: 96px;
    height: var(--topbar-control-h);
    padding: 0 var(--ui-space-2);
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
  }

  .address .open-external {
    display: grid;
    margin-left: auto;
    flex: none;
    place-items: center;
    width: 22px;
    height: 22px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: none;
    color: var(--ui-text-3);
    cursor: pointer;
  }

  .address .open-external:hover {
    background: var(--ui-hover, rgba(127, 127, 127, 0.18));
    color: var(--ui-text);
  }

  .address input {
    flex: 1;
    min-width: 0;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
    outline: none;
  }

  .dot {
    width: 8px;
    height: 8px;
    flex: none;
    border-radius: var(--ui-radius-full);
  }

  .dot.grey {
    background: #8e8e93;
  }

  .dot.amber {
    background: #ff9f0a;
  }

  .dot.green {
    background: #30d158;
  }

  .dot.red {
    background: #ff453a;
  }

  .action,
  .device,
  .width {
    height: 24px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
  }

  .width {
    width: 64px;
    padding: 0 6px;
  }

  .zoom {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .backdrop {
    position: relative;
    display: flex;
    flex: 1;
    align-items: center;
    min-height: 0;
    justify-content: center;
    overflow: hidden;
    background-color: var(--ui-canvas-bg);
    background-image: radial-gradient(circle, var(--ui-canvas-dot) 1px, transparent 1px);
    background-size: 24px 24px;
  }

  .frame {
    position: relative;
    flex: none;
    align-self: center;
    overflow: hidden;
    background: #fff;
  }

  .frame.framed {
    box-shadow: 0 0 0 1px var(--ui-divider), 0 8px 24px rgb(0 0 0 / 0.18);
  }

  .frame.device {
    border-radius: var(--screen-radius);
    background: #111;
    box-shadow: 0 0 0 var(--bezel) #111, 0 0 0 calc(var(--bezel) + 1px) #3a3a3c, 0 12px 32px rgb(0 0 0 / 0.3);
  }

  iframe {
    display: block;
    border: 0;
    transform-origin: 0 0;
  }

  .screen {
    position: absolute;
    inset: 0;
  }

  .frame.device .screen {
    clip-path: inset(0 round var(--screen-radius));
  }

  .page {
    position: absolute;
  }

  .plugin-action {
    height: 24px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .plugin-panel {
    width: 100%;
    height: 100%;
    min-height: 240px;
    border: 0;
  }

  .overlay {
    position: absolute;
    inset: 0;
    cursor: crosshair;
  }

  .outline {
    position: absolute;
    pointer-events: none;
  }

  .agent-flash {
    border-radius: var(--ui-radius-sm);
    box-shadow:
      0 0 0 2px #ff5100,
      0 0 0 6px rgb(255 81 0 / 0.22);
    animation: agent-flash 1.6s cubic-bezier(0.16, 1, 0.3, 1) both;
  }

  @keyframes agent-flash {
    0% {
      opacity: 0;
      transform: scale(1.04);
    }
    18% {
      opacity: 1;
      transform: none;
    }
    100% {
      opacity: 0;
    }
  }

  .pin {
    position: absolute;
    display: flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 1.5px solid #fff;
    border-radius: var(--ui-radius-full);
    background: var(--ui-accent);
    color: #fff;
    font: inherit;
    font-size: 10px;
    font-weight: 600;
    cursor: pointer;
  }

  .hover {
    outline: 1px solid var(--ui-accent);
  }

  .picked {
    outline: 2px solid var(--ui-accent);
  }


  .drop-line {
    position: absolute;
    background: var(--ui-accent);
    pointer-events: none;
  }

  .drop-line.box {
    background: color-mix(in srgb, var(--ui-accent) 12%, transparent);
    outline: 2px solid var(--ui-accent);
    outline-offset: -2px;
  }

  .hint {
    position: absolute;
    pointer-events: none;
  }

  .hint.padding {
    background: rgb(48 209 88 / 0.35);
  }

  .hint.margin {
    background: rgb(255 159 10 / 0.35);
  }

  .ask-pill {
    position: absolute;
    z-index: 5;
  }

  .tags {
    position: absolute;
    top: -18px;
    left: -2px;
    display: flex;
    align-items: center;
    gap: 2px;
    height: 18px;
  }

  .hover .tags {
    left: -1px;
  }

  .picked .label {
    line-height: 18px;
    max-width: 320px;
    padding: 0 4px;
    border-radius: var(--ui-radius-xs);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font-size: var(--ui-text-xs);
  }

  .handle {
    position: absolute;
    top: 50%;
    width: 8px;
    height: 40px;
    margin-top: -20px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-line-strong);
    opacity: 0.7;
    cursor: col-resize;
  }

  .handle:hover {
    background: var(--ui-text-2);
    opacity: 1;
  }

  .handle.left {
    left: -12px;
  }

  .handle.right {
    right: -12px;
  }

  .toast {
    visibility: visible;
    position: absolute;
    top: 12px;
    left: 50%;
    z-index: 3;
    transform: translateX(-50%);
    width: max-content;
    max-width: calc(100% - 24px);
    padding: 4px 10px;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-float);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 4px 12px rgb(0 0 0 / 0.15);
    color: var(--ui-text);
    font-size: var(--ui-text-xs);
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .carry-note {
    position: fixed;
    right: calc(14px + env(safe-area-inset-right));
    bottom: 104px;
    left: calc(14px + env(safe-area-inset-left));
    z-index: 29;
    padding: 6px 8px 6px 16px;
    border: 1px solid var(--ui-divider);
    border-radius: 22px;
    background: var(--ui-bg);
    box-shadow: 0 12px 40px rgb(0 0 0 / 0.35);
    color: var(--ui-text);
    visibility: visible;
  }

  .carry-card {
    visibility: visible;
    position: absolute;
    bottom: 72px;
    left: 50%;
    z-index: 30;
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: min(420px, calc(100% - 2 * var(--ui-space-3)));
    padding: 12px;
    transform: translateX(-50%);
    border-radius: var(--ui-radius-lg);
    background: var(--ui-float);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 4px 12px rgb(0 0 0 / 0.15);
    color: var(--ui-text);
    font-size: var(--ui-text-md);
  }

  main.phone .carry-card {
    right: 0;
    bottom: 0;
    left: 0;
    width: auto;
    padding-bottom: calc(12px + env(safe-area-inset-bottom));
    transform: none;
    border-radius: var(--ui-radius-lg) var(--ui-radius-lg) 0 0;
  }

  .toast.acts {
    z-index: 60;
  }

  .toast-action {
    all: unset;
    color: var(--ui-accent);
    cursor: pointer;
  }

  .width-label {
    position: absolute;
    top: 8px;
    left: 50%;
    transform: translateX(-50%);
    padding: 2px 6px;
    border-radius: var(--ui-radius-xs);
    background: var(--ui-float);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .width-label.live {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  main {
    --strip-height: 36px;
  }

  .strip {
    --strip-icon: 24px;
    --mode-segment: 28px;
    --mode-height: 20px;
    position: absolute;
    bottom: var(--ui-space-3);
    z-index: 25;
    display: flex;
    align-items: center;
    gap: 4px;
    box-sizing: border-box;
    max-width: calc(100% - 2 * var(--ui-space-3));
    padding: 4px var(--ui-space-2);
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-full);
    background: var(--ui-panel);
    box-shadow: 0 12px 32px rgb(0 0 0 / 0.28);
  }

  .strip {
    --strip-icon: 28px;
    --mode-segment: 28px;
    --mode-height: 28px;
    left: 50%;
    width: max-content;
    gap: 6px;
    padding: 4px;
    transform: translateX(-50%);
  }

  .strip.over-compare {
    z-index: 30;
  }

  .strip.docked {
    position: relative;
    bottom: auto;
    left: auto;
    flex: none;
    justify-content: safe center;
    width: auto;
    max-width: none;
    overflow-x: auto;
    scrollbar-width: none;
    height: var(--top-row);
    padding: 0 var(--ui-space-2);
    border: 0;
    border-top: 1px solid var(--ui-divider);
    border-radius: 0;
    box-shadow: none;
    transform: none;
  }

  .view.docked {
    --canvas-bottom: var(--top-row);
  }

  .view.docked .bottom-panel {
    bottom: calc(var(--top-row) + var(--ui-space-2));
  }

  .sep {
    flex: none;
    width: 1px;
    height: 18px;
    margin: 0 2px;
    background: var(--ui-divider);
  }

  .strip > .sep:first-child,
  .strip > .sep + .sep,
  .strip > .sep:last-child {
    display: none;
  }

  .strip :global(.talk .wide) {
    height: 28px;
    padding: 0 14px 0 12px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font-weight: 500;
  }

  .strip :global(.talk .wide:hover) {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    filter: brightness(1.1);
  }

  .strip > :global(*) {
    flex: none;
  }

  .strip :global(.track button span) {
    display: none;
  }

  .strip :global(.track) {
    padding: 0;
    gap: 2px;
    background: none;
  }

  .strip :global(.track .thumb) {
    display: none;
  }

  .strip :global(.track button) {
    border-radius: var(--ui-radius-sm);
  }

  .strip :global(.track button:hover) {
    background: var(--ui-input);
  }

  .strip :global(.track button.on) {
    color: var(--ui-text);
  }

  .strip .wide {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: var(--ui-hit);
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-md);
    background: transparent;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .strip .wide:hover {
    background: var(--ui-input-hover);
    color: var(--ui-text);
  }

  .strip > .wide {
    height: 28px;
    padding: 0 12px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .bottom-panel {
    position: absolute;
    right: var(--ui-space-3);
    bottom: calc(var(--ui-space-3) + var(--strip-height) + var(--ui-space-2));
    left: var(--ui-space-3);
    z-index: 26;
    overflow: hidden;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-md);
    box-shadow: 0 12px 32px rgb(0 0 0 / 0.28);
  }

  .strip .icon,
  .strip :global(.more-toggle) {
    width: var(--strip-icon);
    height: var(--strip-icon);
  }

  .strip :global(.more-toggle) {
    position: relative;
    display: grid;
    place-items: center;
    flex: none;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .strip :global(.more-toggle:hover),
  .strip :global(.more-toggle.on) {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  :global(.dropdown-item .recommended) {
    margin-left: auto;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  :global(.dropdown-item .badge.inline) {
    position: static;
    margin-left: auto;
  }

  :global(.dropdown-item[aria-checked='true']) {
    color: var(--ui-text);
  }

  .pill {
    position: absolute;
    top: 12px;
    right: 12px;
    height: 28px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .held-bar {
    position: absolute;
    bottom: var(--ui-space-3);
    left: 50%;
    z-index: 4;
    display: flex;
    align-items: center;
    gap: 10px;
    transform: translateX(-50%);
    padding: 6px 12px;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-float);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 4px 12px rgb(0 0 0 / 0.15);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
    white-space: nowrap;
  }

  .notices {
    position: absolute;
    bottom: var(--ui-space-3);
    left: var(--ui-space-3);
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-2);
    max-width: 280px;
  }

  .notices:not(.expanded) {
    display: grid;
  }

  .notices.waiting {
    display: none;
  }

  .layer {
    transform: translateY(var(--y)) scale(var(--scale));
    transform-origin: bottom center;
    transition: transform 200ms cubic-bezier(0.16, 1, 0.3, 1), opacity 200ms;
  }

  .notices:not(.expanded) .layer {
    grid-area: 1 / 1;
    align-self: end;
  }

  .notices:not(.expanded) .layer.behind {
    max-height: var(--front-h);
    overflow: hidden;
  }

  .notices:not(.expanded) .layer.behind > :global(*) > :global(*) {
    opacity: 0;
  }

  .layer.hidden {
    opacity: 0;
    pointer-events: none;
  }

  .notice {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 6px 10px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-float);
    box-shadow: 0 0 0 1px var(--ui-divider);
    font-size: var(--ui-text-sm);
  }

  .saved-plain {
    display: flex;
    align-items: center;
    gap: 10px;
    white-space: nowrap;
  }

  .notice :global(.close) {
    align-self: flex-end;
  }

  .over-pill > .notice {
    max-width: min(380px, 94%);
    padding: 12px 12px 12px 16px;
    border-radius: 20px;
    background: var(--sh-card);
    box-shadow: 0 6px 24px rgba(0, 0, 0, 0.45);
    pointer-events: auto;
  }

  .notice.missingfont {
    flex-direction: row;
    align-items: flex-start;
    gap: 6px;
  }

  .notice.missingfont :global(.missing-font) {
    flex: 1;
  }

  .notice.missingfont :global(.close) {
    align-self: flex-start;
  }



  .style-note {
    margin: var(--ui-space-2) var(--ui-space-3);
    color: var(--ui-text-3);
    font-size: 12px;
  }

  .flow-broken,
  .native-missing,
  .external-link-guard {
    position: absolute;
    right: var(--ui-space-3);
    bottom: 64px;
    z-index: 30;
    flex-direction: row;
    align-items: center;
    gap: var(--ui-space-2);
    max-width: 420px;
  }

  .notice.bad {
    box-shadow: 0 0 0 1px #ff453a;
  }

  .warn {
    color: #ff9f0a;
  }

  .right :global(.tab-list),
  .left :global(.tab-list) {
    display: flex;
    align-items: center;
    gap: 2px;
    box-sizing: border-box;
    height: 42px;
    padding: 0 6px;
    border-bottom: 1px solid var(--ui-divider);
  }

  .new-page-row {
    display: flex;
    justify-content: flex-end;
    padding: 8px 8px 4px;
  }

  .left-head {
    display: flex;
    align-items: center;
    gap: 4px;
    box-sizing: border-box;
    height: 40px;
    padding: 0 6px;
    border-bottom: 1px solid var(--ui-divider);
  }

  .left .left-head :global(.tab-list) {
    flex: 1 1 0;
    min-width: 0;
    height: 28px;
    padding: 2px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
  }

  .left .left-head :global(.tab) {
    flex: 1 1 auto;
    flex-direction: row;
    min-width: 0;
    height: 24px;
    padding: 0 8px;
    border-radius: var(--ui-radius-full);
    font-size: var(--ui-text-sm);
  }

  .left .left-head :global(.tab[data-state='active']) {
    background: var(--ui-thumb);
    color: var(--ui-thumb-ink);
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.18), 0 0 0 0.5px rgb(0 0 0 / 0.06);
  }

  .insert {
    flex: none;
  }

  .right :global(.tab),
  .left :global(.tab) {
    position: relative;
    display: inline-flex;
    flex: 1 0 0;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 1px;
    min-width: 52px;
    height: 36px;
    padding: 0 6px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: 10px;
    white-space: nowrap;
    cursor: pointer;
  }

  .right :global(.tab[data-state='active']),
  .left :global(.tab[data-state='active']) {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .count {
    position: absolute;
    top: 2px;
    right: 8px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    min-width: 16px;
    height: 16px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-accent);
    color: #fff;
    font-size: 10px;
    font-weight: 600;
    line-height: 1;
  }

  .count.pill {
    padding: 0 5px;
  }

  .count.corner {
    top: 2px;
    right: auto;
    left: 50%;
    min-width: 14px;
    height: 14px;
    font-size: 9px;
  }

  .count.corner.pill {
    padding: 0 4px;
  }

  .edit-scope-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    border-bottom: 1px solid var(--ui-divider);
  }

  .scope {
    display: flex;
    flex: 1 1 auto;
    gap: 2px;
    min-width: 0;
    height: 29px;
    box-sizing: border-box;
    padding: 2px;
    border: 1px solid var(--ui-field-border);
    border-radius: 7px;
    background: var(--ui-input);
  }

  .editing-label {
    flex: 1;
    align-self: center;
    padding: 0 8px;
    overflow: hidden;
    color: var(--ui-accent);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .scope.editing button {
    flex: 0 0 auto;
    padding: 0 8px;
  }

  .scope button {
    flex: 1;
    height: 100%;
    border: 0;
    border-radius: 5px;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: 11.5px;
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
    transition: background-color 120ms ease, color 120ms ease, box-shadow 120ms ease;
  }

  .scope button:hover:not(:disabled):not(.on) {
    color: var(--ui-text);
  }

  .scope button.on {
    background: var(--ui-thumb);
    color: var(--ui-thumb-ink);
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.3), inset 0 0.5px 0 rgb(255 255 255 / 0.14);
  }

  .scope button:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .layers {
    padding: 4px 0;
  }

  .left :global(.left-root) {
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    min-height: 0;
  }

  .left-head {
    flex: none;
  }

  .left :global(.scroll-tab) {
    flex: 1 1 0;
    min-height: 0;
    overflow: hidden auto;
  }

  .left :global(.pages-layers-tab) {
    flex: 1 1 0;
    min-height: 0;
  }

  main.sizing {
    transition: none;
    cursor: col-resize;
  }

  .edge {
    position: absolute;
    top: 0;
    bottom: 0;
    left: -2px;
    z-index: 6;
    width: 4px;
    cursor: col-resize;
  }

  .edge:hover {
    background: var(--ui-accent);
  }

  .left {
    position: relative;
    display: flex;
    flex-direction: column;
    min-width: 0;
    overflow: hidden;
    border-right: 1px solid var(--ui-divider);
    background: var(--ui-panel);
  }

  .left.closed {
    border: 0;
  }

  .edge-right {
    position: absolute;
    top: 0;
    right: -2px;
    bottom: 0;
    z-index: 6;
    width: 4px;
    cursor: col-resize;
  }

  .edge-right:hover {
    background: var(--ui-accent);
  }

  .right {
    position: relative;
    min-width: 0;
    overflow: hidden auto;
    border-left: 1px solid var(--ui-divider);
    background: var(--ui-panel);
  }

  .results {
    position: absolute;
    inset: 0;
    z-index: 2;
    display: flex;
    flex-direction: column;
    background: var(--ui-panel);
  }

  .results-float {
    position: fixed;
    top: 56px;
    right: 12px;
    bottom: 12px;
    left: auto;
    z-index: 65;
    width: min(360px, calc(100vw - 24px));
    overflow: hidden;
    border: 1px solid var(--ui-divider);
    border-radius: 16px;
    box-shadow: 0 24px 60px rgb(0 0 0 / 0.5);
  }

  .results header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 44px;
    flex: none;
    padding: 0 12px;
    border-bottom: 1px solid var(--ui-divider);
    font-weight: 600;
    font-size: var(--ui-text-sm);
  }

  .results-close {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .results-close:hover {
    background: var(--ui-hover);
    color: var(--ui-text);
  }

  .results-body {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }

  .right.closed {
    border: 0;
  }

  .what {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 12px;
    background: color-mix(in srgb, var(--ui-input) 45%, transparent);
    border-bottom: 1px solid var(--ui-divider);
    font-size: var(--ui-text-sm);
  }

  .meta-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    min-width: 0;
  }

  .meta-source {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    flex: 1;
  }

  .source-pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    box-sizing: border-box;
    min-width: 0;
    height: 24px;
    padding: 0 7px;
    border: 1px solid var(--ui-field-border);
    border-radius: 6px;
    background: var(--ui-input);
    color: var(--ui-text-2);
    font: inherit;
    font-size: 11px;
    white-space: nowrap;
    cursor: pointer;
    transition: border-color 120ms ease, color 120ms ease, background-color 120ms ease;
  }

  .source-pill span {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .source-pill:hover {
    border-color: var(--ui-field-border-hover);
    color: var(--ui-text);
  }

  .meta-actions {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    flex: none;
  }

  .icon-act {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    padding: 0;
    border: 0;
    border-radius: 6px;
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
    transition: background-color 120ms ease, color 120ms ease;
  }

  .icon-act:hover {
    background: color-mix(in srgb, var(--ui-text) 9%, transparent);
    color: var(--ui-text);
  }

  .icon-act.accent {
    color: var(--ui-accent);
  }

  .icon-act.accent:hover {
    background: color-mix(in srgb, var(--ui-accent) 16%, transparent);
  }

  .multi-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--ui-space-2);
    margin-top: var(--ui-space-2);
  }

  .multi-actions button {
    height: 26px;
    padding: 0 var(--ui-space-3);
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .multi-actions button:hover {
    background: color-mix(in srgb, var(--ui-accent) 22%, var(--ui-input));
  }

  .where {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    overflow-wrap: anywhere;
  }

  .where .link {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-accent);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .classes {
    overflow: hidden;
    max-width: 96px;
    padding: 1px 5px;
    border-radius: var(--ui-radius-xs);
    background: color-mix(in srgb, var(--ui-input) 80%, transparent);
    color: var(--ui-text-3);
    font-size: 11px;
    line-height: 18px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .loading {
    position: absolute;
    inset: 0;
    z-index: 4;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    background: var(--ui-panel);
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
    pointer-events: none;
  }
  .not-loaded {
    position: absolute;
    inset: 0;
    z-index: 21;
    background: var(--ui-panel);
  }
  .spinner {
    width: 14px;
    height: 14px;
    border: 2px solid var(--ui-divider);
    border-top-color: var(--ui-text-2);
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }







  .empty {
    padding: var(--ui-space-4);
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
  }
  main.phone {
    --phone-top: calc(52px + env(safe-area-inset-top));
    --phone-nav-room: 124px;
    display: flex;
    box-sizing: border-box;
    height: calc(100dvh - var(--row, 0px) - var(--cloud-bar, 0px));
    padding-top: var(--phone-top);
    background: var(--ui-panel);
    touch-action: manipulation;
  }

  main.phone > .view {
    flex: 1;
    width: 100%;
  }

  main.phone .edge,
  main.phone .edge-right,
  main.phone .pill,
  main.phone .notice,
  main.phone :global(.add-bar) {
    display: none;
  }

  main.phone .backdrop {
    align-items: stretch;
    border-radius: 22px 22px 0 0;
    background: var(--ui-panel);
  }

  main.phone :global([data-testid='board-empty'] span) {
    display: none;
  }

  .board-plus {
    position: fixed;
    right: 20px;
    bottom: calc(112px + env(safe-area-inset-bottom));
    z-index: 30;
    display: grid;
    place-items: center;
    width: 56px;
    height: 56px;
    padding: 0 0 4px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--phone-pick);
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.4);
    color: #fff;
    font-size: 32px;
    line-height: 1;
  }

  main.phone :global(iframe[data-testid='app-frame']) {
    border: 0;
  }

  main.phone .frame {
    align-self: stretch;
    border-radius: 22px 22px 0 0;
  }

  main.phone .overlay {
    touch-action: pan-y;
  }

  main.phone .picked {
    outline-color: var(--phone-pick);
  }

  main.phone .picked .label {
    display: none;
  }

  .grow {
    flex: 1;
  }
  .right :global(.tabs:has(.changes-tab)),
  .right :global(.tabs:has(.changes-tab) > [role='tabpanel']) {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
  }

  .changes-tab {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }

  .changes-branch {
    display: flex;
    flex: none;
    flex-direction: column;
    gap: var(--ui-space-2);
    padding: var(--ui-space-2) var(--ui-space-3);
  }

  .overview-flows {
    padding: 18px 20px;
    font-size: var(--ui-text-xs);
  }

  .overview-flows header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding-bottom: 12px;
  }

  .overview-flows h4 {
    margin: 0;
    font-size: 13px;
    font-weight: 600;
    letter-spacing: -0.01em;
  }

  .overview-flows .badge {
    padding: 2px 8px;
    border-radius: 999px;
    background: var(--ui-backdrop);
    color: var(--ui-text-3);
    font-size: 11px;
    font-weight: 500;
  }

  .overview-flows .badge.bad {
    background: color-mix(in srgb, var(--ui-red) 14%, transparent);
    color: var(--ui-red);
  }

  .overview-flows ul {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .overview-flows .flow-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 8px 10px;
    border-radius: 10px;
    background: var(--ui-backdrop);
    transition: background 140ms ease;
  }

  .overview-flows .flow-row:hover {
    background: color-mix(in srgb, var(--ui-text) 6%, var(--ui-backdrop));
  }

  .overview-flows .flow-info {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .overview-flows .flow-name {
    overflow: hidden;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .overview-flows .flow-step {
    color: var(--ui-red);
  }

  .overview-flows .flow-actions {
    display: flex;
    flex: none;
    gap: 6px;
  }

  .overview-flows .flow-actions button {
    height: auto;
    padding: 4px 10px;
    border: 1px solid var(--ui-divider);
    border-radius: 999px;
    background: var(--ui-panel);
    color: var(--ui-text);
    font: inherit;
    font-size: 11px;
    font-weight: 500;
    cursor: pointer;
    transition: background 140ms ease, filter 140ms ease;
  }

  .overview-flows .flow-actions button:hover {
    background: var(--ui-input-hover);
  }

  .overview-flows .flow-actions button.fix {
    border-color: transparent;
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  .overview-flows .flow-actions button.fix:hover {
    filter: brightness(1.08);
  }

  .overview-flows .flow-ok {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    color: var(--ui-text-2);
    font-size: 12.5px;
  }

  .overview-flows .ok-dot {
    width: 7px;
    height: 7px;
    flex: none;
    border-radius: 50%;
    background: #30d158;
  }

  .overview-flows .flow-empty {
    margin: 0;
    color: var(--ui-text-3);
  }
</style>
