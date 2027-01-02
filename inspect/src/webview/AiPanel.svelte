<script lang="ts">
  import type { DiffView } from '../host/ai/agent-session';
  import type { HomeChat } from './home/home-chat';
  import { openLink } from './chat-links';
  import { inCopy } from './file-chip';
  import { parsePreviewFile } from '../agents/preview';
  import FeegoAsks from './FeegoAsks.svelte';
  import MenuRows from './MenuRows.svelte';
  import { RowKind, type MenuGroup, type MenuRow } from './menu-rows';
  import { app as inApp, buyVia } from './app-mode';
  import { codeBlocks } from './code-blocks';
  import { followBottom } from './follow-bottom';
  import { earlierFrom, isShown, tailFrom } from './history-tail';
  import { onMount, tick, untrack, type Snippet } from 'svelte';
  import VoiceRing from './VoiceRing.svelte';
  import { browserIntro, voiceTalk } from './voice-talk.svelte';
  import { Pending, VoiceIntent } from '../talk/voice-commands';
  import { TalkMode } from '../talk/conversation';
  import { VoiceTalkState } from '../messages';
  import { Popover, Tooltip } from 'bits-ui';
  import { scrollbarWidth, wheelToChat } from './chat-wheel';
  import { LineTone, errorView, toneOf } from './error-line';
  import Info from '@lucide/svelte/icons/info';
  import ArrowDown from '@lucide/svelte/icons/arrow-down';
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import Camera from '@lucide/svelte/icons/camera';
  import Check from '@lucide/svelte/icons/check';
  import { Badge } from './agent-badge';
  import AgentAvatar from './AgentAvatar.svelte';
  import ChatGlow from './ChatGlow.svelte';
  import BackgroundIndicator from './BackgroundIndicator.svelte';
  import { Placement } from './background-kinds';
  import PeerMessage from './PeerMessage.svelte';
  import { effectiveSetting, type CompactSetting } from '../host/ai/auto-compact';
  import SkillProposals from './SkillProposals.svelte';
  import RailTip from './RailTip.svelte';
  import SideCard from './SideCard.svelte';
  import MicButton from './MicButton.svelte';
  import FeegoMark from './FeegoMark.svelte';
  import { provideChatFace } from './chat-face-context';
  import { inSideChat } from './side-chat';
  import { faceSeed } from './chat-panels';
  import { openChats } from './open-chats.svelte';
  import { PROMPT_PLACEHOLDER } from '../../../packages/chat-mirror/src/prompt';
  import OpenMark from './OpenMark.svelte';
  import CtaButton from './CtaButton.svelte';
  import { CtaLook } from './cta-look';
  import PillFace from './PillFace.svelte';
  import FeegoFaceMenu from './FeegoFaceMenu.svelte';
  import { feegoFace } from './feego-face.svelte';
  import { openRoutines } from './routines-port';
  import { lookBook } from './look-book.svelte';
  import { faceOfChat, nameOf } from './chat-face';
  import type { FeegoLook } from '../../../packages/faces/src';
  import { Life } from './glance';
  import { GateAction, Where, phoneGate } from './phone-gate';
  import ProviderChoice from './ProviderChoice.svelte';
  import { PillDraw, composerEnd } from './composer-end';
  import { dictation } from './dictation.svelte';
  import { holdOpen } from './open-panels';
  import { configsAfterSwitch } from './agent-configs';
  import { MODELS_WAIT_MS, asksFor, asksNow, autoPickAgent, isRisky, RISKY_HINT, type AsksChoice, knownModels, matchEffort, matchModel, modeOf, modelWakeRequest, onceEach, plainEfforts, plainModels, rememberChoice, rememberModels } from './feego-pages';
  import { isOffer, noteView, sentWords } from './feega-prompts';
  import { askedAction, splitOptions, PHONE_ALLOW, PHONE_ASK_LINE, PHONE_DENY, PHONE_ERROR_LINE, PHONE_RETRY, PHONE_SEE_CHANGE, PHONE_SEE_IT, PHONE_UNDO, PHONE_ADD_PICTURE, PHONE_ADD_LABEL, PHONE_SPEAK, PHONE_ADVANCED, phoneAsks, phoneCanSee, phoneChangeLine, phoneChipLabel, phonePermissionLine } from './phone-chat';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import History from '@lucide/svelte/icons/history';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Plus from '@lucide/svelte/icons/plus';
  import LayoutPanelTop from '@lucide/svelte/icons/layout-panel-top';
  import { PreviewKind, labelOf, type PreviewSpec } from '../agents/preview';
  import { addToChat, currentPageSpec, dropAttachment, previews, takeAttachments } from './preview-state.svelte';
  import { boards as boardList } from './boards-state.svelte';
  import Mic from '@lucide/svelte/icons/mic';
  import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
  import Download from '@lucide/svelte/icons/download';
  import ImportDialog from './ImportDialog.svelte';
  import PastedDialog from './PastedDialog.svelte';
  import { PastedComposer } from './pasted-composer.svelte';
  import { composed, parsed, summaryOf, type Pasted } from '../pasted-text';
  import FileText from '@lucide/svelte/icons/file-text';
  import ImportedTranscript from './ImportedTranscript.svelte';
  import Blocks from '@lucide/svelte/icons/blocks';
  import { connectors, openConnectors } from './connectors.svelte';
  import { latestOf } from './agent-open';
  import type { ConnectAction } from '../host/ai/transcript';
  import ConnectCard from './ConnectCard.svelte';
  import { cardOf, Cta, LINKS } from './connect-card';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import Heading1 from '@lucide/svelte/icons/heading-1';
  import ImageIcon from '@lucide/svelte/icons/image';
  import Layers from '@lucide/svelte/icons/layers';
  import LinkIcon from '@lucide/svelte/icons/link';
  import List from '@lucide/svelte/icons/list';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import MousePointerClick from '@lucide/svelte/icons/mouse-pointer-click';
  import ShieldQuestion from '@lucide/svelte/icons/shield-question';
  import Square from '@lucide/svelte/icons/square';
  import Type from '@lucide/svelte/icons/type';
  import ShieldCheck from '@lucide/svelte/icons/shield-check';
  import Bot from '@lucide/svelte/icons/bot';
  import Brain from '@lucide/svelte/icons/brain';
  import ListChecks from '@lucide/svelte/icons/list-checks';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import X from '@lucide/svelte/icons/x';
  import { AiListReason, AiState, DictationState, FileShow, MessageOrigin, ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
  import { FileKind, fileKindOf } from '../file-kind';
  import { openDocument } from './view-actions.svelte';
  import { SwitchPhase } from '../host/tree-switch';
  import { desktopShell, inVscode, request } from './host';
  import { ai, aiAnswered, aiSaid, claim, type ChatState } from './ai-state.svelte';
  import { ChipIcon, ContextClearReason, chipView } from './ai-chip';
  import { sendsOnKey } from './ai-keys';
  import { ACCEPT, SCREENSHOT_MIME, bytesOf, cameraShown, imageRowView, mimeOfName, removePicture, unseenImages } from './ai-images';
  import { Kind, admit, kindOf, shortMentions, unreadable, type Attached } from '../attachments';
  import { carriesFiles, intakesOfDrop, intakesOfFiles, type Intake } from './ai-intake';
  import FileIcon from '@lucide/svelte/icons/file';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import Cpu from '@lucide/svelte/icons/cpu';
  import Upload from '@lucide/svelte/icons/upload';
  import type { Offer } from './board-offer';
  import { ImageSource, imageSource, readAsBase64 } from './image-file.svelte';
  import type { AcpAgent } from '../host/ai/acp-agents';
  import { opening as boot, placeNow } from './opening.svelte';
  import { isPlainOpening, openingChatOf, type OpeningPicture } from './opening-chat.svelte';
  import { PICTURE_TEXT_ONLY, shrinkPicture, uploadOpeningPicture } from './cloud-picture';
  import { pauseText } from './usage-view';
  import { BLOCK_MESSAGES, Place, WAITS, choosable, shownBlock, CreditsLevel, creditsOfferOf, FEEGA_AGENT, SUGGESTIONS, SendBlock, agoOf, creditsLineOf, byPreference, defaultAgent, startingAgent, isThinking, MenuRowId, Sheet, markOf, menuRows, modelChip, pickerOf, emptyLineOf, groupsOf, creditsOf, NEW_TAG, ZERO_RETENTION_TITLE, shortRole, isStarting, sendBlock, statusOf, valueName } from './ai-view';
  import { highlightModels } from './model-highlights';
  import { MAKER_LOGOS } from './maker-logos';
  import { LineAction, lineOf, loadDismissed, saveDismissed } from './upgrade-line';

  import { POLICY_ROWS, type Policy } from '../host/ai/permission-policy';
  import { cutOffAsk, ItemKind, STOPPED } from '../host/ai/transcript';
  import { cardTitleOf, doingOf } from '../host/governance/action-class';
  import { artifactBytes, fileLookup, forgetArtifacts, forgetMissing, unaskedArtifacts, unaskedPaths } from './file-refs.svelte';
  import { dataUrl, Full, type ViewerCard } from './artifact-view';
  import Artifacts from './Artifacts.svelte';
  import ChatViewer from './ChatViewer.svelte';
  import DownloadButton from './DownloadButton.svelte';
  import { textFile } from './chat-save';
  import { DETAIL_RULES, ToolRows } from '../chat-detail';
  import { chatDetail } from './chat-detail.svelte';
  import { activityOf, changesAt, takeBackAt, connectsAt } from './chat-activity';
  import WorkingDot from './WorkingDot.svelte';
  import type { AcpId } from '../host/ai/acp-agents';
  import { lineDiff } from './ai-diff';
  import ChatFooter from './ChatFooter.svelte';
  import PlaceChip from './PlaceChip.svelte';
  import { AwayChat } from './away-chat.svelte';
  import { placeCarry } from './place-carry.svelte';
  import { takeOnce } from './take-once';
  import { computerOf, desktopSections, firstChoice, placesOf, PlaceRowKind, PlaceWhere, type PlaceChoice, type PlaceInput, type PlaceRow } from './chat-place';
  import type { CarriedDraft } from './carried-draft';
  import { desk } from './desk-state.svelte';
  import { PLAN_URL } from './logo-menu';
  import { worktreeOf } from './chat-worktree';
  import RunBanner from './RunBanner.svelte';
  import { BannerAction, loadDismissedRuns, saveDismissedRuns } from './run-banner';
  import { branch } from './branch-state.svelte';
  import { markdownParts, messageArtifacts, userHtml } from './ai-markdown';
  import { askRefs, openRefChip, refLookup, unaskedRefs } from './git-refs.svelte';
  import { ConfigCategory, ToolStatus, type Picture } from '../host/ai/agent-session';

  type Props = { home?: HomeChat; column?: boolean; where?: Where; onedit?: () => void; phone?: boolean; onsee?: (diffs: DiffView[]) => void; offer?: Offer | null; opening?: Snippet<[string | null, string | null]>; greeting?: boolean; role?: string; extra?: Snippet; slug?: string | null; panel?: Snippet; panelOpen?: boolean; title?: string; seed?: string; historyOpen?: boolean; onprovider?: (id: string) => void; onpanelclose?: () => void; onclearcontext?: (reason: ContextClearReason) => void; onnew?: () => void; store?: ChatState; actions?: Snippet; leading?: Snippet; agentMenu?: Snippet<[() => void]>; pageChip?: boolean; feegoMenu?: boolean; onconnect?: () => void; context: string | null; focusTick?: number; tohost: (message: HostMessage) => void; capture: () => Promise<string | null>; taking?: boolean; more?: boolean; onagent?: () => void; addSheet?: Snippet<[Snippet]>; placeMain?: boolean; placeProject?: string; placeAtHome?: boolean };

  const COMPOSER_MAX_PX = 160;
  const COLUMN_MAX_PX = 192;
  const COLUMN_ONE_LINE_PX = 26;
  const INSTALL_HINTS = 2;
  const PAGE_CHIP_NAME = 'Page';
  const CHIP_ICONS = { [ChipIcon.Heading]: Heading1, [ChipIcon.Text]: Type, [ChipIcon.Button]: MousePointerClick, [ChipIcon.Link]: LinkIcon, [ChipIcon.Image]: ImageIcon, [ChipIcon.List]: List, [ChipIcon.Box]: Square, [ChipIcon.Many]: Layers };

  const ROW_SHEETS: Record<MenuRowId, Sheet> = { [MenuRowId.Approvals]: Sheet.Approvals, [MenuRowId.Mode]: Sheet.Mode, [MenuRowId.Agent]: Sheet.Agent };
  const ROW_ICONS = { [MenuRowId.Approvals]: ShieldCheck, [MenuRowId.Mode]: ListChecks, [MenuRowId.Agent]: Bot };

  const PER_CHAT = new Set<ToHost>([ToHost.AiUpgradeSwitch, ToHost.AiSend, ToHost.AiCancel, ToHost.AiQueueEdit, ToHost.AiQueueRemove, ToHost.AiAnswer, ToHost.AiMode, ToHost.AiConfig, ToHost.AiRetry, ToHost.AiSwitch, ToHost.AiWake]);
  const TRY_AGAIN = 'Try again';
  const PICKER_LOGO_PX = 18;
  const HEADER_LOGO_PX = 16;
  const HEADER_CHEVRON_PX = 10;
  const CLAIMS = new Set<ToHost>([ToHost.AiStart, ToHost.AiOpen, ToHost.ImportSession, ToHost.ImportText]);

  let { home, column = false, where = Where.Computer, onedit = () => undefined, phone = false, onsee = () => undefined, offer = null, opening, greeting = false, role, extra, slug, panel, panelOpen = false, title, seed, historyOpen: chatsOpen = $bindable(false), onprovider, onpanelclose = () => undefined, onclearcontext = () => undefined, onnew, store = ai, actions, leading, agentMenu, pageChip = true, feegoMenu = false, context, focusTick = 0, tohost: host, capture, onconnect = () => undefined, taking = true, more = $bindable(false), onagent, addSheet, placeMain = false, placeProject, placeAtHome = false }: Props = $props();

  const flatMenu = $derived(feegoMenu || Boolean(addSheet));
  const chatLook = $derived(((column && feegoMenu) || addSheet) && store.chat ? faceSeed(store.chat) : null);
  const shownFace = $derived(chatLook ? lookBook.lookOf(chatLook) : feegoFace.look);
  provideChatFace(() => chatLook ?? (phone ? slug ?? null : null));
  const side = inSideChat();
  let text = $state(store.typed);
  let pictures = $state<Picture[]>([]);
  const pasted = new PastedComposer(store);
  let reading = $state<{ at: number } | { sent: string } | null>(null);
  const chatRow = $derived(ai.chats.find((row) => row.id === store.chat));
  const chatAgent = $derived(ai.agents.find((each) => each.id === store.agent));
  const chatCompact = $derived(
    chatAgent
      ? { setting: effectiveSetting(ai.compact, chatAgent.id, chatRow?.compact), supported: chatAgent.compacts === true, who: chatAgent.label, onchange: (setting: CompactSetting) => store.chat && host({ kind: ToHost.AiCompact, target: { scope: 'chat', chat: store.chat }, setting }) }
      : undefined
  );
  const mentioning = $derived(/^@([\w-]*)$/.exec(text));
  const mentionable = $derived(mentioning ? ai.agents.filter((agent) => agent.installed && agent.helpers !== false && agent.id.startsWith(mentioning[1])) : []);
  const sendable = $derived(text.trim() !== '' || pasted.items.length > 0 || pictures.length > 0);

  $effect(() => {
    store.typed = text;
  });
  let menuEl = $state<HTMLElement | null>(null);

  $effect(() => {
    if (!more || addSheet) {
      return;
    }

    return holdOpen({
      close: () => (more = false),
      inside: () => menuEl,
      ignore: () => [menuEl?.closest('.ai')?.querySelector('[data-testid=ai-more]') ?? null, menuEl?.closest('.ai')?.querySelector('[data-testid=ai-agent-shortcuts]') ?? null]
    });
  });
  let wrapped = $state(false);
  let inputWidth = $state(0);
  let rowPage = $state<string | null>(null);
  const AGENT_PAGE = 'model';
  const LIST_PAGES = new Set([AGENT_PAGE, 'provider', 'reasoning']);

  $effect(() => {
    more || (rowPage = null);
  });
  const ONE_LINE_PX = 44;
  let dropped = $state<string | null>(null);
  let files = $state<Attached[]>([]);
  let refusals = $state<string[]>([]);
  let uploadingPictures = $state<string | null>(null);
  let dragging = $state(false);
  let zoomed = $state<{ cards: ViewerCard[]; index: number } | null>(null);
  let fileInput = $state<HTMLInputElement>();
  let shooting = $state(false);
  let underHeader = $state(false);
  function tohost(message: HostMessage) {
    if (CLAIMS.has(message.kind) && store !== ai) {
      host({ ...message, request: claim(store) } as HostMessage);
      return;
    }
    host(PER_CHAT.has(message.kind) && store.chat ? ({ ...message, chat: store.chat } as HostMessage) : message);
  }

  const connects = $derived(connectsAt(store.items));

  const STATUS_AVATAR_PX = 18;
  const EMPTY_FACE_PX = 96;
  const FALLBACK_AGENT = 'agent';
  const QUEUED_NEXT_STEP = 'Next';
  const QUEUED_NEXT_TURN = 'Next';

  function openChip(event: MouseEvent) {
    const chip = (event.target as Element).closest<HTMLElement>('.file-chip');
    if (!chip?.dataset.file) {
      return;
    }
    const { file, line, end } = chip.dataset;
    if (column && fileKindOf(file) === FileKind.Markdown && openDocument(file)) {
      return;
    }
    host({ kind: ToHost.OpenFile, file, line: line === undefined ? undefined : Number(line), endLine: end === undefined ? undefined : Number(end) });
  }

  function openLinkChip(event: MouseEvent) {
    const chip = (event.target as Element).closest<HTMLElement>('.link-chip');
    if (chip?.dataset.kind && chip.dataset.id) {
      openLink(chip.dataset.kind, chip.dataset.id, chip.dataset.item);
    }
  }

  function agentClick(event: MouseEvent) {
    openChip(event);
    openLinkChip(event);
    openRefChip(event);
  }

  const REFS_QUIET_MS = 500;

  $effect(() => {
    const texts = store.items.flatMap((item) => (item.kind === ItemKind.Agent ? [item.text] : item.kind === ItemKind.User ? [parsed(item.text).words] : []));
    const timer = setTimeout(() => askRefs(unaskedRefs(texts)), REFS_QUIET_MS);

    return () => clearTimeout(timer);
  });

  $effect(() => {
    const paths = unaskedPaths(store.items.flatMap((item) => (item.kind === ItemKind.Agent ? [item.text] : [])));
    if (paths.length) {
      untrack(() => host({ kind: ToHost.FileRefs, paths }));
    }
  });

  const showFile = (file: string, how: FileShow) => host({ kind: ToHost.ShowFile, file, how });

  const toolPictures = (images: { hash: string }[] | undefined) =>
    (images ?? []).flatMap(({ hash }) => (ai.pictures[hash] ? [{ key: hash, name: 'Screenshot', ...ai.pictures[hash] }] : []));

  const pictureCard = (picture: Picture, key: string, name: string): ViewerCard => ({ key, name, path: null, bytes: { mimeType: picture.mimeType, data: picture.data }, full: Full.Lightbox });

  function openSentImage(images: { hash: string }[], key: string) {
    const cards = images.flatMap((image, at) => {
      const picture = ai.pictures[image.hash];

      return picture ? [pictureCard(picture, image.hash, `image-${at + 1}`)] : [];
    });
    if (cards.length) {
      zoomed = { cards, index: Math.max(0, cards.findIndex((card) => card.key === key)) };
    }
  }

  function openDraftImage(at: number) {
    zoomed = { cards: pictures.map((picture, n) => pictureCard(picture, `draft-${n}`, `image-${n + 1}`)), index: at };
  }

  function stepZoom(by: number) {
    if (!zoomed) {
      return;
    }
    const total = zoomed.cards.length;
    zoomed = { ...zoomed, index: (zoomed.index + by + total) % total };
  }

  $effect(() => {
    if (store.state === AiState.Ready) {
      untrack(forgetMissing);
    }
  });

  let menu = $state(false);
  let agentChip = $state(false);
  let input = $state<HTMLTextAreaElement>();
  let attempted = $state(false);
  let autoPicked = false;
  let plus = $state(false);
  let importOpen = $state(false);
  let plusSheet = $state(Sheet.Root);
  let chipOpen = $state(false);
  let chipSheet = $state(Sheet.Models);
  let chatQuery = $state('');
  const listed = $derived(ai.chats.filter((chat) => (slug === undefined || chat.slug === slug) && `${nameOf(ai.chats, chat.id)} ${chat.title}`.toLowerCase().includes(chatQuery.trim().toLowerCase())));
  let renaming = $state<string | null>(null);
  let draft = $state('');
  const now = $derived(ai.chats.length ? Date.now() : 0);

  const chip = $derived.by(() => {
    const view = context !== null && dropped !== context ? chipView(context) : null;

    return view && !pageChip && view.name === PAGE_CHIP_NAME ? null : view;
  });
  const busy = $derived(store.state === AiState.Busy);
  const ready = $derived(store.state === AiState.Ready || busy);
  const camera = $derived(cameraShown(store.images, ready));
  const current = $derived(ai.agents.find((a) => a.id === store.agent));
  const available = $derived(ai.agents.filter((a) => a.installed));
  const NEW_CHAT_KEY = 'n';
  const SIGN_IN_TAG = 'sign in';
  const offered = $derived(choosable(ai.agents, ai.creditsHeard ? ai.credits : undefined));
  const missing = $derived(ai.agents.filter((a) => !offered.includes(a)));
  const switchable = $derived(ai.agents.length > 1 || (ai.agents.length === 1 && current === undefined));

  $effect(() => {
    if (panelOpen) {
      chatsOpen = false;
    }
  });
  const status = $derived(statusOf(store.state));
  const feegaCredits = $derived(store.agent === FEEGA_AGENT ? creditsLineOf(ai.credits) : null);
  const outOfCredits = $derived(feegaCredits?.level === CreditsLevel.Out && ai.credits !== null);
  const openingChat = $derived(openingChatOf(store));
  const placeOf = () => {
    const place = placeNow(ai.agentsHeard);

    return place === Place.Open && openingChat.view.holding ? Place.Opening : place;
  };
  const blockNow = () => sendBlock({ agent: store.agent, detected: available.length, state: store.state, credits: ai.credits, place: placeOf() });
  const block = $derived(home?.settling ? null : shownBlock(attempted || outOfCredits || openingChat.view.waiting ? blockNow() : null, feegaCredits?.notice));
  const openOffer = (url: string) => buyVia(inApp, url, (link) => tohost({ kind: ToHost.External, url: link }));
  const askedAny = $derived(store.items.some((item) => item.kind === ItemKind.User));
  const stuck = $derived(available.length === 0 || (outOfCredits && available.every((agent) => agent.id === FEEGA_AGENT)));
  const choosing = $derived(where === Where.Computer && ai.agents.length > 0 && !home?.quiet && !home?.settling && (stuck || ((!current || outOfCredits) && !askedAny && !greeting)));
  const gate = $derived(phone && ai.agents.length > 0 && !choosing ? phoneGate({ where, noAgent: stuck, outOfCredits }) : null);
  let waitingText = $state<string | null>(null);
  let waitsForChat = $state(false);

  $effect(() => {
    if (openingChat.view.active && ai.agentsHeard) {
      untrack(() => openingChat.connect({ agent: (store.agent ?? FEEGA_AGENT) as AcpId, slug: slug ?? undefined, host }));
    }
  });

  $effect(() => {
    if (waitingText !== null && waitingText !== text) {
      waitingText = null;
    }
    if (waitingText === null || choosing || blockNow() || (waitsForChat && store.chat === null)) {
      return;
    }
    waitingText = null;
    waitsForChat = false;
    untrack(send);
  });
  const choose = (id: string) => {
    if (id !== store.agent) {
      store.state = AiState.Idle;
      store.items = askedAny ? store.items : [];
    }
    pick(id);
    waitingText = composed(text.trim(), pasted.items) ? text : null;
  };
  const GATE_ACTIONS: Record<GateAction, () => void> = {
    [GateAction.Edit]: () => onedit(),
    [GateAction.Credits]: () => openOffer(creditsOffer?.url ?? '')
  };
  const creditsOffer = $derived(creditsOfferOf(ai.credits));
  const installHints = $derived(byPreference(missing).slice(0, INSTALL_HINTS));
  const mark = $derived(current ? markOf(current.id, current.label) : null);
  const rules = $derived(DETAIL_RULES[chatDetail.level]);
  const askedName = $derived((column && store.chat && nameOf(ai.chats, store.chat)) || (slug && title) || current?.label || null);
  const setupAsked = $derived.by(() => {
    const asked = store.items.findLast((item) => item.kind === ItemKind.User);

    return asked?.kind === ItemKind.User && asked.setup === true;
  });
  const thinking = $derived((isThinking(busy, store.items) || openingChat.view.thinking) && !rules.activity);
  const activity = $derived(column && isStarting(store.state, store.items) ? `Starting ${current?.label ?? 'the agent'}…` : busy && rules.activity ? activityOf(store.items) : null);
  const changes = $derived(rules.changes ? changesAt(store.items) : new Map());
  let changesOpen = $state<Record<number, boolean>>({});
  let pinned = $state(true);
  let scrolling = $state(false);
  let scrollTimer: ReturnType<typeof setTimeout> | undefined;
  const SCROLL_BAR_MS = 900;
  const scrolled = () => {
    scrolling = true;
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => (scrolling = false), SCROLL_BAR_MS);
  };
  let threadEl = $state<HTMLElement>();
  const drawn = $derived(isShown({ thoughts: rules.thoughts, plans: rules.plans, tools: rules.tools !== ToolRows.Hidden }));
  const EARLY_PX = 1200;
  let from = $state(0);

  $effect.pre(() => {
    const now = untrack(() => from);
    const start = tailFrom(store.items, now, drawn);
    from = pinned ? start : Math.min(now, start);
  });

  const earlier = async () => {
    if (!threadEl || from === 0 || threadEl.scrollTop > EARLY_PX) {
      return;
    }
    const below = threadEl.scrollHeight - threadEl.scrollTop;
    from = earlierFrom(store.items, from, drawn);
    await tick();
    threadEl.scrollTop = threadEl.scrollHeight - below;
  };

  $effect(() => {
    store.items.length;
    from > 0 && threadEl && threadEl.scrollHeight <= threadEl.clientHeight && (from = earlierFrom(store.items, from, drawn));
  });

  const toEnd = () => threadEl?.scrollTo({ top: threadEl.scrollHeight, behavior: 'smooth' });
  const model = $derived(pickerOf(store.configs, ConfigCategory.Model));
  const effort = $derived(pickerOf(store.configs, ConfigCategory.Effort));
  let modelsLate = $state(false);
  const knownConfigs = $derived(knownModels(store.agent));
  const menuModel = $derived(model ?? pickerOf(knownConfigs, ConfigCategory.Model));
  const menuEffort = $derived(effort ?? pickerOf(knownConfigs, ConfigCategory.Effort));

  $effect(() => {
    store.agent && rememberModels(store.agent, store.configs);
  });

  const menuWantsModels = $derived(more || (rowPage !== null && LIST_PAGES.has(rowPage)));

  $effect(() => {
    modelsLate = false;
    if (!menuWantsModels || model || store.configsHeard || !store.agent) {
      return;
    }
    const timer = setTimeout(() => (modelsLate = true), MODELS_WAIT_MS);

    return () => clearTimeout(timer);
  });

  const wakes = onceEach();
  let warmingUp = false;

  $effect(() => {
    if (!menuWantsModels || store.configsHeard) {
      warmingUp = false;
      return;
    }
    if (store.state === AiState.Starting) {
      warmingUp = true;
      return;
    }
    if (warmingUp) {
      modelsLate = true;
    }
  });

  $effect(() => {
    if (!menuWantsModels) {
      wakes.clear();
      return;
    }
    const req = modelWakeRequest({ open: menuWantsModels, hasModel: model !== undefined || store.configsHeard, agent: store.agent, state: store.state, chat: store.chat, hasItems: store.items.length > 0, slug: slug ?? undefined });
    if (req && wakes.first(req, store.agent, store.chat)) {
      tohost(req);
    }
  });

  let early = $state<Record<string, string>>({});
  let earlyEffort = $state<Record<string, string>>({});
  const plain = $derived(menuModel ? [] : plainModels(store.agent));

  $effect(() => {
    const wanted = store.agent ? early[store.agent] : undefined;
    const hit = wanted && model ? matchModel(model.values, wanted) : undefined;
    if (!hit || !model || !store.agent) {
      return;
    }
    early = { ...early, [store.agent]: '' };
    setConfig(model.id, hit.id);
  });

  $effect(() => {
    const wanted = store.agent ? earlyEffort[store.agent] : undefined;
    const hit = wanted && effort ? matchEffort(effort.values, wanted) : undefined;
    if (!hit || !effort || !store.agent) {
      return;
    }
    earlyEffort = { ...earlyEffort, [store.agent]: '' };
    setConfig(effort.id, hit.id);
  });

  function chooseConfig(config: NonNullable<typeof menuModel>, value: string) {
    if (store.agent) {
      rememberChoice(store.agent, config.category, value);
    }
    const live = config.category === ConfigCategory.Model ? model : effort;
    if (!live && store.agent) {
      if (config.category === ConfigCategory.Model) {
        early = { ...early, [store.agent]: value };
      } else {
        earlyEffort = { ...earlyEffort, [store.agent]: value };
      }
      return;
    }
    setConfig(config.id, value);
  }

  function retryModels() {
    modelsLate = false;
    if (!store.agent) {
      return;
    }
    tohost(store.chat ? { kind: ToHost.AiWake } : { kind: ToHost.AiStart, agent: store.agent as never, slug: slug ?? undefined });
  }
  const highlighted = $derived(model ? highlightModels(store.agent, model.values, model.current) : { shown: [], more: [] });
  let moreModels = $state(false);
  let dismissedUpgrades = $state(loadDismissed());
  const upgradeLine = $derived(lineOf(store.upgrade, store.agent, dismissedUpgrades));
  const dismissUpgrade = (key: string) => {
    dismissedUpgrades = new Set([...dismissedUpgrades, key]);
    saveDismissed(dismissedUpgrades);
  };
  let dismissedRuns = $state(loadDismissedRuns());
  const dismissRun = (id: string) => {
    dismissedRuns = new Set([...dismissedRuns, id]);
    saveDismissedRuns(dismissedRuns);
  };
  const chipParts = $derived(modelChip(store.configs));
  const rows = $derived(menuRows({ modes: store.modes, mode: store.mode, policy: ai.policy, agent: current?.label ?? null }));
  const selectionOff = $derived(context !== null && chip === null);
  const openingNow = $derived(placeOf() === Place.Opening || openingChat.view.active);
  const takesImages = $derived(store.images || (openingNow && boot.pictures));
  const imageRow = $derived(openingNow && !boot.pictures ? { disabled: true, hint: PICTURE_TEXT_ONLY } : imageRowView(takesImages));
  const WORKTREE_ID_CHARS = 4;
  const asking = $derived(ai.run && store.agent !== null);
  const ownedElsewhere = $derived(slug != null && ai.chats.some((row) => row.id === store.chat && row.slug !== slug));
  const DICTATING = new Set([DictationState.Preparing, DictationState.Listening, DictationState.Transcribing]);
  const holds = () => Boolean(sendable || files.length || pictures.length || previews.attached.length);
  let filledBefore = $state(false);

  $effect.pre(() => {
    if (!DICTATING.has(dictation.state)) {
      filledBefore = holds();
    }
  });
  const startsChat = $derived(asking && (busy || ownedElsewhere));
  const runsHere = $derived(store.chat === null ? [] : ai.runs.filter((run) => run.chat === store.chat));
  $effect(() => {
    if (branch.view === null) {
      tohost({ kind: ToHost.GitBranches });
    }
  });
  const MAIN_PLACE = 'main checkout';
  const run = $derived(runsHere.at(0) ?? null);
  const shownArtifacts = (text: string) => messageArtifacts(text, fileLookup).filter(({ path }) => !run || inCopy(path) || parsePreviewFile(path) || path.startsWith('/'));
  let artifactsHeld = false;

  $effect(() => {
    const wanted = store.items.flatMap((item) => (item.kind === ItemKind.Agent ? shownArtifacts(item.text).map(({ path }) => path) : []));
    if (artifactsHeld && !run) {
      forgetArtifacts(wanted);
    }
    artifactsHeld = run !== null;
    const fresh = unaskedArtifacts(wanted);
    untrack(() => fresh.forEach((file) => host({ kind: ToHost.ArtifactGet, file })));
  });
  const place = $derived(run ? `worktree ${run.id.slice(0, WORKTREE_ID_CHARS)}` : MAIN_PLACE);
  const tagOf = (one: { popular?: number; credits?: number; fresh?: true }): string | undefined => [one.popular !== undefined && one.credits === 0 ? creditsOf(0) : '', one.fresh ? NEW_TAG : ''].filter(Boolean).join(' · ') || undefined;
  const feegoGroups = $derived.by<MenuGroup[]>(() => {
    const closing = (run: () => void) => () => ((more = false), run());
    const chosenEarly = (category: ConfigCategory) => (store.agent ? (category === ConfigCategory.Model ? early[store.agent] : earlyEffort[store.agent]) : undefined);
    const picks = (config: NonNullable<typeof menuModel>): MenuRow[] => {
      const pending = chosenEarly(config.category);
      const active = pending || config.current;

      const pick = (one: (typeof config.values)[number]): MenuRow => ({ kind: RowKind.Pick, id: `${config.id}-${one.id}`, label: one.name, tag: tagOf(one), on: one.id === active, run: closing(() => chooseConfig(config, one.id)) });

      return groupsOf(config.values).flatMap(({ label, values }) => [...(label ? [{ kind: RowKind.Head as const, id: `maker-${label}`, label }] : []), ...values.map(pick)]);
    };
    const earlyPicks: MenuRow[] = plain.map((one) => ({ kind: RowKind.Pick, id: `early-${one.id}`, label: one.name, on: store.agent ? early[store.agent] === one.id : false, run: closing(() => store.agent && (early = { ...early, [store.agent]: one.id })) }));
    const upgrade: MenuRow[] = upgradeLine?.action === LineAction.Switch ? [{ kind: RowKind.Action, id: 'upgrade', label: `${upgradeLine.text.replace(/ ·$/, '')} · switch`, run: closing(() => tohost({ kind: ToHost.AiUpgradeSwitch })) }] : [];
    const modelPicks: MenuRow[] = [...upgrade, ...(menuModel ? picks(menuModel) : earlyPicks)];
    const defaultEfforts: MenuRow[] = plainEfforts().map((one) => ({ kind: RowKind.Pick, id: `effort-${one.id}`, label: one.name, on: store.agent ? earlyEffort[store.agent] === one.id : false, run: closing(() => store.agent && (earlyEffort = { ...earlyEffort, [store.agent]: one.id })) }));
    const waiting: MenuRow[] = model
      ? []
      : store.configsHeard
        ? [{ kind: RowKind.Note, id: 'models-none', label: `managed by ${current?.label ?? 'the agent'}` }]
        : modelsLate
          ? [{ kind: RowKind.Note, id: 'models-failed', label: `${current?.label ?? 'the agent'} did not answer`, action: { label: 'try again', run: retryModels } }]
          : [{ kind: RowKind.Note, id: 'models-loading', label: menuModel ? 'refreshing models' : plain.length ? 'loading the full list' : 'loading models' }];
    const settled = model !== undefined || store.configsHeard;
    const reasoningRows: MenuRow[] = menuEffort
      ? picks(menuEffort)
      : settled
        ? [{ kind: RowKind.Note, id: 'reasoning-none', label: 'not configurable for this model' }]
        : [...defaultEfforts, ...waiting];
    const agentName = current?.label ?? '';
    const modelName = menuModel ? valueName(menuModel) : '';
    const reasoningName = menuEffort ? valueName(menuEffort) : (store.agent && earlyEffort[store.agent]) || (settled ? 'default' : modelsLate ? 'default' : 'loading');
    const adds: MenuRow[] = [
      ...(imageRow.disabled ? [] : [{ kind: RowKind.Action as const, id: 'photos', label: 'photos', icon: ImageIcon, run: closing(chooseImages) }]),
      { kind: RowKind.Action, id: 'files', label: 'files', icon: FileIcon, run: closing(() => fileInput?.click()) },
      ...(camera && !shooting ? [{ kind: RowKind.Action as const, id: 'shot', label: 'screenshot', icon: Camera, run: closing(() => void shoot()) }] : []),
      ...(selectionOff ? [{ kind: RowKind.Action as const, id: 'selection', label: 'an element', icon: MousePointerClick, run: closing(() => (dropped = null)) }] : [])
    ];

    return [
      adds,
      [{ kind: RowKind.Action, id: 'apps', label: 'connect apps', icon: Blocks, run: closing(openConnectors) }],
      [
        { kind: RowKind.Page, id: 'provider', label: 'provider', icon: Bot, value: agentName, groups: [offered.map((one) => ({ kind: RowKind.Pick as const, id: `agent-${one.id}`, label: one.label, mark: markOf(one.id, one.label), tag: one.installed ? undefined : SIGN_IN_TAG, on: one.id === store.agent, run: one.installed ? () => pick(one.id) : closing(() => use(one)) }))] },
        { kind: RowKind.Page, id: AGENT_PAGE, label: 'model', icon: Sparkles, value: modelName || (store.configsHeard ? 'default' : modelsLate ? 'its own choice' : 'loading models'), search: true, groups: [[...modelPicks, ...waiting]] },
        { kind: RowKind.Page, id: 'reasoning', label: 'reasoning', icon: Brain, value: reasoningName, groups: [reasoningRows] },
        { kind: RowKind.Many, id: 'asks', label: 'asks me', icon: ShieldCheck, value: asksNow(store.mode, ai.policy, store.modes)?.id ?? '', options: asksFor(store.modes).map((one) => ({ value: one.id, label: one.name, hint: isRisky(one, store.modes) ? RISKY_HINT : one.hint })), set: (value: string) => askFor(value) }
      ]
    ];
  });

  const menuGroups = $derived(home?.rows ? feegoGroups.map((group) => group.filter((row) => home.rows?.includes(row.id))).filter((group) => group.length > 0) : feegoGroups);
  const shortcuts = $derived(menuGroups.flat().filter((row): row is Extract<MenuRow, { kind: RowKind.Page }> => row.kind === RowKind.Page && LIST_PAGES.has(row.id)));
  const showShortcuts = $derived(feegoMenu && !addSheet && shortcuts.length > 0);
  const shortcutLabel = (row: Extract<MenuRow, { kind: RowKind.Page }>) => `${row.label.charAt(0).toUpperCase()}${row.label.slice(1)}: ${row.value ?? ''}`;
  const toggleShortcut = (id: string) => {
    if (more && rowPage === id) {
      more = false;
      return;
    }
    rowPage = id;
    more = true;
  };

  const chooseFace = (look: FeegoLook) => {
    const chat = chatLook ? store.chat : null;
    chat === null && feegoFace.hear(look);
    tohost({ kind: ToHost.FeegoFaceSet, look, ...(chat && { chat }) });
  };

  const askFor = (id: string) => {
    const one = asksFor(store.modes).find((each) => each.id === id);
    one && askMe(one);
  };

  const placeBranch = $derived(run ? run.branch : (branch.view?.branch ?? null));
  const BANNER_MESSAGES: Record<BannerAction, (id: string) => HostMessage> = {
    [BannerAction.Follow]: (id) => ({ kind: ToHost.AgentRunEnter, id }),
    [BannerAction.Back]: () => ({ kind: ToHost.AgentRunLeave }),
    [BannerAction.Apply]: (id) => ({ kind: ToHost.AgentRunApprove, id })
  };
  const BANNER_REPLIES: Record<BannerAction, ToView> = {
    [BannerAction.Follow]: ToView.AgentEntered,
    [BannerAction.Back]: ToView.AgentEntered,
    [BannerAction.Apply]: ToView.AgentRuns
  };
  const switchFailure = (reply: ViewMessage) => (reply.kind === ToView.TreeSwitch && reply.state.phase === SwitchPhase.Failed ? reply.state.error : null);
  const bannerAct = (action: BannerAction) => run && request(BANNER_MESSAGES[action](run.id), [BANNER_REPLIES[action], ToView.TreeSwitch], { done: (reply) => reply.kind !== ToView.TreeSwitch || switchFailure(reply) !== null, failure: switchFailure });

  $effect(() => {
    tohost({ kind: ToHost.AiList });
  });

  $effect(() => {
    const id = autoPickAgent({ hasHome: home !== undefined, homeQuiet: home?.quiet === true, autoPicked, listed: ai.listed, current: store.agent, agents: ai.agents, chats: ai.chats, preferred: home?.agent });
    if (!id) {
      return;
    }

    autoPicked = true;
    store.agent = id;
    if (untrack(() => openingChat.view.holding)) {
      return;
    }
    const opening = slug ? latestOf(openChats.free(ai.chats, store.chat), slug) : undefined;
    if (opening) {
      tohost({ kind: ToHost.AiOpen, chat: opening.id });
      return;
    }
    tohost({ kind: ToHost.AiStart, agent: id as never, ...(slug ? { slug } : {}) });
  });

  $effect(() => {
    void text;
    void ready;
    void inputWidth;
    if (!input) {
      return;
    }
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, column ? COLUMN_MAX_PX : COMPOSER_MAX_PX)}px`;
    wrapped = text.trim() !== '' && (wrapped || input.scrollHeight > (column ? COLUMN_ONE_LINE_PX : ONE_LINE_PX));
  });

  function use(agent: AcpAgent) {
    if (!agent.installed) {
      tohost({ kind: ToHost.SignIn });
      return;
    }
    pick(agent.id);
  }

  function pick(id: string) {
    if (id !== store.agent) {
      store.configs = configsAfterSwitch({ was: store.agent, now: id, held: store.configs });
      store.configsHeard = false;
      store.agent = id;
      onprovider?.(id);
      home?.onprovider?.(id);

      if (store.items.length) {
        tohost({ kind: ToHost.AiSwitch, agent: id as never });
      } else {
        store.chat = null;
        tohost({ kind: ToHost.AiStart, agent: id as never, slug: slug ?? undefined });
      }
    }

    menu = false;
  }

  function newChatKey(event: KeyboardEvent) {
    if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== NEW_CHAT_KEY) {
      return;
    }

    event.preventDefault();
    newChat();
  }

  function newChat() {
    chatsOpen = false;
    if (onnew) {
      onnew();
      return;
    }
    const agent = startingAgent(store.agent ?? '', ai.agents);
    if (agent) {
      tohost({ kind: ToHost.AiStart, agent: agent as never, slug: slug ?? undefined, newChat: true });
    }
  }

  function openChat(id: string) {
    chatsOpen = false;
    renaming = null;
    if (openChats.bring(id, store.chat)) {
      return;
    }
    tohost({ kind: ToHost.AiOpen, chat: id });
  }

  function beginRename(id: string, title: string) {
    renaming = id;
    draft = title;
  }

  function commitRename() {
    if (renaming) {
      tohost({ kind: ToHost.AiRename, chat: renaming, title: draft });
    }
    renaming = null;
  }

  const STILL_ROWS = 6;
  const lastAgentAt = $derived(store.items.findLastIndex((one) => one.kind === ItemKind.Agent));

  async function askOpening(question: string) {
    const sending = [...pictures];
    const sentText = text;
    const sentPasted = [...pasted.items];
    text = '';
    pasted.clear();
    pictures = [];
    refusals = [];
    const giveBack = (message: string) => {
      uploadingPictures = null;
      refusals = [message];
      text = [sentText, text].filter(Boolean).join('\n');
      sentPasted.length > 0 && pasted.prepend(sentPasted);
      pictures = [...sending, ...pictures];
    };
    const prepared: OpeningPicture[] = [];
    for (let at = 0; at < sending.length; at += 1) {
      uploadingPictures = sending.length > 1 ? `Sending picture ${at + 1} of ${sending.length}…` : 'Sending picture…';
      try {
        const shrunk = await shrinkPicture(sending[at]);
        const uploaded = await uploadOpeningPicture(shrunk);
        if (!uploaded.ok) {
          giveBack(uploaded.message);

          return;
        }
        prepared.push({ ...shrunk, id: uploaded.id, mimeType: uploaded.mimeType });
      } catch (error) {
        giveBack(String((error as Error).message ?? error));

        return;
      }
    }
    uploadingPictures = null;
    if (prepared.length > 0) {
      ai.pictures = { ...ai.pictures, ...Object.fromEntries(prepared.map((picture) => [picture.id, { mimeType: picture.mimeType, data: picture.data }])) };
    }
    openingChat.ask(question, prepared);
    attempted = false;
  }

  async function sendAway(question: string) {
    if (files.length > 0 || previews.attached.length > 0) {
      away.note = `Files from this computer cannot go to ${awayName}. Remove them to send.`;
      return;
    }
    const written = text;
    const taken = await away.send({ text: question, images: $state.snapshot(pictures) as Picture[], agent: store.agent ?? ai.agent ?? '' });
    if (taken && text === written) {
      clearDraft();
    }
  }

  function send() {
    const question = composed(text.trim(), pasted.items);
    if ((!question && pictures.length === 0) || uploadingPictures !== null) {
      return;
    }
    if (awayTo) {
      void sendAway(question);
      return;
    }
    if (home?.send(question, { images: pictures, files })) {
      if (home.fresh) {
        pasted.clear();
        pictures = [];
        files = [];
      }
      text = '';
      attempted = false;
      return;
    }
    attempted = true;
    const blocked = blockNow();
    if (blocked) {
      if (blocked === SendBlock.Opening && isPlainOpening({ pictures: pictures.length, files: files.length, chip: chip !== null, attachments: previews.attached.length, chat: openingChat.view.holding ? null : store.chat })) {
        void askOpening(question);
        return;
      }
      waitingText = WAITS.has(blocked) ? text : null;
      waitsForChat = blocked === SendBlock.Opening;
      return;
    }
    const mid = crypto.randomUUID();
    const prepared = asking ? ai.runContext : null;
    const sentContext = prepared ?? (chip ? context : null);
    if (!busy) {
      aiSaid(question, sentContext, store, mid);
    }
    const message = { kind: ToHost.AiSend as const, mid, text: [question, ...takeAttachments()].join('\n\n'), context: sentContext, images: pictures, files };
    startsChat ? host({ ...message, run: store.agent as AcpId, slug: slug ?? undefined, request: claim(store) }) : tohost(message);
    ai.run = false;
    ai.runContext = null;
    if (chip) {
      dropped = context;
      onclearcontext(ContextClearReason.Sent);
    }
    text = '';
    pasted.clear();
    pictures = [];
    files = [];
    refusals = [];
    attempted = false;
  }

  const placeState = $derived(desk.state);
  const placeComputer = $derived(computerOf(placeState?.platform));
  const placeCurrent = $derived(placeState?.projects.find((one) => one.current) ?? null);
  const placeKey = $derived(placeCurrent?.key ?? placeProject);
  const away = new AwayChat(() => desktopShell?.place);
  const placeInput = $derived<PlaceInput>({
    computer: placeComputer,
    projects: placeState?.projects?.length
      ? placeState.projects.map((one) => ({ key: one.key, name: one.name, icon: one.icon }))
      : placeProject
        ? [{ key: placeProject, name: placeProject, icon: null }]
        : [],
    cloud: placeState?.cloud ?? [],
    signedIn: placeState?.signedIn ?? false,
    selected: placeState?.filter?.keys ?? [],
    computers: away.computers
  });
  const placeSections = $derived(desktopSections(placesOf(placeInput)));
  const placeChoice = $derived<PlaceChoice>(
    away.choice ??
    (placeAtHome ? { where: PlaceWhere.Computer } : firstChoice(placeProject ? { key: placeKey ?? placeProject, name: placeProject, icon: placeCurrent?.icon ?? null } : undefined))
  );
  const placeIcon = $derived(placeCurrent?.icon ?? null);
  const placeReady = $derived(!home || (!home.fresh && (placeAtHome || home.quiet === false)));
  const placeShown = $derived(Boolean(placeMain && !inVscode && desktopShell?.place && store.items.length === 0 && placeReady));

  const awayTo = $derived(placeShown ? away.choice : null);
  const awayName = $derived(placeSections.find((section) => section.computer !== undefined && section.computer === awayTo?.computer)?.label);
  const placeShows = $derived(
    awayTo ? { project: awayTo.name, computer: awayName ?? placeComputer, icon: null } : { project: placeAtHome ? undefined : placeProject, computer: placeComputer, icon: placeIcon }
  );

  $effect(() => {
    if (placeShown) {
      void away.load();
    }
  });

  function draftNow(): CarriedDraft {
    return {
      text,
      pictures: $state.snapshot(pictures) as Picture[],
      files: $state.snapshot(files) as Attached[],
      pasted: $state.snapshot(pasted.items) as Pasted[],
      stills: $state.snapshot(previews.attached.map((one) => one.spec)) as PreviewSpec[]
    };
  }

  function applyDraft(draft: CarriedDraft) {
    pasted.clear();
    text = draft.text;
    store.typed = draft.text;
    store.pasted = draft.pasted.map((one) => ({ ...one }));
    pictures = draft.pictures.map((one) => ({ ...one }));
    files = draft.files.map((one) => ({ ...one }));
    previews.attached = [];
    draft.stills.forEach((spec) => addToChat(spec));
    refusals = [];
    input?.focus();
  }

  function clearDraft() {
    text = '';
    store.typed = '';
    store.pasted = [];
    pasted.clear();
    pictures = [];
    files = [];
    previews.attached = [];
    refusals = [];
  }

  function startPlaceChat() {
    const agent = startingAgent(store.agent ?? ai.agent ?? '', ai.agents);
    store.items = [];
    store.chat = null;
    if (!agent) {
      return;
    }
    tohost({ kind: ToHost.AiStart, agent: agent as never, slug: slug ?? undefined, newChat: true });
  }

  async function moveDraft(work: (draft: CarriedDraft) => Promise<boolean>) {
    const draft = draftNow();
    try {
      if (!(await work(draft))) {
        applyDraft(draft);
        return;
      }
    } catch {
      applyDraft(draft);
      return;
    }
    clearDraft();
  }

  async function placePick(row: PlaceRow) {
    const place = desktopShell?.place;
    if (!place || away.takes(row)) {
      return;
    }
    if (row.kind === PlaceRowKind.Folder) {
      await moveDraft((draft) => place.toFolder(draft));
      return;
    }
    if (row.kind === PlaceRowKind.Free) {
      if (row.where !== PlaceWhere.Computer || placeAtHome) {
        return;
      }
      await moveDraft((draft) => place.toHome(draft));
      return;
    }
    if (row.kind === PlaceRowKind.Project) {
      if (row.where !== PlaceWhere.Computer || (!placeAtHome && row.key === placeKey)) {
        return;
      }
      await moveDraft((draft) => place.toProject(row.key, draft));
      return;
    }
    if (row.kind === PlaceRowKind.SignIn) {
      if (placeAtHome) {
        desktopShell?.home?.signIn();
        return;
      }
      tohost({ kind: ToHost.SignIn });
      return;
    }
    if (row.kind === PlaceRowKind.Plans) {
      place.url(PLAN_URL);
    }
  }

  const placeTaken = takeOnce();
  const placeKeyNow = $derived(placeAtHome ? 'home' : `project:${placeProject ?? ''}`);

  $effect(() => {
    if (!placeMain || !desktopShell?.place || !placeTaken(placeKeyNow)) {
      return;
    }
    void desktopShell.place.take().then((draft) => {
      if (draft) {
        placeCarry.draft = draft;
      }
    });
  });

  $effect(() => {
    const draft = placeCarry.draft;
    if (!draft || !placeMain) {
      return;
    }
    if (!placeAtHome && home && home.quiet) {
      return;
    }
    placeCarry.draft = null;
    if (!placeAtHome) {
      startPlaceChat();
    }
    applyDraft(draft);
  });

  onMount(() => {
    if (!placeMain || !desktopShell?.place) {
      return;
    }
    const hear = (draft: CarriedDraft) => {
      placeCarry.draft = draft;
    };
    const stop = desktopShell.place.on(hear);

    return () => {
      stop?.();
    };
  });

  async function shoot() {
    shooting = true;
    const shot = await capture();
    await receive(shot === null ? [] : [pictureIntake('screenshot.png', { mimeType: SCREENSHOT_MIME, data: shot })]);
    shooting = false;
  }

  async function receive(incoming: Intake[]) {
    const { accepted, refusals: left } = admit({ images: pictures.length, total: pictures.length + files.length }, incoming, takesImages);
    const failed: string[] = [];

    for (const item of accepted) {
      if (item.path) {
        files = [...files, { name: item.name, path: item.path }];
        continue;
      }

      const data = item.data ?? (await readAsBase64(item.file!).catch(() => null));
      if (data === null) {
        failed.push(unreadable(item.name));
        continue;
      }

      if (kindOf(item.name, item.mimeType) === Kind.Image) {
        pictures = [...pictures, { mimeType: item.mimeType || mimeOfName(item.name), data }];
        continue;
      }

      files = [...files, { name: item.name, data }];
    }

    refusals = [...left, ...failed];
  }

  const pictureIntake = (name: string, picture: Picture): Intake => ({ name, mimeType: picture.mimeType, size: bytesOf(picture.data), data: picture.data });

  const attachFiles = (picked: File[]) => receive(intakesOfFiles(picked, desktopShell?.pathOf));

  function chooseImages() {
    plus = false;
    if (imageSource === ImageSource.Host) {
      tohost({ kind: ToHost.AiPickImage });
      return;
    }
    fileInput?.click();
  }

  function onfiles(e: Event) {
    const target = e.currentTarget as HTMLInputElement;
    void attachFiles([...(target.files ?? [])]);
    target.value = '';
  }

  function onpaste(e: ClipboardEvent) {
    const copied = [...(e.clipboardData?.files ?? [])];
    if (!copied.length) {
      pasted.takes(e);
      return;
    }
    e.preventDefault();
    void attachFiles(copied);
  }

  let dragDepth = 0;

  function ondragenter(e: DragEvent) {
    if (!carriesFiles(e.dataTransfer?.types ?? [])) {
      return;
    }
    e.preventDefault();
    dragDepth++;
    dragging = true;
  }

  function ondragleave() {
    dragDepth = Math.max(0, dragDepth - 1);
    dragging = dragDepth > 0;
  }

  function ondragover(e: DragEvent) {
    if (carriesFiles(e.dataTransfer?.types ?? [])) {
      e.preventDefault();
    }
  }

  function ondrop(e: DragEvent) {
    dragDepth = 0;
    dragging = false;
    const transfer = e.dataTransfer;
    if (!transfer || !carriesFiles(transfer.types)) {
      return;
    }
    e.preventDefault();
    void receive(intakesOfDrop({ types: transfer.types, getData: (type) => transfer.getData(type), files: [...transfer.files].filter((file) => !desktopShell?.opensFolder?.(file)) }, desktopShell?.pathOf));
  }

  const asked = new Set<string>();

  $effect(() => {
    unseenImages(store.items, ai.pictures, asked).forEach((image) => {
      asked.add(image.hash);
      tohost({ kind: ToHost.AiImageGet, image });
    });
  });

  $effect(() => {
    if (!taking || !ai.picked.length) {
      return;
    }
    const picked = ai.picked;
    ai.picked = [];
    void receive(picked.map((p) => pictureIntake(p.name, { mimeType: mimeOfName(p.name), data: p.data })));
  });

  $effect(() => {
    if (ai.run) {
      dropped = null;
    }
  });

  $effect(() => {
    if (context !== dropped) {
      dropped = null;
    }
  });

  $effect(() => {
    if (store.draft === null) {
      return;
    }
    text = store.draft;
    store.draft = null;
    untrack(() => {
      if (ai.sending) {
        ai.sending = false;
        send();
        return;
      }
      input?.focus();
    });
  });

  $effect(() => {
    if (focusTick === 0) {
      return;
    }
    dropped = null;
    void tick().then(() => input?.focus());
  });

  function suggest(suggestion: string) {
    text = suggestion;
    input?.focus();
  }

  function setPolicy(policy: Policy) {
    tohost({ kind: ToHost.AiPolicy, policy });
    plus = false;
  }

  function askMe(choice: AsksChoice) {
    setPolicy(choice.policy);
    const mode = modeOf(choice, store.modes);
    mode && setMode(mode);
  }

  function setMode(id: string) {
    tohost({ kind: ToHost.AiMode, id });
    plus = false;
  }

  function setConfig(id: string, value: string) {
    tohost({ kind: ToHost.AiConfig, id, value });
    chipOpen = false;
  }

  let rewriting = $state<string | null>(null);
  let rewritten = $state('');

  const focusOnMount = (node: HTMLTextAreaElement) => node.focus();

  function onQueuedKey(e: KeyboardEvent, id: string) {
    if (e.key === 'Escape') {
      rewriting = null;
      return;
    }
    if (sendsOnKey(e)) {
      e.preventDefault();
      tohost({ kind: ToHost.AiQueueEdit, id, text: rewritten });
      rewriting = null;
    }
  }

  function onkey(e: KeyboardEvent) {
    pasted.track(e);
    if (sendsOnKey(e)) {
      e.preventDefault();
      send();
    }
  }

  function retry() {
    tohost({ kind: ToHost.AiRetry });
  }

  const pendingOf = (): Pending | null => (store.items.findLast((item) => item.kind === ItemKind.Permission) ? Pending.Permission : null);

  const answerByVoice = (intent: VoiceIntent.Yes | VoiceIntent.No) => {
    const asked = store.items.findLast((item) => item.kind === ItemKind.Permission);
    const option = asked?.kind === ItemKind.Permission ? asked.options.find((one) => one.allows === (intent === VoiceIntent.Yes)) : undefined;
    asked && option && answer(asked.id, option.id, option.name);
  };

  onMount(() => {
    if (side) {
      return;
    }
    voiceTalk.bind({
      tohost,
      send: (spoken) => ((text = spoken), send()),
      chat: () => ({ working: busy, answering: busy && store.items.at(-1)?.kind === ItemKind.Agent, pending: pendingOf(), draft: text }),
      stop: () => tohost({ kind: ToHost.AiCancel }),
      undo: () => tohost({ kind: ToHost.Undo }),
      answer: answerByVoice,
      openMenu: () => (more = !more),
      closeMenu: () => (more = false),
      menuOpen: () => more,
      intro: browserIntro
    });
    const detach = voiceTalk.attach();

    return () => (detach(), voiceTalk.unbind());
  });

  const feegoAsking = $derived(feegoMenu && !home?.quiet && !choosing);
  const talking = $derived(!side && voiceTalk.view.mode !== TalkMode.Off);

  function answer(id: string, optionId: string | null, name: string) {
    aiAnswered(id, name, store);
    tohost({ kind: ToHost.AiAnswer, id, optionId });
  }
</script>

{#snippet cards(apps: ConnectAction[])}
  <div class="connects">{#each apps as app (app.toolkit)}
    {@const card = cardOf(app, connectors.view)}
    <ConnectCard {card} onact={() => (LINKS[card.link].act === Cta.Manage ? openConnectors() : tohost({ kind: ToHost.ConnectApp, toolkit: app.toolkit }))} ondetails={openConnectors} />
  {/each}</div>
{/snippet}

{#snippet glyph(id: string, label: string, size: number)}
  {@const m = markOf(id, label)}
  {#if m.logo}
    <svg class="glyph" width={size} height={size} viewBox={m.logo.viewBox} fill="currentColor" aria-hidden="true"><path d={m.logo.path} /></svg>
  {:else}
    <span class="glyph initial" style:width="{size}px" style:height="{size}px" style:font-size="{size * 0.6}px" aria-hidden="true">{m.initial}</span>
  {/if}
{/snippet}

{#snippet chipBody(view: NonNullable<typeof chip>)}
  {@const Icon = CHIP_ICONS[view.icon]}
  <Icon size={12} />
  {#if phone}
    <span class="chip-name">{phoneChipLabel(view)}</span>
  {:else}
    <span class="chip-name">{view.name}</span>
    {#if view.place}<span class="chip-place">{view.place}</span>{/if}
  {/if}
{/snippet}

{#snippet diffs(list: { path: string; before: string | null; after: string }[])}
  {#each list as diff (diff.path)}
    <div class="diff"><div class="path">{diff.path}</div>{#each lineDiff(diff.before, diff.after) as row, r (r)}<div class={`line ${row.kind}`}>{row.text || ' '}</div>{/each}</div>
  {/each}
{/snippet}

{#snippet historyView()}
  <div class="history-view" data-testid="ai-chats-menu">
    <div class="history-bar">
      <input type="search" class="chat-search" placeholder="Search chats" aria-label="Search chats" data-testid="ai-chat-search" bind:value={chatQuery} />
      <button type="button" class="new-chat" data-testid="ai-new-chat" onclick={newChat}><Plus size={14} />New chat</button>
    </div>
    <div class="history-list">
          {#if listed.length}<p class="menu-label">Chats</p>{:else}<p class="menu-note" data-testid="ai-chat-none">{chatQuery ? 'No match.' : 'No chats yet.'}</p>{/if}
      {#each listed as chat (chat.id)}
        {@const agent = ai.agents.find((a) => a.id === chat.agent)}
        <div class="chat-row" class:current={chat.id === store.chat} data-testid="ai-chat-row" data-chat={chat.id}>
          {#if renaming === chat.id}
            <input class="rename" aria-label="Chat name" data-testid="ai-chat-rename" bind:value={draft} onkeydown={(e) => (e.key === 'Enter' ? commitRename() : e.key === 'Escape' ? (renaming = null) : undefined)} onblur={commitRename} />
          {:else}
            {@const elsewhere = openChats.taken(chat.id, store.chat)}
            <button type="button" class="chat-open" disabled={elsewhere} aria-disabled={elsewhere} onclick={() => openChat(chat.id)}>
              {@render glyph(chat.agent, agent?.label ?? chat.agent, 14)}
              <span class="chat-title">{nameOf(ai.chats, chat.id)}</span>
              {#if chat.parent && chat.model}<span class="chat-model" data-testid="ai-chat-model" title={chat.asked ? `Asked for ${chat.asked.join(', ')}. The provider is running ${chat.model}.` : undefined}>{chat.asked ? '≠ ' : ''}{chat.model}{chat.effort ? ` · ${chat.effort}` : ''}</span>{/if}
              {#if chat.running}<span data-testid="ai-chat-running"><WorkingDot /></span>{/if}
              <span class="chat-ago">{agoOf(now, chat.updatedAt)}</span>
              {#if elsewhere}<OpenMark />{/if}
            </button>
            <button type="button" class="chat-action" aria-label="Rename chat" data-testid="ai-chat-rename-action" onclick={() => beginRename(chat.id, chat.title)}><Pencil size={12} /></button>
            <button type="button" class="chat-action" aria-label="Delete chat" data-testid="ai-chat-delete" onclick={() => tohost({ kind: ToHost.AiDelete, chat: chat.id })}><Trash2 size={12} /></button>
          {/if}
        </div>
      {/each}
    </div>
  </div>
{/snippet}

{#snippet agentFace(mark: Snippet<[string]>, text: string = '')}
  {#if onagent}
    <button type="button" class="feego-face-trigger" aria-label="{title}, avatar and routines" data-testid="feego-face" onclick={onagent}>{@render mark(text)}</button>
  {:else}
    <FeegoFaceMenu look={shownFace} onchoose={chooseFace} onroutines={openRoutines}>{@render mark(text)}</FeegoFaceMenu>
  {/if}
{/snippet}

{#snippet emptyMark()}<FeegoMark size={EMPTY_FACE_PX} life={Life.Alive} />{/snippet}
{#snippet bigMark()}<FeegoMark size={96} life={Life.Alive} />{/snippet}
{#snippet workingMark(text: string)}{@render statusFace(text, true)}{/snippet}
{#snippet restingMark(text: string)}{@render statusFace(text, false)}{/snippet}

{#snippet emptyFace()}
  {@render agentFace(emptyMark)}
{/snippet}

{#snippet addRows()}
  <div class="fm-kit" role="menu" data-testid="feego-menu" bind:this={menuEl}>
    <MenuRows groups={menuGroups} bind:page={rowPage} onclose={() => undefined} />
  </div>
{/snippet}

{#snippet statusFace(text: string, working: boolean)}
  <AgentAvatar seed={chatLook ?? seed ?? current?.id ?? FALLBACK_AGENT} provider={current?.id ?? FALLBACK_AGENT} label={current?.label ?? FALLBACK_AGENT} size={STATUS_AVATAR_PX} badge={Badge.Hidden} busy={working} react={text} />
{/snippet}

{#snippet runStatus(text: string, working: boolean)}
  <p class="status" data-testid={working ? 'ai-activity' : 'ai-stopped'} aria-live="polite">
    {#if seed && lookBook.isFeego(seed)}
      {@render agentFace(working ? workingMark : restingMark, text)}
    {:else}
      {@render statusFace(text, working)}
    {/if}
    <span>{text}</span>
  </p>
{/snippet}

<svelte:window onkeydowncapture={(e) => column && more && e.key === 'Escape' && (more = false)} onkeydown={(e) => column && !side && newChatKey(e)} />

<div class="ai" data-testid="ai-panel" data-under-header={underHeader || undefined} use:wheelToChat>
  {#if busy}<ChatGlow color={(store.chat ? faceOfChat(ai.chats, store.chat) : shownFace).color} />{/if}
  <Tooltip.Provider delayDuration={250}>
  {#if !phone}
  <header>
    <div class="head-start">
    <RailTip label="History" side="bottom"><button type="button" class="agent-trigger float history" class:on={chatsOpen} aria-label="History" aria-pressed={chatsOpen} data-testid="ai-history" onclick={() => (chatsOpen = !chatsOpen)}><History size={14} /></button></RailTip>
    {@render leading?.()}
    </div>
    {#snippet chipBodyView()}
      {#if current}<AgentAvatar seed={seed ?? current.id} provider={current.id} label={current.label} size={20} badge={Badge.Hidden} {busy} />{/if}
      <span class="agent-title" data-testid="overlay-name">{title ?? (current ? current.label : 'Choose an agent')}</span>{#if role}<span class="agent-role" data-testid="overlay-role" title={role}>{shortRole(role)}</span>{/if}
    {/snippet}
    {#if agentMenu && slug}
      <Popover.Root bind:open={agentChip}>
        <Popover.Trigger class="agent-chip float" data-testid="ai-agent-chip" aria-label="Agent menu">
          {@render chipBodyView()}<ChevronDown size={HEADER_CHEVRON_PX} />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content class="agent-menu" align="center" sideOffset={6} collisionPadding={8} data-testid="ai-agent-chip-menu">
            {@render agentMenu(() => (agentChip = false))}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    {:else}
      <div class="agent-chip float static" data-testid="ai-agent-chip">{@render chipBodyView()}</div>
    {/if}
    <div class="head-end">
    {@render actions?.()}
    </div>
  </header>
  {/if}
  {#if gate}
    <div class="gate" data-testid="phone-gate">
      <FeegoMark size={132} life={Life.Alive} />
      <h2>{gate.title}</h2>
      <p>{gate.line}</p>
      <button type="button" class="gate-button" data-testid="phone-gate-button" onclick={GATE_ACTIONS[gate.button.action]}>{gate.button.label}</button>
    </div>
  {/if}
  {#if panelOpen && panel}
    <SideCard title={`Settings${title ? ` · ${title}` : ''}`} testid="settings-card" anchor="[data-testid=ai-agent-chip]" onclose={() => onpanelclose()}>{@render panel()}</SideCard>
  {/if}
  {#if chatsOpen && !feegoMenu}
    <SideCard title={`History${title ? ` · ${title}` : ''}`} testid="history-card" anchor={feegoMenu ? '[data-testid=ai-more]' : '[data-testid=ai-history]'} onclose={() => (chatsOpen = false)}>{@render historyView()}</SideCard>
  {/if}
  {@render extra?.()}
  <SkillProposals skills={ai.skills} ondecide={(name, decision) => tohost({ kind: ToHost.SkillDecide, name, decision })} />
  <div class="thread" class:scrolling class:gated={gate} inert={gate ? true : undefined} data-testid="ai-thread" data-chat-scroller onscroll={(e) => ((underHeader = from > 0 || e.currentTarget.scrollTop > 0), scrolled(), void earlier())} bind:this={threadEl} use:followBottom={(following: boolean) => (pinned = following)} use:scrollbarWidth use:codeBlocks>
    {@render home?.head()}
    {#if choosing || greeting || home?.quiet || home?.settling || (!current && !ai.agentsHeard)}
    {:else if !current}
      <div class="empty" data-testid="ai-no-agent">
        <p class="empty-title">{available.length ? 'Pick an agent' : 'Connect a coding agent'}</p>
        <p>{available.length ? 'Choose the coding agent that will make your changes.' : 'Feega uses the agent installed on your computer, with your own login. None was found yet.'}</p>
        {#if available.length}
          <button type="button" class="connect" data-testid="ai-pick-agent" onclick={() => (menu = true)}>Choose an agent</button>
        {:else}
          <button type="button" class="connect" data-testid="ai-install-agent" onclick={onconnect}>Install or connect an agent</button>
        {/if}
      </div>
    {:else if !store.items.length}
      <div class="empty" data-testid="ai-empty">
        {#if phone}
          <div class="empty-core">
            {#if !feegoAsking}{@render agentFace(bigMark)}{/if}
            {#if !feegoMenu}<p>{PHONE_ASK_LINE}</p>{/if}
          </div>
          {#if ready && !feegoMenu}
            <div class="suggestions chips">{#each phoneAsks(chip) as suggestion (suggestion)}<button type="button" class="suggestion" data-testid="ai-suggestion" onclick={() => suggest(suggestion)}>{suggestion}</button>{/each}</div>
          {/if}
        {:else}
        {#if current}<span class="empty-mark">{@render glyph(current.id, current.label, 20)}</span>{/if}
        <p>{offer?.line ?? emptyLineOf(askedName, chip ? context : null)}</p>
        {#if ready}
          <div class="suggestions">{#each offer?.asks ?? SUGGESTIONS as suggestion (suggestion)}<button type="button" class="suggestion" data-testid="ai-suggestion" onclick={() => suggest(suggestion)}>{suggestion}</button>{/each}</div>
        {/if}
        {/if}
      </div>
    {/if}
    <ImportedTranscript items={store.items.filter((one) => 'imported' in one)} />
    {#each store.items as item, i (i)}
      {#if i < from || 'imported' in item || (greeting && item.kind === ItemKind.Error) || (column && ((item.kind === ItemKind.Note && !noteView(item.text).shown) || (item.kind === ItemKind.Agent && isOffer(item.text))))}
      {:else if item.kind === ItemKind.User && item.origin === MessageOrigin.Feega}
        {#each connects.get(i) ?? [] as connect, n (n)}{@render cards(connect)}{/each}
      {:else if item.kind === ItemKind.User}
        {@const view = chipView(item.context)}
        <div class="user" role="presentation" onclick={openRefChip}>
          {#if view}<span class="chip static" title={view.title}>{@render chipBody(view)}</span>{/if}
          {#if item.images?.length}
            <div class="sent-images" data-testid="ai-sent-images">
              {#each item.images as image, at (at)}
                {@const loaded = ai.pictures[image.hash]}
                {#if loaded}
                  <span class="sent-shot has-download">
                    <button type="button" class="sent-image" aria-label="Enlarge image {at + 1}" onclick={() => openSentImage(item.images ?? [], image.hash)}><img src="data:{loaded.mimeType};base64,{loaded.data}" alt="Attached {at + 1}" /></button>
                    <span class="sent-dl"><DownloadButton file={{ name: `image-${at + 1}`, mimeType: loaded.mimeType, data: loaded.data }} small /></span>
                  </span>
                {:else if ai.missing[image.hash]}
                  <span class="sent-image-missing" data-testid="ai-image-missing">picture not available</span>
                {:else}
                  <span class="sent-image pending" aria-hidden="true"></span>
                {/if}
              {/each}
            </div>
          {/if}
          {#if column && sentWords(item.text)}
            <p>{sentWords(item.text)}</p>
            <details class="sent"><summary>see what I sent</summary><pre>{item.text}</pre></details>
          {:else}
          {@const sent = parsed(item.text)}
          {#if sent.words || !sent.pasted.length}<p>{@html userHtml(shortMentions(sent.words || item.text), refLookup)}</p>{/if}
          {#each sent.pasted as paste, at (at)}
            {@const view = summaryOf(paste.text)}
            <span class="chip has-download" role="button" tabindex="0" data-testid="ai-sent-pasted" title="Read" onclick={() => (reading = { sent: paste.text })} onkeydown={(e) => e.key === 'Enter' && (reading = { sent: paste.text })}><FileText size={11} /><span class="chip-name">{view.first}</span><span class="paste-meta">{view.lines} {view.lines === 1 ? 'line' : 'lines'} · {view.kind}</span><DownloadButton file={textFile('Pasted text.txt', paste.text)} small /></span>
          {/each}
          {/if}
        </div>
      {:else if item.kind === ItemKind.Peer}
        <PeerMessage from={item.from} peer={item.peer} text={item.text} open={rules.peerOpen} onopen={openChat} />
      {:else if item.kind === ItemKind.Agent}
        {@const parts = markdownParts(item.text, fileLookup, refLookup)}
        <div class="reply">
          <div class="agent" role="presentation" onclick={agentClick}>{#each parts.stable as html, n (n)}{@html html}{/each}{@html parts.tail}</div>
          <Artifacts {column} latest={i === lastAgentAt} refs={shownArtifacts(item.text)} onshow={showFile} />
        </div>
        {#each connects.get(i) ?? [] as connect, n (n)}{@render cards(connect)}{/each}
      {:else if item.kind === ItemKind.Thought}
        {#if rules.thoughts}<details class="thought"><summary>Thinking</summary><div>{item.text}</div></details>{/if}
      {:else if item.kind === ItemKind.Tool}
        {#if rules.tools !== ToolRows.Hidden}<details class="tool" class:flat={rules.tools === ToolRows.Row} data-status={item.tool.status} data-testid="ai-tool">
          <summary>
            <span class="tool-status">
              {#if item.tool.status === ToolStatus.Done}<Check size={12} />{:else if item.tool.status === ToolStatus.Failed}<X size={12} />{:else}<span class="spin"><LoaderCircle size={12} /></span>{/if}
            </span>
            <span class="tool-title">{doingOf(item.tool.title) ?? item.tool.title}</span>
            <ChevronRight class="tool-caret" size={12} />
          </summary>
          {#if rules.tools === ToolRows.Full}{@render diffs(item.tool.diffs)}{/if}
        </details>{/if}
        {#if item.tool.images?.length}<Artifacts {column} pictures={toolPictures(item.tool.images)} onshow={showFile} />{/if}
      {:else if item.kind === ItemKind.Plan}
        {#if rules.plans}<ul class="plan">{#each item.entries as entry, e (e)}<li data-status={entry.status}>{entry.content}</li>{/each}</ul>{/if}
      {:else if item.kind === ItemKind.Permission}
        <div class="permission" data-testid="ai-permission">
          {#if column}
            {@const asked = askedAction(item.tool)}
            {@const split = splitOptions(item.options)}
            <div class="permission-head"><span>{asked.title}</span></div>
            {#if asked.quiet}<p class="permission-quiet">{asked.quiet}</p>{/if}
            {#if item.tool.diffs.length}<details class="see-change"><summary>{PHONE_SEE_CHANGE}</summary>{@render diffs(item.tool.diffs)}</details>{/if}
            <div class="choices">
              {#if split.deny}<CtaButton data-testid="ai-option" onclick={() => answer(item.id, split.deny!.id, split.deny!.name)}>{PHONE_DENY}</CtaButton>{/if}
              {#if split.allow}<CtaButton look={CtaLook.Main} data-testid="ai-option" onclick={() => answer(item.id, split.allow!.id, split.allow!.name)}>{PHONE_ALLOW}</CtaButton>{/if}
            </div>
            {#if split.standing}<button type="button" class="standing" data-testid="ai-option" onclick={() => answer(item.id, split.standing!.id, split.standing!.name)}>always allow this</button>{/if}
          {:else if phone}
            <div class="permission-head"><span>{phonePermissionLine(item.tool.diffs, title)}</span></div>
            {#if item.tool.diffs.length}<details class="see-change"><summary>{PHONE_SEE_CHANGE}</summary>{@render diffs(item.tool.diffs)}</details>{/if}
          {:else}
          <div class="permission-head"><ShieldQuestion size={14} /><span>{cardTitleOf(item.tool.title, askedName ?? 'The agent')}</span></div>
          {@render diffs(item.tool.diffs)}
          {/if}
          {#if !column}<div class="choices">{#each [...item.options].sort((a, b) => Number(a.allows) - Number(b.allows)) as option (option.id)}<button type="button" class:allow={option.allows} data-testid="ai-option" onclick={() => answer(item.id, option.id, option.name)}>{phone ? (option.allows ? PHONE_ALLOW : PHONE_DENY) : option.name}</button>{/each}</div>{/if}
        </div>
      {:else if item.kind === ItemKind.Error}
        {#if askedAny || toneOf(item.text) === LineTone.Info}
        {@const view = errorView(item.text)}
        <div class="error {toneOf(item.text)}">{#if toneOf(item.text) === LineTone.Info}<Info size={14} />{/if}<span>{phone && !column && toneOf(item.text) === LineTone.Failure ? PHONE_ERROR_LINE : view.short}</span>{#if view.details && !(phone && !column)}<details class="error-details"><summary>details</summary><pre>{view.details}</pre></details>{/if}</div>
        {/if}
        {#if item === store.items.at(-1) && item.pause && !busy}
          <div class="limit-pause" data-testid="ai-limit-pause">
            <span>{pauseText(item.pause, Date.now())}</span>
            <button type="button" class="retry" data-testid="ai-resume-now" onclick={retry}>Resume now</button>
            {#if item.pause.until !== null}<button type="button" class="retry" data-testid="ai-pause-cancel" onclick={() => tohost({ kind: ToHost.AiCancel })}>Cancel</button>{/if}
          </div>
        {:else if item === store.items.at(-1) && store.state === AiState.Ready && !setupAsked}<button type="button" class="retry" data-testid="ai-retry" onclick={retry}>{cutOffAsk(store.items) ? TRY_AGAIN : phone ? PHONE_RETRY : 'Retry'}</button>{/if}
      {:else}
        {#if item.text === STOPPED}{@render runStatus(item.text, false)}{:else}{@const note = noteView(item.text)}<p class="note">{column && note.shown ? note.text : item.text}</p>{#if item === store.items.at(-1) && cutOffAsk(store.items)}<button type="button" class="retry" data-testid="ai-retry" disabled={busy} onclick={retry}>{TRY_AGAIN}</button>{/if}{/if}
      {/if}
      {@const changed = i < from || 'imported' in item ? undefined : changes.get(i)}
      {@const taking = changed ? takeBackAt(store.items, i) : undefined}
      {#if changed && !(busy && i === store.items.length - 1)}
        {#if column}
          <div class="done" data-testid="ai-changed">
            {#if changed}
              <div class="change-line">
                <button type="button" class="change-toggle" data-testid="ai-changes-toggle" aria-expanded={Boolean(changesOpen[i])} onclick={() => (changesOpen[i] = !changesOpen[i])}>{changed.length} {changed.length === 1 ? 'file' : 'files'} changed<ChevronRight class="changed-caret" size={12} /></button>
                {#if !run && phoneCanSee(changed.map((one: { path: string }) => one.path))}<button type="button" class="see-it" data-testid="ai-see-it" onclick={() => onsee(changed)}>{PHONE_SEE_IT}</button>{/if}
                {#if taking && store.chat}<button type="button" class="see-it undo" data-testid="ai-undo" onclick={() => tohost({ kind: ToHost.TurnUndo, chat: store.chat!, id: taking })}>{PHONE_UNDO}</button>{/if}
              </div>
              {#if changesOpen[i]}
                {#each changed as file (file.path)}
                  <details class="file-row"><summary title={file.path}><FileIcon size={13} /><span>{file.path.split('/').at(-1)}</span></summary>{@render diffs([file])}</details>
                {/each}
              {/if}
            {/if}
          </div>
        {:else if phone}
          <div class="changed see">
            <span data-testid="ai-changed">{phoneChangeLine(changed.map((one: { path: string }) => one.path))}</span>
            {#if !run && phoneCanSee(changed.map((one: { path: string }) => one.path))}<button type="button" class="see-it" data-testid="ai-see-it" onclick={() => onsee(changed)}>{PHONE_SEE_IT}</button>{/if}
            {#if taking && store.chat}<button type="button" class="see-it undo" data-testid="ai-undo" onclick={() => tohost({ kind: ToHost.TurnUndo, chat: store.chat!, id: taking })}>{PHONE_UNDO}</button>{/if}
          </div>
        {:else}
        <div class="changed">
          <button type="button" class="changed-chip" data-testid="ai-changed" aria-expanded={Boolean(changesOpen[i])} onclick={() => (changesOpen[i] = !changesOpen[i])}>Changed {changed.length} {changed.length === 1 ? 'file' : 'files'}<ChevronRight class="changed-caret" size={12} /></button>
          {#if changesOpen[i]}{@render diffs(changed)}{/if}
        </div>
        {/if}
      {/if}
    {/each}
    {#if choosing}
      <ProviderChoice agents={ai.agents} credits={ai.credits} onPhone={phone && !column} {glyph} onuse={choose} onsignin={() => tohost({ kind: ToHost.SignIn })} onbuy={() => openOffer(creditsOffer?.url ?? '')} onopen={openOffer} oncopy={(value) => tohost({ kind: ToHost.Copy, text: value })} oncheck={(reason: AiListReason) => tohost({ kind: ToHost.AiList, reason })} />
    {/if}
    {@render opening?.(slug ?? null, askedName)}
    {#if activity && column}<p class="working" data-testid="ai-activity" aria-live="polite"><span class="px" aria-hidden="true"><i></i><i></i><i></i></span><span class="doing" title={activity}>{activity.charAt(0).toLowerCase()}{activity.slice(1, -1)}</span></p>{:else if activity}{@render runStatus(activity, true)}{/if}
    {#if thinking}<div class="thinking" data-testid="ai-thinking" aria-label="Thinking"><span></span><span></span><span></span></div>{/if}
    {#each store.queue as queued (queued.id)}
      <div class="user queued" data-testid="ai-queued">
        <span class="queued-label">{queued.atNextStep ? QUEUED_NEXT_STEP : QUEUED_NEXT_TURN}</span>
        {#if rewriting === queued.id}
          <textarea class="queued-edit" rows="2" aria-label="Edit queued message" data-testid="ai-queued-input" bind:value={rewritten} onkeydown={(e) => onQueuedKey(e, queued.id)} use:focusOnMount></textarea>
        {:else}
          <p>{queued.text}</p>
        {/if}
        <span class="queued-tools">
          <button type="button" aria-label="Edit queued message" data-testid="ai-queued-edit" onclick={() => ((rewriting = queued.id), (rewritten = queued.text))}><Pencil size={11} /></button>
          <button type="button" aria-label="Remove queued message" data-testid="ai-queued-remove" onclick={() => tohost({ kind: ToHost.AiQueueRemove, id: queued.id })}><X size={11} /></button>
        </span>
      </div>
    {/each}
    {#if feegoAsking || phone}<FeegoAsks quiet={side} empty={feegoAsking && store.items.length === 0 && !greeting} face={emptyFace} />{/if}
  </div>

  <div class="dock" inert={gate ? true : undefined} class:gated={gate}>
  {#if column && !pinned}<button type="button" class="to-end" aria-label="Back to the end" data-testid="ai-to-end" onclick={toEnd}><ArrowDown size={16} /></button>{/if}
  <RunBanner {run} entered={ai.entered} dismissed={dismissedRuns} onaction={bannerAct} ondismiss={() => run && dismissRun(run.id)} />
  {#if !phone || column}<BackgroundIndicator placement={Placement.Chat} chat={store.chat} />{/if}
  {#if upgradeLine && !feegoMenu}
    <span class="upgrade" data-testid="ai-upgrade">
      <span class="upgrade-text">{upgradeLine.text}</span>
      {#if upgradeLine.action}<button type="button" class="upgrade-action" data-testid="ai-upgrade-action" onclick={() => tohost({ kind: ToHost.AiUpgradeSwitch })}>{upgradeLine.action}</button>{/if}
      {#if upgradeLine.dismissible}<button type="button" class="upgrade-dismiss" aria-label="Dismiss" data-testid="ai-upgrade-dismiss" onclick={() => dismissUpgrade(upgradeLine.key)}><X size={11} /></button>{/if}
    </span>
  {/if}
  <div class="composer" class:glows={home?.glows} role="group" aria-label="Message composer" {ondragenter} {ondragleave} {ondragover} {ondrop}>
    {#if placeShown}
      <div class="place-anchor">
        <PlaceChip {...placeShows} sections={placeSections} chosen={placeChoice} onpick={(row) => void placePick(row)} onopen={() => void away.load()} />
      </div>
    {/if}
    {#if dragging}
      <div class="drop" data-testid="ai-drop"><Upload size={16} /><span>Drop here</span>{#if inVscode}<span class="drop-hint" data-testid="ai-drop-hint">Hold Shift to drop into Feega</span>{/if}</div>
    {/if}
    <input type="file" class="file" accept={ACCEPT} multiple tabindex="-1" aria-hidden="true" data-testid="ai-file" bind:this={fileInput} onchange={onfiles} />
    {#snippet attached()}
    {#if chip}
      <span class="chip" data-testid="ai-chip" title={chip.title}>{@render chipBody(chip)}<button type="button" aria-label="Remove the selection from the message" onclick={() => ((dropped = context), onclearcontext(ContextClearReason.Dismissed))}><X size={11} /></button></span>
    {/if}
    {#if pasted.items.length}
      <div class="shots pasted" data-testid="ai-pasted">
        {#each pasted.items as _, at (at)}
          {@const view = pasted.summary(at)}
          <span class="chip has-download" role="button" tabindex="0" data-testid="ai-pasted-chip" title="Read or edit" onclick={() => (reading = { at })} onkeydown={(e) => e.key === 'Enter' && (reading = { at })}><FileText size={11} /><span class="chip-name">{view.first}</span><span class="paste-meta">{view.lines} {view.lines === 1 ? 'line' : 'lines'} · {view.kind}</span><DownloadButton file={textFile('Pasted text.txt', pasted.items[at].text)} small /><button type="button" aria-label="Remove pasted text" onclick={(e) => (e.stopPropagation(), pasted.remove(at))}><X size={11} /></button></span>
        {/each}
      </div>
    {/if}
    {#if files.length}
      <div class="shots" data-testid="ai-files">
        {#each files as file, at (at)}
          <span class="chip has-download" data-testid="ai-file-chip" title={'path' in file ? file.path : file.name}><FileIcon size={11} /><span class="chip-name">{file.name}</span>{#if 'data' in file}<DownloadButton file={{ name: file.name, mimeType: mimeOfName(file.name) || 'application/octet-stream', data: file.data }} small />{/if}<button type="button" aria-label="Remove {file.name}" onclick={() => (files = files.filter((_, i) => i !== at))}><X size={11} /></button></span>
        {/each}
      </div>
    {/if}
    {#if previews.attached.length}
      <div class="shots" data-testid="ai-stills">
        {#each previews.attached as one (one.key)}
          {@const bytes = one.path ? artifactBytes(one.path) : null}
          <span class="chip has-download" data-testid="ai-still-chip" title={labelOf(one.spec)}>{#if bytes}<img class="still-thumb" src={dataUrl(bytes)} alt="" />{/if}<span class="chip-name">{one.drawing ? 'Drawing...' : labelOf(one.spec)}</span>{#if bytes}<DownloadButton file={{ name: labelOf(one.spec), mimeType: bytes.mimeType, data: bytes.data }} small />{/if}<button type="button" aria-label="Remove {labelOf(one.spec)}" onclick={() => dropAttachment(one.key)}><X size={10} /></button></span>
        {/each}
      </div>
    {/if}
    {#if pictures.length}
      <div class="shots" data-testid="ai-shots">
        {#each pictures as picture, at (at)}
          <span class="shot has-download">
            <button type="button" class="shot-open" aria-label="Enlarge image {at + 1}" onclick={() => openDraftImage(at)}><img src="data:{picture.mimeType};base64,{picture.data}" alt="Image {at + 1}" /></button>
            <span class="shot-dl"><DownloadButton file={{ name: `image-${at + 1}`, mimeType: picture.mimeType, data: picture.data }} small /></span>
            <button type="button" class="remove" aria-label="Remove image {at + 1}" onclick={() => (pictures = removePicture(pictures, at))}><X size={10} /></button>
          </span>
        {/each}
      </div>
    {/if}
    {/snippet}
    {#if !phone || !column}{@render attached()}{/if}
    {#if uploadingPictures !== null}
      <div class="refusals" role="status" data-testid="ai-picture-progress"><p class="refusal">{uploadingPictures}</p></div>
    {/if}
    {#if refusals.length || pasted.refusal || pasted.canUndo}
      <div class="refusals" role="status" data-testid="ai-image-notice">
        {#each refusals as message (message)}<p class="refusal">{message}</p>{/each}
        {#if pasted.refusal}<p class="refusal" data-testid="ai-pasted-limit">{pasted.refusal}</p>{/if}
        {#if pasted.canUndo}<button type="button" class="undo-paste" data-testid="ai-pasted-undo" onclick={() => (text = pasted.undone(text))}>Undo</button>{/if}
      </div>
    {/if}
    {#if awayTo && (away.sending || away.note)}
      <div class="refusals" role="status" data-testid="place-note"><p class="refusal" class:pending={away.sending} class:failed={!away.sending}>{away.sending ? `Sending to ${awayName}...` : away.note}</p></div>
    {/if}
    {#if feegaCredits?.notice}
      <div class="block low" role="status" data-testid="ai-credits-machines">
        <p>{feegaCredits.notice}</p>
        <button type="button" class="buy-credits" data-testid="ai-buy-credits-machines" onclick={() => openOffer(creditsOffer?.url ?? '')}>{creditsOffer?.label}</button>
      </div>
    {/if}
    {#if feegaCredits?.level === CreditsLevel.Low}
      <div class="block low" role="status" data-testid="ai-credits-low">
        <p>Low on Feega credits: {ai.credits?.balance.toLocaleString('en-US')} left.</p>
        <button type="button" class="buy-credits" data-testid="ai-buy-credits-low" onclick={() => openOffer(creditsOffer?.url ?? '')}>{creditsOffer?.label}</button>
      </div>
    {/if}
    {#if block && !choosing && (!WAITS.has(block) || block === SendBlock.Connecting || waitingText !== null || openingChat.view.waiting)}
      <div class="block" class:low={WAITS.has(block)} role="status" data-testid="ai-block" data-block={block}>
        <p>{BLOCK_MESSAGES[block]}</p>
        {#if block === SendBlock.OutOfCredits}
          <button type="button" class="buy-credits" data-testid="ai-change-plan-block" onclick={() => openOffer(creditsOffer?.url ?? '')}>{creditsOffer?.label}</button>
        {/if}
        {#if block === SendBlock.NoAgent}
          {#each installHints as agent (agent.id)}
            <p class="install-row"><span>{agent.label}</span><code class="install" title={agent.install} data-testid="ai-install">{agent.install}</code></p>
          {/each}
        {/if}
      </div>
    {/if}
    {#snippet field()}
    {#if mentionable.length}
      <ul class="mention" data-testid="ai-mention" aria-label="Run this message on">
        {#each mentionable as agent (agent.id)}
          <li><button type="button" data-testid="ai-mention-{agent.id}" onclick={() => ((text = `@${agent.id} `), input?.focus())}>@{agent.id}<span class="mention-label">{agent.label}</span></button></li>
        {/each}
      </ul>
    {/if}
    <textarea rows="1" placeholder={PROMPT_PLACEHOLDER} aria-label="Message" data-testid="ai-input" bind:this={input} bind:clientWidth={inputWidth} bind:value={text} onkeydown={onkey} onkeyup={(e) => pasted.track(e)} {onpaste} onfocus={() => (attempted = home === undefined)}></textarea>
    {/snippet}
    {#snippet toolRow()}
      <div class="tools">
        <Popover.Root open={plus} onOpenChange={(open) => ((plus = open), (plusSheet = Sheet.Root))}>
          <Popover.Trigger class="round" data-testid="ai-plus" aria-label="Add context"><Plus size={14} /></Popover.Trigger>
          <Popover.Portal>
            <Popover.Content class="agent-menu sheet" align="start" side="top" sideOffset={6} collisionPadding={8} data-testid="ai-plus-menu">
              {#if plusSheet === Sheet.Root}
                <p class="sheet-title">Add context</p>
                <div class="group">
                    <button type="button" class="row" data-testid="ai-add-image" disabled={imageRow.disabled} title={imageRow.hint ?? undefined} onclick={chooseImages}><ImageIcon size={14} /><span class="grow">Add image</span>{#if imageRow.hint}<span class="value">{imageRow.hint}</span>{/if}</button>
                    {#if camera}
                      <button type="button" class="row" data-testid="ai-camera" disabled={shooting} onclick={() => ((plus = false), void shoot())}><Camera size={14} /><span class="grow">Screenshot of the page</span></button>
                    {/if}
                    <button type="button" class="row" data-testid="ai-add-still" onclick={() => (plusSheet = Sheet.Stills)}><LayoutPanelTop size={14} /><span class="grow">Page, board or frame</span><ChevronRight size={12} /></button>
                    <button type="button" class="row" data-testid="ai-connectors" onclick={() => ((plus = false), openConnectors())}><Blocks size={14} /><span class="grow">Connectors</span><ChevronRight size={12} /></button>
                    <button type="button" class="row" data-testid="ai-import" onclick={() => ((plus = false), (importOpen = true))}><Download size={14} /><span class="grow">Import conversation…</span></button>
                    {#if selectionOff}
                      <button type="button" class="row" data-testid="ai-add-selection" onclick={() => ((dropped = null), (plus = false))}><MousePointerClick size={14} /><span class="grow">Add selection</span></button>
                    {/if}
                  </div>
                <div class="group">
                  {#each rows as row (row.id)}
                    {@const Icon = ROW_ICONS[row.id]}
                    <button type="button" class="row" data-testid="ai-row" data-row={row.id} onclick={() => (plusSheet = ROW_SHEETS[row.id])}>
                      <Icon size={14} /><span class="grow">{row.label}</span><span class="value">{row.value}</span><ChevronRight size={12} />
                    </button>
                  {/each}
                </div>
              {:else if plusSheet === Sheet.Approvals}
                {@render back('Approvals', () => (plusSheet = Sheet.Root))}
                <div class="group">
                  {#each POLICY_ROWS as row (row.id)}
                    <button type="button" class="row stacked" class:danger={row.danger} data-testid="ai-policy-option" data-policy={row.id} onclick={() => setPolicy(row.id)}>
                      <span class="check">{#if row.id === ai.policy}<Check size={12} />{/if}</span>
                      <span class="stack"><span>{row.name}</span><span class="hint">{row.hint}</span></span>
                    </button>
                  {/each}
                </div>
              {:else if plusSheet === Sheet.Stills}
                {@render back('Page, board or frame', () => (plusSheet = Sheet.Root))}
                <div class="group">
                  <button type="button" class="row" data-testid="ai-still-page" onclick={() => ((plus = false), addToChat(currentPageSpec()))}><span class="grow">{labelOf(currentPageSpec().extra ? currentPageSpec() : { ...currentPageSpec(), extra: 'all devices' })}</span></button>
                  {#each boardList.list.slice(0, STILL_ROWS) as one (one.id)}
                    <button type="button" class="row" data-testid="ai-still-board" onclick={() => ((plus = false), addToChat({ kind: PreviewKind.Board, target: one.id }))}><span class="grow">{one.title}</span></button>
                  {/each}
                </div>
              {:else if plusSheet === Sheet.Mode}
                {@render back(`${current?.label ?? 'Agent'} mode`, () => (plusSheet = Sheet.Root))}
                <div class="group">
                  {#each store.modes as mode (mode.id)}
                    <button type="button" class="row stacked" data-testid="ai-mode-option" data-mode={mode.id} onclick={() => setMode(mode.id)}>
                      <span class="check">{#if mode.id === store.mode}<Check size={12} />{/if}</span>
                      <span class="stack"><span>{mode.name}</span>{#if mode.description}<span class="hint">{mode.description}</span>{/if}</span>
                    </button>
                  {/each}
                </div>
              {:else}
                {@render back('Agent', () => (plusSheet = Sheet.Root))}
                <div class="group">
                  {#each offered as agent (agent.id)}
                    <button type="button" class="row" data-testid="ai-agent-row" data-agent={agent.id} onclick={() => ((plus = false), use(agent))}>
                      <span class="check">{#if agent.id === store.agent}<Check size={12} />{/if}</span><span class="grow">{agent.label}</span>{#if !agent.installed}<span class="credits">{SIGN_IN_TAG}</span>{/if}
                    </button>
                  {/each}
                </div>
              {/if}
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
            {#snippet picked(chevron: boolean)}
          <span class="provider-logo">
            {#if current}{@render glyph(current.id, current.label, HEADER_LOGO_PX)}{:else}<Bot size={HEADER_LOGO_PX} />{/if}
            {#if store.state === AiState.Busy}<WorkingDot />{:else}<span class="dot {status.dot}" title={status.label} data-testid="ai-state" aria-label={status.label}></span>{/if}
          </span>
          {#if chevron}<ChevronDown size={HEADER_CHEVRON_PX} />{/if}
        {/snippet}
        {#if !switchable}
          <div class="agent-trigger static model-chip" data-testid="ai-agent">{@render picked(false)}</div>
        {:else}
        <Popover.Root bind:open={menu}>
          <RailTip label={`${current?.label ?? 'Agent'} · change provider`} side="bottom">
            <Popover.Trigger class="agent-trigger model-chip" data-testid="ai-agent" data-switchable="" aria-label="Change provider">
              {@render picked(true)}
            </Popover.Trigger>
          </RailTip>
          <Popover.Portal>
            <Popover.Content class="agent-menu" align="start" side="top" sideOffset={6} collisionPadding={8} data-testid="ai-agent-menu">
              {#each offered as agent (agent.id)}
                <button type="button" class="agent-option" data-testid="ai-agent-option" data-agent={agent.id} onclick={() => use(agent)}>
                  {@render glyph(agent.id, agent.label, PICKER_LOGO_PX)}
                  <span class="agent-name">{agent.label}</span>
                  {#if agent.id === FEEGA_AGENT}<span class="credits" data-testid="ai-credits">{creditsLineOf(ai.credits).text}</span>{/if}
                  {#if agent.id === store.agent}<Check size={12} />{/if}
                  <span class="dot {agent.id === store.agent ? status.dot : 'green'}"></span>
                </button>
                {#if agent.id === FEEGA_AGENT && ai.credits && creditsLineOf(ai.credits).buy}
                  <button type="button" class="agent-option buy" data-testid="ai-buy-credits" onclick={() => openOffer(creditsOffer?.url ?? '')}>{creditsOffer?.label}</button>
                {/if}
              {/each}
              {#if !available.length}<p class="menu-note">No coding agent found on this computer.</p>{/if}
              {#if missing.length}
                <p class="menu-label">Not installed ({missing.length})</p>
                {#each missing as agent (agent.id)}
                  <div class="agent-option off" data-testid="ai-agent-missing">
                    {@render glyph(agent.id, agent.label, PICKER_LOGO_PX)}
                    <span class="agent-name">{agent.label}</span>
                    <code class="install" title={agent.install}>Install</code>
                  </div>
                {/each}
              {/if}
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
        {/if}
        {#if chipParts.length}
          <Popover.Root open={chipOpen} onOpenChange={(open) => ((chipOpen = open), (chipSheet = model ? Sheet.Models : Sheet.Effort))}>
            <Popover.Trigger class="model-chip" data-testid="ai-model-chip" aria-label="Model and reasoning">
              {#each chipParts as part (part.text)}{#if part.maker}{@render makerMark(part.maker)}{/if}<span class:muted={part.muted}>{part.text}</span>{/each}
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content class="agent-menu sheet" align="start" side="top" sideOffset={6} collisionPadding={8} data-testid="ai-model-menu">
                {#if chipSheet === Sheet.Models && model}
                  <p class="sheet-title">Select a model</p>
                  {#each groupsOf(highlighted.shown) as group (group.label ?? '')}
                    {#if group.label}<p class="maker-title" data-testid="ai-model-maker">{@render makerMark(group.label)}<span>{group.label}</span></p>{/if}
                    <div class="group">
                      {#each group.values as value (value.id)}
                        <button type="button" class="row stacked" data-testid="ai-config-option" data-category={model.category} data-value={value.id} onclick={() => setConfig(model.id, value.id)}>
                          <span class="stack"><span class="name">{value.name}{#if value.zeroRetention}<span class="zdr" title={ZERO_RETENTION_TITLE}>ZDR</span>{/if}{#if value.fresh}<span class="zdr">{NEW_TAG}</span>{/if}</span>{#if value.description}<span class="hint">{value.description}</span>{/if}</span>
                          <span class="grow"></span>
                          {#if value.credits !== undefined}<span class="value">{creditsOf(value.credits)}</span>{/if}
                          <span class="tick">{#if value.id === model.current}<Check size={14} />{/if}</span>
                        </button>
                      {/each}
                    </div>
                  {/each}
                  {#if highlighted.more.length}
                  <div class="group">
                      <button type="button" class="row" data-testid="ai-more-models" aria-expanded={moreModels} onclick={() => (moreModels = !moreModels)}>
                        <span class="grow">More models</span><ChevronRight size={12} />
                      </button>
                    {#if moreModels}
                      {#each highlighted.more as value (value.id)}
                        <button type="button" class="row stacked" data-testid="ai-config-option" data-category={model.category} data-value={value.id} onclick={() => setConfig(model.id, value.id)}>
                          <span class="stack"><span class="name">{value.name}{#if value.zeroRetention}<span class="zdr" title={ZERO_RETENTION_TITLE}>ZDR</span>{/if}{#if value.fresh}<span class="zdr">{NEW_TAG}</span>{/if}</span>{#if value.description}<span class="hint">{value.description}</span>{/if}</span>
                          <span class="grow"></span>
                          {#if value.credits !== undefined}<span class="value">{creditsOf(value.credits)}</span>{/if}
                          <span class="tick">{#if value.id === model.current}<Check size={14} />{/if}</span>
                        </button>
                      {/each}
                    {/if}
                  </div>
                  {/if}
                  {#if effort}
                    <div class="group">
                      <button type="button" class="row" data-testid="ai-effort-row" onclick={() => (chipSheet = Sheet.Effort)}>
                        <span class="grow">{effort.name}</span><span class="value">{valueName(effort)}</span><ChevronRight size={12} />
                      </button>
                    </div>
                  {/if}
                {:else if effort}
                  {@render back(effort.name, model ? () => (chipSheet = Sheet.Models) : null)}
                  <div class="group">
                    {#each effort.values as value (value.id)}
                      <button type="button" class="row stacked" data-testid="ai-config-option" data-category={effort.category} data-value={value.id} onclick={() => setConfig(effort.id, value.id)}>
                        <span class="stack"><span class="name">{value.name}{#if value.zeroRetention}<span class="zdr" title={ZERO_RETENTION_TITLE}>ZDR</span>{/if}</span>{#if value.description}<span class="hint">{value.description}</span>{/if}</span>
                        <span class="grow"></span>
                        {#if value.id === effort.current}<Check size={14} />{/if}
                      </button>
                    {/each}
                  </div>
                {/if}
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        {/if}
      </div>
    {/snippet}
    {#snippet stop()}
        <button type="button" class="round" aria-label="Stop" data-testid="ai-cancel" onclick={() => tohost({ kind: ToHost.AiCancel })}><Square size={10} fill="currentColor" /></button>
    {/snippet}
    {#snippet sending()}
        <button type="button" class="round primary" aria-label={busy ? 'Queue message' : 'Send'} data-testid="ai-send" disabled={!sendable} onclick={send}><ArrowUp size={14} /></button>
    {/snippet}
    {#snippet submit()}
        {#if busy}{@render stop()}{/if}
        {#if !busy || sendable}{@render sending()}{/if}
    {/snippet}
    {#snippet voiced()}
        {@const end = composerEnd({ busy, filled: DICTATING.has(dictation.state) ? filledBefore : holds(), sendable, mic: dictation.state !== DictationState.Unavailable })}
        <MicButton bind:text {tohost} />
        {#if end.stop}{@render stop()}{/if}
        {#if end.send}{@render sending()}{/if}
    {/snippet}
    {#if phone}
      <div class="phone-row" class:wrapped={wrapped || (column && Boolean(chip || files.length || pictures.length || pasted.items.length))} data-testid="phone-composer" data-state={store.state}>
        {#if column && (chip || previews.attached.length || files.length || pictures.length || pasted.items.length)}<div class="attached">{@render attached()}</div>{/if}
        <PillFace open={more} label={PHONE_ADD_LABEL} draws={flatMenu ? PillDraw.Plus : PillDraw.Mark} onpress={() => (home?.face ? home.face() : (more = !more))} voice={side ? undefined : voiceTalk}>{#if !side}<VoiceRing level={voiceTalk.view.level} active={talking} intro={voiceTalk.view.intro} oncontinue={voiceTalk.continueIntro} />{/if}{#if !flatMenu}<span class="badge" aria-hidden="true"><Plus size={10} strokeWidth={3} /></span>{/if}{#if upgradeLine?.action === LineAction.Switch}<span class="upgrade-dot" data-testid="ai-upgrade-dot" aria-hidden="true"></span>{/if}</PillFace>
        {#if !side && voiceTalk.view.notice}
          <p class="voice-note" data-testid="voice-notice">{voiceTalk.view.notice}{#if voiceTalk.view.state === VoiceTalkState.NeedsModel}<button type="button" data-testid="voice-install" onclick={voiceTalk.installModel}>download it</button>{/if}</p>
        {/if}
        {@render field()}
        {#if flatMenu}{@render voiced()}{:else}{@render submit()}{/if}
      </div>
      {#if more && addSheet}
        {@render addSheet(addRows)}
      {:else if more && feegoMenu}
        <div class="fm-anchor">
        <div class="fmenu" role="menu" data-testid="feego-menu" bind:this={menuEl}>
          <MenuRows groups={menuGroups} bind:page={rowPage} onclose={() => undefined} />
        </div>
        </div>
      {:else if more}
        <div class="phone-more" data-testid="ai-more-tray">
          <button type="button" class="more-row" data-testid="ai-add-image" disabled={imageRow.disabled} onclick={() => ((more = false), chooseImages())}><ImageIcon size={18} />{PHONE_ADD_PICTURE}</button>
          <div class="more-row"><Mic size={18} /><span class="grow">{PHONE_SPEAK}</span><MicButton bind:text {tohost} /></div>
          <button type="button" class="more-row" data-testid="ai-history-row" onclick={() => ((more = false), (chatsOpen = true))}><History size={18} />History</button>
          <p class="more-row where" data-testid="ai-where">{place}{#if placeBranch} · {placeBranch}{/if}{#if model} · {valueName(model)}{/if}</p>
          <details class="more-advanced" data-testid="ai-advanced"><summary><SlidersHorizontal size={18} />{PHONE_ADVANCED}</summary>{@render toolRow()}</details>
        </div>
      {/if}
    {:else}
    {@render field()}
    <div class="send">
      {@render toolRow()}
      <div class="end">
        <MicButton bind:text {tohost} />
        {@render submit()}
      </div>
    </div>
    {/if}
  </div>
  {#if showShortcuts}
    <div class="agent-shortcuts" data-testid="ai-agent-shortcuts">
      {#each shortcuts as shortcut, at (shortcut.id)}
        {#if at > 0}<span class="sep" aria-hidden="true">•</span>{/if}
        <button type="button" data-shortcut={shortcut.id} title={shortcut.value ?? ''} aria-label={shortcutLabel(shortcut)} aria-haspopup="menu" aria-expanded={more && rowPage === shortcut.id} onclick={() => toggleShortcut(shortcut.id)}>{shortcut.value}</button>
      {/each}
    </div>
  {/if}
  </div>
  <ChatFooter {place} branch={placeBranch} enterable={run !== null} worktree={worktreeOf(run)} onstop={() => run && host({ kind: ToHost.AgentRunReject, id: run.id })} model={!showShortcuts && model ? valueName(model) : null} usage={store.usage} compact={chatCompact} onenter={() => run && host({ kind: ToHost.AgentRunEnter, id: run.id })} />
  </Tooltip.Provider>
</div>

{#if zoomed}
  <ChatViewer card={zoomed.cards[zoomed.index]} images={zoomed.cards} index={zoomed.index} onstep={stepZoom} onclose={() => (zoomed = null)} testid="chat-viewer" backdropTestid="ai-zoom" backdropLabel="Close the image" />
{/if}

{#if reading}
  {#if 'sent' in reading}
    <PastedDialog text={reading.sent} editable={false} onsave={() => undefined} onput={() => undefined} onclose={() => (reading = null)} />
  {:else}
    {@const at = reading.at}
    <PastedDialog text={pasted.items[at].text} editable onsave={(edited: string) => pasted.edit(at, edited)} onput={() => (text = [text, pasted.put(at)].filter(Boolean).join('\n\n'))} onclose={() => (reading = null)} />
  {/if}
{/if}

{#if importOpen}
  <ImportDialog agent={store.agent} {tohost} onclose={() => (importOpen = false)} />
{/if}

{#snippet makerMark(maker: string)}
  {@const logo = MAKER_LOGOS[maker]}
  {#if logo}<svg class="maker-mark" viewBox={logo.viewBox} width="12" height="12" fill="currentColor" aria-hidden="true"><path d={logo.path} /></svg>{/if}
{/snippet}

{#snippet back(title: string, onback: (() => void) | null)}
  <div class="sheet-head">
    {#if onback}<button type="button" class="back" aria-label="Back" data-testid="ai-back" onclick={onback}><ChevronLeft size={14} /></button>{/if}
    <p class="sheet-title">{title}</p>
  </div>
{/snippet}

<style>
  .voice-note {
    position: absolute;
    left: 0;
    bottom: calc(100% + 6px);
    margin: 0;
    font-size: 12px;
    color: var(--ui-muted);
  }

  .voice-note button {
    margin-left: 6px;
    font: inherit;
    color: var(--ui-accent);
    background: none;
    border: 0;
    cursor: pointer;
  }

  :global(.tabs:has([data-testid='ai-panel'])) {
    display: flex;
    flex-direction: column;
    min-height: 100%;
  }

  :global([role='tabpanel']:not([hidden]):has(> [data-testid='ai-panel'])) {
    display: flex;
    flex: 1;
    flex-direction: column;
  }

  .ai {
    position: relative;
    isolation: isolate;
    flex: 1;
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
    --chat-pad: max(clamp(16px, 6cqw, 56px), calc((100cqw - 820px) / 2));
    container-type: inline-size;
    padding: 0 0 8px;
    font-size: var(--ui-text-sm);
    color: var(--ui-text);
  }

  .history-view {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .history-bar {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .history-bar .chat-search {
    flex: 1;
    min-width: 0;
  }

  .back,
  .new-chat {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex: none;
    height: var(--ui-hit, 28px);
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .back:hover,
  .new-chat:hover {
    background: var(--ui-hover);
    color: var(--ui-text);
  }

  .history-list {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }

  .chat-search {
    width: 100%;
    box-sizing: border-box;
    height: var(--ui-hit, 28px);
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
  }

  .agent-title {
    font-weight: 600;
    min-width: 0;
    margin-left: 6px;
  }

  :global([data-new-project]) .agent-role {
    display: none;
  }

  .agent-role {
    max-width: 120px;
    margin-left: 6px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--ui-text-2);
    font-weight: 400;
  }

  @container (max-width: 280px) {
    .agent-role {
      display: none;
    }
  }

  .spacer {
    flex: 1;
  }

  .provider-logo {
    position: relative;
    display: inline-flex;
  }

  .provider-logo .dot {
    position: absolute;
    right: -3px;
    bottom: -3px;
  }

  header {
    position: absolute;
    z-index: 2;
    top: 0;
    left: 0;
    right: 0;
    display: grid;
    grid-template-columns: minmax(min-content, 1fr) minmax(0, auto) minmax(min-content, 1fr);
    align-items: center;
    gap: 6px;
    box-sizing: border-box;
    height: var(--rail-top, 40px);
    padding: 0 12px;
    pointer-events: none;
  }

  .head-start,
  .head-end {
    display: flex;
    align-items: center;
    gap: 6px;
    pointer-events: none;
  }

  .head-end {
    justify-content: flex-end;
  }

  .head-start > :global(*),
  .head-end > :global(*) {
    pointer-events: auto;
  }

  header::before {
    content: '';
    position: absolute;
    z-index: -1;
    top: 0;
    left: 0;
    right: 0;
    height: calc(var(--rail-top, 40px) + var(--header-fade, 16px));
    background: linear-gradient(to bottom, var(--ui-panel) var(--rail-top, 40px), transparent);
    opacity: 0;
    pointer-events: none;
  }

  .ai[data-under-header] header::before {
    opacity: 1;
  }

  header > :global(*) {
    pointer-events: auto;
  }

  header > .spacer {
    pointer-events: none;
  }

  header :global(.float) {
    border-radius: var(--ui-radius-full);
    background: color-mix(in srgb, var(--ui-panel) 94%, transparent);
    -webkit-backdrop-filter: blur(16px);
    backdrop-filter: blur(16px);
  }

  header :global(.float:hover:not(.static)),
  header :global(.float[data-state='open']),
  header :global(.float.on) {
    background: color-mix(in srgb, var(--ui-input-hover) 78%, var(--ui-panel));
  }

  header :global(.icon.float),
  header :global(.agent-trigger.float) {
    width: 28px;
    height: 28px;
    padding: 0;
    justify-content: center;
  }

  :global(.agent-chip) {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    max-width: 100%;
    height: 28px;
    padding: 0 10px 0 4px;
    border: 0;
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }

  :global(.agent-chip.static) {
    cursor: default;
  }

  :global(.agent-chip:focus-visible) {
    outline: 1px solid var(--ui-accent);
  }

  header :global(.agent-title) {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .chat-row {
    display: flex;
    align-items: center;
    border-radius: var(--ui-radius-sm);
  }

  .chat-row:hover,
  .chat-row.current {
    background: var(--ui-input-hover);
  }

  .chat-open:disabled,
  .fm-chat-open:disabled {
    cursor: default;
  }

  .chat-open:disabled > :global(:not(.open-mark)),
  .fm-chat-open:disabled > :global(:not(.open-mark)) {
    opacity: 0.35;
  }

  .chat-open {
    display: flex;
    flex: 1;
    min-width: 0;
    align-items: center;
    gap: 8px;
    height: var(--ui-hit);
    padding: 0 8px;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .chat-title {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .mention {
    display: flex;
    flex-direction: column;
    margin: 0 0 4px;
    padding: 4px;
    list-style: none;
    border-radius: var(--ui-radius-md);
    background: var(--ui-panel);
  }

  .mention button {
    display: flex;
    gap: 8px;
    width: 100%;
    padding: 4px 8px;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .mention-label {
    opacity: 0.6;
  }

  .chat-model {
    flex: none;
    max-width: 40%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .chat-ago {
    flex: none;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .chat-action {
    display: none;
    place-items: center;
    width: 22px;
    height: var(--ui-hit);
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-3);
    cursor: pointer;
  }

  .chat-row:hover .chat-action {
    display: grid;
  }

  .chat-action:hover {
    color: var(--ui-text);
  }

  .rename {
    flex: 1;
    height: var(--ui-hit);
    margin: 0 4px;
    padding: 0 6px;
    border: 1px solid var(--ui-accent);
    border-radius: var(--ui-radius-sm);
    outline: 0;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
  }

  :global(.agent-trigger) {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: var(--ui-hit);
    padding: 0 6px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }

  :global(.agent-trigger.static) {
    cursor: default;
  }

  :global(.agent-trigger:hover:not(.static)),
  :global(.agent-trigger[data-state='open']) {
    background: var(--ui-input-hover);
  }

  :global(.agent-trigger:focus-visible) {
    outline: 1px solid var(--ui-accent);
  }

  :global(.agent-menu) {
    z-index: var(--ui-z-popover);
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 220px;
    max-width: 280px;
    padding: 4px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 12px 32px rgb(0 0 0 / 0.28);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  .agent-option {
    display: flex;
    align-items: center;
    gap: 8px;
    height: var(--ui-hit);
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  button.agent-option:hover {
    background: var(--ui-input-hover);
  }

  .agent-option.off {
    opacity: 0.55;
    cursor: default;
  }

  .agent-name {
    flex: 1;
    text-align: left;
    white-space: nowrap;
  }

  .install {
    font-family: inherit;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .credits {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .agent-option.buy {
    padding-left: 27px;
    color: var(--ui-accent, var(--ui-text));
  }

  .credits {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .agent-option.buy {
    padding-left: 27px;
    color: var(--ui-accent, var(--ui-text));
  }

  .menu-label,
  .menu-note {
    margin: 4px 8px 2px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .glyph {
    flex: none;
  }

  .initial {
    display: inline-grid;
    place-items: center;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-weight: 600;
  }

  .dot {
    width: 6px;
    height: 6px;
    border-radius: var(--ui-radius-full);
    flex: none;
  }

  .grey {
    background: #8e8e93;
  }

  .amber {
    background: #ff9f0a;
  }

  .green {
    background: #30d158;
  }

  .empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding: 32px 8px 16px;
    color: var(--ui-text-2);
    text-align: center;
  }

  .connect {
    padding: 6px 12px;
    border: 1px solid transparent;
    border-radius: var(--ui-radius-md);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font: inherit;
    cursor: pointer;
  }

  .empty p {
    margin: 0;
  }

  .empty .empty-title {
    color: var(--ui-text);
    font-size: var(--ui-text-lg, 15px);
    font-weight: 600;
  }

  .empty-mark {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .suggestions {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 4px;
    width: 100%;
    margin-top: 8px;
  }

  .suggestion {
    padding: 6px 10px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-md);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .suggestion:hover {
    border-color: var(--ui-field-border-hover);
    background: var(--ui-input-hover);
    color: var(--ui-text);
  }

  .note,
  .install {
    margin: 0;
  }

  .note {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .ai > :global(:not(.thread, .chat-glow, header, aside)) {
    margin-inline: var(--chat-pad);
  }

  .thread {
    flex: 1;
    min-height: 0;
    padding: calc(var(--rail-top, 40px) + var(--header-fade, 16px)) calc(var(--chat-pad) - var(--chat-sbw, 0px)) 0 var(--chat-pad);
    scrollbar-gutter: stable;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: var(--chat-gap);
  }

  .user {
    align-self: flex-end;
    display: flex;
    flex-direction: column;
    gap: 4px;
    max-width: 90%;
    min-width: 0;
    background: var(--ui-input);
    border-radius: var(--ui-radius-md);
    padding: 8px 12px;
    font-size: var(--chat-text);
    line-height: var(--chat-line);
  }

  .user.queued {
    position: relative;
    background: transparent;
    border: 1px dashed var(--ui-border, color-mix(in srgb, currentColor 25%, transparent));
    color: var(--ui-text-muted, inherit);
    padding-right: 40px;
  }

  .queued-label {
    font-size: 11px;
    letter-spacing: 0.02em;
    opacity: 0.7;
  }

  .queued-tools {
    position: absolute;
    top: 6px;
    right: 6px;
    display: flex;
    gap: 2px;
  }

  .queued-tools button {
    display: grid;
    place-items: center;
    width: 18px;
    height: 18px;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    cursor: pointer;
    border-radius: var(--ui-radius-sm, 4px);
  }

  .queued-edit {
    width: 100%;
    resize: none;
    font: inherit;
    color: inherit;
    background: var(--ui-input);
    border: 0;
    outline: none;
    border-radius: var(--ui-radius-sm, 4px);
    padding: 4px 6px;
  }

  .connects {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .user p,
  .error {
    margin: 0;
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }

  .error.failure {
    color: #ff453a;
  }

  .error.info {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--ui-text);
  }

  .retry {
    align-self: flex-start;
    padding: 4px 10px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .limit-pause {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    color: var(--ui-text);
    font-size: var(--ui-text-xs);
  }

  .limit-pause .retry {
    align-self: center;
  }

  .retry:hover {
    background: var(--ui-hover);
  }

  .retry:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .reply {
    min-width: 0;
  }

  .agent {
    min-width: 0;
    font-size: var(--chat-text);
    line-height: var(--chat-line);
    overflow-wrap: anywhere;
  }

  .agent :global(p),
  .agent :global(ul),
  .agent :global(ol),
  .agent :global(blockquote),
  .agent :global(h3),
  .agent :global(h4),
  .agent :global(h5),
  .agent :global(h6),
  .agent :global(.table-wrap),
  .agent :global(.code) {
    margin: 0 0 var(--chat-gap);
  }

  .agent :global(li) {
    margin: 0 0 var(--chat-gap-item);
  }

  .agent :global(:last-child) {
    margin-bottom: 0;
  }

  .agent :global(h3),
  .agent :global(h4),
  .agent :global(h5),
  .agent :global(h6) {
    font-size: var(--chat-text-lg);
    font-weight: 600;
    line-height: 1.35;
  }

  .agent :global(ul),
  .agent :global(ol) {
    padding-left: 1.25em;
  }

  .agent :global(a) {
    color: var(--ui-accent);
  }

  .agent :global(blockquote) {
    padding-left: 10px;
    color: var(--ui-text-2);
  }

  .agent :global(hr) {
    margin: var(--chat-gap) 0;
    border: 0;
    border-top: 1px solid var(--ui-divider);
  }

  .agent :global(.table-wrap) {
    overflow-x: auto;
  }

  .agent :global(table) {
    border-collapse: collapse;
    font-size: var(--chat-text-aux);
  }

  .agent :global(th),
  .agent :global(td) {
    padding: 3px 8px;
    border: 1px solid var(--ui-divider);
    overflow-wrap: normal;
    text-align: left;
    vertical-align: top;
  }

  .agent :global(th) {
    color: var(--ui-text-2);
    font-weight: 500;
    white-space: nowrap;
  }

  .agent :global(pre) {
    background: var(--ui-input);
    border-radius: var(--ui-radius-sm);
    padding: 8px;
    overflow-x: auto;
    margin: 0;
  }

  .agent :global(code) {
    font-family: var(--ui-mono, ui-monospace, monospace);
    font-size: var(--chat-text-code);
    overflow-wrap: anywhere;
  }

  .agent :global(p code),
  .agent :global(li code) {
    padding: 1px 4px;
    border-radius: var(--ui-radius-xs);
    background: var(--ui-input);
  }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    max-width: 100%;
    align-self: flex-start;
    height: 20px;
    padding: 0 6px;
    border-radius: var(--ui-radius-sm);
    background: color-mix(in srgb, var(--ui-accent) 15%, transparent);
    color: var(--ui-accent);
    font-size: var(--ui-text-xs);
  }

  .shots {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .file {
    display: none;
  }

  .refusals {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .chip-name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .drop {
    position: absolute;
    inset: 0;
    z-index: 2;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    border: 1px dashed var(--ui-accent);
    border-radius: var(--ui-radius-md);
    background: color-mix(in srgb, var(--ui-accent) 12%, var(--ui-input));
    color: var(--ui-accent);
    font-size: var(--ui-text-xs);
    pointer-events: none;
  }

  .drop-hint {
    color: var(--ui-text-2);
  }

  .shots.pasted {
    flex-direction: column;
    align-items: flex-start;
    min-width: 0;
    max-width: 100%;
  }

  .shots.pasted .chip,
  .user > .chip {
    box-sizing: border-box;
  }

  .paste-meta {
    flex: none;
    color: color-mix(in srgb, var(--ui-accent) 70%, transparent);
  }

  .undo-paste {
    all: unset;
    align-self: flex-start;
    color: var(--ui-accent);
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .chip[role='button'] {
    cursor: pointer;
  }

  .refusal {
    margin: 0;
    color: var(--ui-orange);
    font-size: var(--ui-text-xs);
  }

  .refusal.pending {
    color: var(--ui-muted);
  }

  .refusal.failed {
    color: var(--ui-red);
  }


  .sent-images {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .sent-shot {
    position: relative;
    display: inline-flex;
  }

  .sent-dl {
    position: absolute;
    top: 2px;
    right: 2px;
  }

  .sent-image {
    all: unset;
    display: inline-flex;
    height: 56px;
    border-radius: var(--ui-radius-sm);
    overflow: hidden;
    cursor: zoom-in;
  }

  .sent-image-missing {
    font-size: 11px;
    opacity: 0.6;
  }

  .sent-image.pending {
    width: 84px;
    background: var(--ui-input-hover);
    cursor: default;
  }

  .sent-image img {
    height: 100%;
    width: auto;
    max-width: 120px;
    object-fit: cover;
  }

  .shot {
    position: relative;
    display: inline-flex;
    height: 44px;
    border-radius: var(--ui-radius-sm);
    overflow: hidden;
    background: var(--ui-input);
  }

  .shot-open {
    all: unset;
    display: flex;
    height: 100%;
    cursor: zoom-in;
  }

  .shot-dl {
    position: absolute;
    top: 2px;
    left: 2px;
  }

  .still-thumb {
    height: 28px;
    width: auto;
    border-radius: var(--ui-radius-xs);
  }

  .shot img {
    height: 100%;
    width: auto;
    max-width: 96px;
    object-fit: cover;
  }

  .shot .remove {
    all: unset;
    position: absolute;
    top: 2px;
    right: 2px;
    display: grid;
    place-items: center;
    width: 14px;
    height: 14px;
    border-radius: var(--ui-radius-xs);
    background: color-mix(in srgb, var(--ui-bg) 80%, transparent);
    color: var(--ui-text);
    cursor: pointer;
  }

  .chip-name {
    color: var(--ui-accent);
    white-space: nowrap;
  }

  .chip-place {
    overflow: hidden;
    color: color-mix(in srgb, var(--ui-accent) 70%, transparent);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .chip button {
    all: unset;
    display: grid;
    place-items: center;
    width: 14px;
    height: 14px;
    border-radius: var(--ui-radius-xs);
    color: var(--ui-accent);
    cursor: pointer;
  }

  .chip button:hover {
    background: color-mix(in srgb, var(--ui-accent) 25%, transparent);
  }

  .tool {
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
  }

  .tool summary {
    display: flex;
    align-items: center;
    gap: 6px;
    height: var(--ui-hit);
    padding: 0 8px;
    color: var(--ui-text-2);
    cursor: pointer;
    list-style: none;
  }

  .tool summary::-webkit-details-marker {
    display: none;
  }

  .tool.flat summary {
    cursor: default;
    pointer-events: none;
  }

  .tool.flat :global(.tool-caret) {
    display: none;
  }

  .changed {
    display: flex;
    flex-direction: column;
    gap: 6px;
    align-items: flex-start;
  }

  .changed-chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 8px;
    border: 0;
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .changed-chip[aria-expanded='true'] :global(.changed-caret) {
    transform: rotate(90deg);
  }

  .status {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    padding: 4px 0;
    color: var(--ui-text-3);
    font-size: var(--chat-text-aux);
    line-height: var(--chat-line);
  }

  .agent :global(.file-chip),
  .user :global(.link-chip),
  .agent :global(.link-chip) {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    max-width: 100%;
    padding: 0 6px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: color-mix(in srgb, var(--ui-accent) 14%, transparent);
    color: var(--ui-accent-text, color-mix(in srgb, var(--ui-accent) 70%, var(--ui-text)));
    font: inherit;
    font-family: var(--ui-mono, ui-monospace, monospace);
    font-size: var(--chat-text-aux);
    line-height: var(--chat-line);
    vertical-align: baseline;
    cursor: pointer;
  }

  .agent :global(.path-chip) {
    display: inline-block;
    max-width: 100%;
    overflow: hidden;
    padding: 0 8px;
    border-radius: 13px;
    background: color-mix(in srgb, var(--ui-text) 9%, transparent);
    text-overflow: ellipsis;
    white-space: nowrap;
    vertical-align: bottom;
  }

  .agent :global(.file-chip:hover),
  .user :global(.link-chip:hover),
  .agent :global(.link-chip:hover) {
    background: color-mix(in srgb, var(--ui-accent) 24%, transparent);
  }

  .agent :global(.file-chip:focus-visible),
  .user :global(.link-chip:focus-visible),
  .agent :global(.link-chip:focus-visible) {
    outline: 1px solid var(--ui-accent);
  }

  .agent :global(.file-chip .file-icon),
  .user :global(.link-chip .file-icon),
  .agent :global(.link-chip .file-icon) {
    flex: none;
  }

  .agent :global(.file-chip .name),
  .user :global(.link-chip .name),
  .agent :global(.link-chip .name) {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .agent :global(.file-chip .dir),
  .agent :global(.link-chip .dir) {
    opacity: 0.6;
  }

  .agent :global(.file-chip .lines),
  .agent :global(.link-chip .lines) {
    flex: none;
    margin-left: -3px;
    opacity: 0.8;
  }

  .tool-title {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .tool-status {
    display: grid;
    place-items: center;
    width: 14px;
    flex: none;
  }

  .tool[data-status='done'] .tool-status {
    color: #30d158;
  }

  .tool[data-status='failed'] .tool-status {
    color: #ff453a;
  }

  .tool :global(.tool-caret) {
    flex: none;
    transition: transform var(--ui-dur-fast);
  }

  .tool[open] :global(.tool-caret) {
    transform: rotate(90deg);
  }

  .tool .diff {
    margin: 0 8px 8px;
  }

  .spin {
    display: grid;
    animation: turn 1s linear infinite;
  }

  @keyframes turn {
    to {
      transform: rotate(360deg);
    }
  }

  .permission {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px;
    border: 1px solid var(--ui-accent);
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
    box-sizing: border-box;
    min-width: 0;
  }

  .permission-head {
    display: flex;
    align-items: center;
    gap: 6px;
    font-weight: 600;
  }

  .permission-head :global(svg) {
    flex: none;
    color: var(--ui-accent);
  }

  .diff {
    font-family: var(--ui-mono, ui-monospace, monospace);
    font-size: var(--ui-text-xs);
    border-radius: var(--ui-radius-sm);
    overflow: hidden;
    max-height: 160px;
    overflow-y: auto;
    background: var(--ui-panel);
    padding: 4px 0;
  }

  .path {
    color: var(--ui-text-3);
    padding: 0 8px 2px;
  }

  .line {
    white-space: pre-wrap;
    padding: 0 8px;
  }

  .line.added {
    background: color-mix(in srgb, #2ea043 25%, transparent);
  }

  .line.removed {
    background: color-mix(in srgb, #f85149 25%, transparent);
  }

  .plan {
    margin: 0;
    padding-left: 16px;
  }

  .plan li[data-status='completed'] {
    color: var(--ui-text-3);
    text-decoration: line-through;
  }

  .choices {
    display: flex;
    gap: 6px;
    justify-content: flex-end;
  }

  .choices button {
    height: var(--ui-hit);
    padding: 0 12px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }

  .choices button:hover {
    background: var(--ui-input-hover);
  }

  .choices button.allow {
    border-color: transparent;
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  .thinking {
    display: flex;
    gap: 4px;
    padding: 4px 0;
  }

  .thinking span {
    width: 5px;
    height: 5px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-text-3);
    animation: pulse 1.2s ease-in-out infinite;
  }

  .thinking span:nth-child(2) {
    animation-delay: 0.15s;
  }

  .thinking span:nth-child(3) {
    animation-delay: 0.3s;
  }

  @keyframes pulse {
    0%,
    80%,
    100% {
      opacity: 0.25;
    }
    40% {
      opacity: 1;
    }
  }

  .dock {
    position: sticky;
    bottom: 8px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .place-anchor {
    position: absolute;
    bottom: calc(100% + 8px);
    left: 0;
    z-index: 2;
  }

  .composer {
    --landing-orange: #ff5100;
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
  }

  .block {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 6px 8px;
    border-radius: var(--ui-radius-sm);
    background: color-mix(in srgb, var(--ui-orange) 14%, transparent);
    color: var(--ui-orange);
    font-size: var(--ui-text-xs);
  }

  .block p {
    margin: 0;
  }

  .block.low {
    background: color-mix(in srgb, var(--ui-accent) 14%, transparent);
    color: var(--ui-text);
  }

  .buy-credits {
    align-self: flex-start;
    padding: 3px 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-orange);
    color: var(--ui-bg, #fff);
    font: inherit;
    cursor: pointer;
  }

  .install-row {
    display: flex;
    align-items: baseline;
    gap: 6px;
    color: var(--ui-text-2);
  }

  .install-row code {
    user-select: all;
    overflow-wrap: anywhere;
  }

  textarea {
    width: 100%;
    box-sizing: border-box;
    padding: 0;
    border: 0;
    outline: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--chat-text);
    line-height: var(--chat-line);
    min-height: 1.5em;
    resize: none;
  }

  textarea::placeholder {
    color: var(--ui-text-3);
  }

  .send {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .end {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .tools {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  :global(.model-chip) {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: var(--ui-hit);
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input-hover);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    white-space: nowrap;
    cursor: pointer;
  }

  .upgrade-dot {
    position: absolute;
    top: 2px;
    right: 2px;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--ui-orange);
  }

  .upgrade {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    padding: 0 4px 6px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .upgrade-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .upgrade button {
    display: inline-flex;
    align-items: center;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    cursor: pointer;
  }

  .upgrade button:hover {
    color: var(--ui-text);
  }

  :global(.model-chip .muted) {
    color: var(--ui-text-3);
  }

  :global(.agent-menu.sheet) {
    gap: 8px;
    width: 280px;
    max-width: calc(100vw - 24px);
    padding: 8px;
    border-radius: var(--ui-radius-lg);
  }

  .sheet-title {
    margin: 0;
    padding: 2px 4px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    text-align: center;
  }

  .row .name {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .zdr {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .tick {
    display: grid;
    place-items: center;
    flex: none;
    width: 14px;
  }

  .maker-mark {
    flex: none;
  }

  .maker-title {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 4px 0 -2px;
    padding: 0 12px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    text-align: left;
  }

  .sheet-head {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .sheet-head .sheet-title {
    flex: 1;
    padding-right: 24px;
  }

  .sheet-head .back {
    display: grid;
    place-items: center;
    width: var(--ui-hit);
    height: var(--ui-hit);
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .group {
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-input);
  }

  .row {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 36px;
    padding: 6px 12px;
    border: 0;
    border-top: 1px solid var(--ui-divider);
    background: none;
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .row:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .row:first-child {
    border-top: 0;
  }

  .row:hover {
    background: var(--ui-input-hover);
  }

  .row .grow {
    flex: 1;
  }

  .row .value {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .row.danger .stack > span:first-child {
    color: #ff9f0a;
  }

  .agent-option.stacked {
    align-items: flex-start;
    height: auto;
    padding: 6px 8px;
  }

  .stack {
    display: flex;
    flex-direction: column;
    gap: 2px;
    text-align: left;
  }

  .hint {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .check {
    display: grid;
    place-items: center;
    width: 12px;
    height: 16px;
    flex: none;
  }

  .agent-option.danger .stack > span:first-child {
    color: #ff9f0a;
  }

  :global(.round) {
    display: grid;
    place-items: center;
    width: var(--ui-hit);
    height: var(--ui-hit);
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input-hover);
    color: var(--ui-text);
    cursor: pointer;
  }

  :global(.round.primary) {
    background: var(--landing-orange);
    color: var(--ui-accent-ink);
  }

  :global(.round:disabled) {
    opacity: 0.4;
    cursor: default;
  }

  .thought {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .gate-button {
    padding: 8px 16px;
    border: 0;
    border-radius: 999px;
    background: var(--ui-accent);
    color: #fff;
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }
</style>
