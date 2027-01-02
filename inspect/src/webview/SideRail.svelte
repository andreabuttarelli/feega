<script lang="ts">
  import type { Snippet } from 'svelte';
  import Archive from '@lucide/svelte/icons/archive';
  import Blocks from '@lucide/svelte/icons/blocks';
  import Check from '@lucide/svelte/icons/check';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import CircleUser from '@lucide/svelte/icons/circle-user-round';
  import Columns2 from '@lucide/svelte/icons/columns-2';
  import Download from '@lucide/svelte/icons/download';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import Folder from '@lucide/svelte/icons/folder';
  import LogIn from '@lucide/svelte/icons/log-in';
  import ListFilter from '@lucide/svelte/icons/list-filter';
  import LogOut from '@lucide/svelte/icons/log-out';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Plus from '@lucide/svelte/icons/plus';
  import PictureInPicture2 from '@lucide/svelte/icons/picture-in-picture-2';
  import Search from '@lucide/svelte/icons/search';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import UserPlus from '@lucide/svelte/icons/user-plus';
  import Users from '@lucide/svelte/icons/users';
  import X from '@lucide/svelte/icons/x';
  import { Tooltip } from 'bits-ui';
  import FeegoMark from './FeegoMark.svelte';
  import MenuRows from './MenuRows.svelte';
  import { RowKind, type MenuGroup } from './menu-rows';
  import { RailEntry, isMenuKey } from './rail-menu';
  import { Life } from './glance';
  import PersonFace from './PersonFace.svelte';
  import PhonePanel from './PhonePanel.svelte';
  import { LogoPlace } from './logo-menu';
  import RailTip from './RailTip.svelte';
  import { ringName, type UsageRing } from './usage-view';
  import ProjectDropdown from './ProjectDropdown.svelte';
  import ImportDialog from './ImportDialog.svelte';
  import { bridge, desk } from './desk-state.svelte';
  import { toHost } from './host';
  import { chatDock } from './float-bar.svelte';
  import { PanelMode, PanelSide, open as openPanel, openBeside, setMode } from './chat-panels';
  import { chatPanels } from './chat-panels-state.svelte';
  import { openChats } from './open-chats.svelte';
  import { SceneListMode, SceneRowKind, sceneRows, titleOf, type GroupSceneRow, type SceneRow } from './scene-rows';
  import { ChatSide } from '../view-places';
  import { type Pairing } from './rail-phone';
  import { AccountState, ToHost } from '../messages';
  import { agoOf } from './ai-view';
  import { machineNameOf } from '../host/awake/machine-name';
  import type { AllChat } from '../host/chats/all-chats';
  import { chatLook } from './chat-look';
  import { RAIL_DEFAULT_PX, RAIL_MIN_PX, RAIL_STEP_PX, clampRail, railMax } from './rail-width';
  import { ChatState, DeskAct, ringArc, type MenuProject } from './project-menu';
  import { FILTER_NAME_MAX, cleanName, emptyFilter, filterLabelOf, filterOn, inFilter, nameOk, waitTip, waitingOutside, type NamedSelection, type ProjectFilterState } from './project-filter';

  type Props = {
    open?: boolean;
    width?: number;
    onsave?: (px: number) => void;
    ondrag?: (on: boolean) => void;
    projects: MenuProject[];
    chats?: AllChat[];
    currentChat?: string | null;
    currentProject?: string;
    account: string | null;
    team: string | null;
    ring?: UsageRing | null;
    usageOpen?: boolean;
    onact: (act: DeskAct, key?: string, chat?: string) => void;
    filter?: ProjectFilterState;
    selections?: NamedSelection[];
    local?: boolean;
    ontoast?: (text: string, action?: { label: string; run: () => void } | null) => void;
    onnewchat?: () => void;
    onusage?: () => void;
    waiting: boolean;
    onsignin: () => void;
    oncancel: () => void;
    onsignout: () => void;
    oninvite: (() => void) | null;
    onconnect: (() => void) | null;
    pairing: Pairing | null;
    onpair: () => void;
    logo: Snippet<[LogoPlace]>;
  };

  const PAGE_ROWS = 60;
  const FACE_ROWS = 6;
  const FACE_PX = 28;
  const MENU_W = 180;
  const MENU_H = 230;
  const CALM = '(prefers-reduced-motion: reduce)';

  let { open = $bindable(false), width = $bindable(RAIL_DEFAULT_PX), onsave = () => undefined, ondrag = () => undefined, projects = [], chats, currentChat = null, currentProject = '', account, team, ring = null, usageOpen = false, onact, filter, selections = [], local = false, ontoast, onnewchat = () => undefined, onusage, waiting, onsignin, oncancel, onsignout, oninvite, onconnect, pairing, onpair, logo }: Props = $props();

  let adding = $state(false);
  let face = $state(false);
  let filterOpen = $state(false);
  let phonePanel = $state<PhonePanel>();
  let archivedOnly = $state(false);
  let localProject = $state('');
  let query = $state('');
  let limit = $state(PAGE_ROWS);
  let searchElsewhere = $state(false);
  let searching = $state(false);
  let searchField = $state<HTMLInputElement>();
  let draggingRail = $state(false);
  let viewportW = $state(globalThis.innerWidth);
  let picked = $state<{ project: string; chat: string } | null>(null);
  let shownProject = currentProject;
  let shownChat = currentChat;
  let calm = $state(false);
  let hovered = $state<string | null>(null);
  let focused = $state<string | null>(null);
  let menu = $state.raw<{ chat: AllChat; members: AllChat[]; x: number; y: number } | null>(null);
  let picking = $state<string | null>(null);
  let menuEl = $state<HTMLElement>();
  let renaming = $state<string | null>(null);
  let railStart = { x: 0, width: RAIL_DEFAULT_PX };
  let renameField = $state<HTMLInputElement>();
  let draft = $state('');
  let filterMenu = $state<HTMLElement | null>(null);
  let savingSelection = $state(false);
  let renamingSelection = $state<string | null>(null);
  let selectionField = $state<HTMLInputElement>();
  let selectionDraft = $state('');
  let importing = $state(false);
  let openScene = $state<string[]>([]);

  const active = $derived(calm || globalThis.matchMedia?.(CALM).matches ? null : (hovered ?? focused));
  const stateChats = $derived(desk.state?.chats ?? []);
  const list = $derived([...(chats ?? stateChats)].sort((a, b) => b.updatedAt - a.updatedAt));
  const currentKey = $derived(projects.find((project) => project.current)?.key ?? currentProject);
  const chatKey = (chat: AllChat): string => `${chat.project}:${chat.chat}`;

  $effect(() => {
    const project = currentKey;
    const chat = currentChat;
    if (project === shownProject && chat === shownChat) {
      return;
    }
    shownProject = project;
    shownChat = chat;
    picked = null;
  });

  $effect(() => {
    const mark = picked;
    if (!mark) {
      return;
    }
    if (list.some((chat) => chat.project === mark.project && chat.chat === mark.chat)) {
      return;
    }
    picked = null;
  });
  const archivedOf = (chat: AllChat): boolean => chat.archived === true;
  const liveOf = (chat: AllChat): boolean => !archivedOf(chat) || chat.state === ChatState.Working;
  const shownFilter = $derived(filter ?? emptyFilter());
  const localNames = $derived([...new Set(list.filter(liveOf).map((chat) => chat.projectName).filter((name) => name !== ''))]);
  const inSelection = (chat: AllChat): boolean => (local ? localProject === '' || chat.projectName === localProject : inFilter(shownFilter, chat.project));
  const searchText = (chat: AllChat): string => `${chat.title} ${chat.last ?? ''} ${chat.projectName} ${chat.agent} ${metaOf(chat)}`.toLowerCase();
  const baseOf = (chat: AllChat): boolean => (archivedOnly ? archivedOf(chat) : liveOf(chat));
  const needleNow = $derived(query.trim().toLowerCase());
  const matchesNow = (chat: AllChat): boolean => !needleNow || searchText(chat).includes(needleNow);
  const inside = $derived(list.filter((chat) => baseOf(chat) && inSelection(chat) && matchesNow(chat)));
  const elsewhere = $derived(!local && needleNow ? list.filter((chat) => baseOf(chat) && !inFilter(shownFilter, chat.project) && matchesNow(chat)) : []);
  const showOther = $derived(needleNow !== '' && inside.length === 0 && elsewhere.length > 0);
  const filtered = $derived(showOther && searchElsewhere ? list.filter((chat) => baseOf(chat) && matchesNow(chat)) : inside);
  const sceneInput = $derived({
    scene: openChats.scene(),
    currentChat,
    currentProject: currentKey,
    mode: needleNow !== '' || archivedOnly ? SceneListMode.Singles : SceneListMode.Grouped
  });
  const grouped = $derived(sceneRows(filtered, sceneInput));
  const rows = $derived(grouped.slice(0, limit));
  const more = $derived(grouped.length - rows.length);
  const recent = $derived((local ? list.filter(liveOf) : list.filter((chat) => liveOf(chat) && inFilter(shownFilter, chat.project))).slice(0, FACE_ROWS));
  const recentRows = $derived(sceneRows(recent, sceneInput));
  const filterLabel = $derived(local ? (archivedOnly ? 'archived' : localProject || 'all projects') : filterLabelOf(shownFilter, projects));
  const waitingCount = $derived(local ? 0 : waitingOutside(shownFilter, list));
  const waitMessage = $derived(waitTip(waitingCount));
  const accountState = $derived(waiting ? AccountState.Waiting : account ? AccountState.SignedIn : AccountState.SignedOut);
  const importAgent = $derived(list.find((chat) => current(chat))?.agent ?? null);
  const shownWidth = $derived(clampRail(width, viewportW));
  const filterActive = $derived(local ? archivedOnly || localProject !== '' : filterOn(shownFilter));
  const filterTitle = $derived(filterActive ? `Filter: ${filterLabel}` : 'Filter chats');
  const filterTip = $derived(waitingCount > 0 ? `${filterTitle}, ${waitMessage}` : filterTitle);

  $effect(() => {
    query;
    shownFilter.keys;
    shownFilter.folders;
    shownFilter.name;
    archivedOnly;
    localProject;
    limit = PAGE_ROWS;
    searchElsewhere = false;
  });

  $effect(() => {
    const media = globalThis.matchMedia?.(CALM);
    if (!media) {
      return;
    }
    calm = media.matches;
    const heard = (event: MediaQueryListEvent) => (calm = event.matches);
    media.addEventListener?.('change', heard);

    return () => {
      media.removeEventListener?.('change', heard);
    };
  });

  const add = () => (bridge?.foldersOnly ? onact(DeskAct.PickFolder) : (adding = !adding));

  function shortcut(event: KeyboardEvent) {
    if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 'o') {
      event.preventDefault();
      add();
    }
  }

  const hoverOn = (key: string) => (hovered = key);
  const hoverOff = (key: string) => {
    if (hovered === key) {
      hovered = null;
    }
  };
  const focusOn = (key: string) => (focused = key);
  const focusOff = (key: string) => {
    if (focused === key) {
      focused = null;
    }
  };
  const inView = (chat: AllChat): boolean => chat.project === currentKey;
  function showMenu(chat: AllChat, members: AllChat[], x: number, y: number) {
    picking = null;
    menu = { chat, members, x, y };
    queueMicrotask(() => menuEl?.querySelector<HTMLElement>('.fm-row')?.focus());
  }

  function openMenu(event: MouseEvent, chat: AllChat, members: AllChat[] = [chat]) {
    event.preventDefault();
    event.stopPropagation();
    const x = Math.min(event.clientX, (globalThis.innerWidth || MENU_W) - MENU_W);
    const y = Math.min(event.clientY, (globalThis.innerHeight || MENU_H) - MENU_H);
    showMenu(chat, members, Math.max(0, x), Math.max(0, y));
  }

  function openUnder(event: Event, chat: AllChat, members: AllChat[] = [chat]) {
    event.preventDefault();
    event.stopPropagation();
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const x = Math.max(8, rect.right - MENU_W);
    const y = Math.max(8, Math.min(rect.bottom + 4, (globalThis.innerHeight || MENU_H) - MENU_H));
    showMenu(chat, members, x, y);
  }

  function menuKeys(event: KeyboardEvent, chat: AllChat, members: AllChat[] = [chat]) {
    if (isMenuKey(event)) {
      openUnder(event, chat, members);
    }
  }

  function addChat(chat: AllChat) {
    menu = null;
    onact(DeskAct.AddChat, chat.project, chat.chat);
  }

  function beginRename(chat: AllChat) {
    menu = null;
    if (grouped.some((row) => row.kind === SceneRowKind.Scene && row.chats.includes(chat)) && !sceneOpen(chat.project)) {
      toggleScene(chat.project);
    }
    renaming = chatKey(chat);
    draft = chat.title;
  }

  function renameKey(event: KeyboardEvent) {
    if (event.key === 'Enter') {
      event.preventDefault();
      commitRename();
      return;
    }
    if (event.key === 'Escape') {
      event.stopPropagation();
      renaming = null;
    }
  }

  function commitRename() {
    if (!renaming) {
      return;
    }
    const key = renaming;
    const chat = list.find((one) => chatKey(one) === key);
    renaming = null;
    const title = draft.trim();
    if (!chat || !title || title === chat.title) {
      return;
    }
    toHost({ kind: ToHost.AiRename, chat: chat.chat, title });
  }

  function removeChat(chat: AllChat) {
    menu = null;
    toHost({ kind: ToHost.AiDelete, chat: chat.chat });
  }

  const entryRuns: Record<RailEntry, (chat: AllChat) => void> = {
    [RailEntry.Rename]: beginRename,
    [RailEntry.Archive]: (chat) => toggleArchive(chat),
    [RailEntry.Delete]: removeChat
  };

  function choose(entry: RailEntry) {
    const { chat, members } = menu!;
    if (members.length > 1) {
      picking = entry;
      return;
    }
    entryRuns[entry](chat);
  }

  const pickRows = (entry: RailEntry, members: AllChat[]): MenuGroup[] => [
    [{ id: entry, kind: RowKind.Page, label: entry, groups: [members.map((chat) => ({ id: chat.chat, kind: RowKind.Action, label: titleOf(chat), face: chatLook(chat), run: () => entryRuns[entry](chat) }))] }]
  ];

  const rowKeys = (): HTMLElement[] => [...(filterMenu?.querySelectorAll<HTMLElement>('[data-filter-row]') ?? [])];

  function filterKeys(event: KeyboardEvent) {
    if (event.target instanceof HTMLInputElement) {
      return;
    }
    const rows = rowKeys();
    if (rows.length === 0) {
      return;
    }
    const at = rows.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? rows.length - 1 : (at < 0 ? (step > 0 ? 0 : rows.length - 1) : (at + step + rows.length) % rows.length);
      rows[next]?.focus();
    }
  }

  function rowPick(event: KeyboardEvent, run: () => void) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      run();
    }
  }

  function pickAll() {
    onact(DeskAct.FilterAll);
    filterOpen = false;
  }

  function pickProject(key: string) {
    onact(DeskAct.FilterOnly, key);
    filterOpen = false;
  }

  function toggleProject(key: string) {
    onact(DeskAct.FilterToggle, key);
  }

  function projectClick(event: MouseEvent, key: string) {
    if (event.metaKey || event.ctrlKey) {
      toggleProject(key);
      return;
    }
    pickProject(key);
  }

  function projectChecked(key: string): boolean {
    return !filterOn(shownFilter) || shownFilter.keys.includes(key);
  }

  function pickNamed(name: string) {
    onact(DeskAct.FilterNamed, name);
    filterOpen = false;
  }

  function beginSelectionSave() {
    renamingSelection = null;
    savingSelection = true;
    selectionDraft = '';
  }

  function beginSelectionRename(name: string) {
    savingSelection = false;
    renamingSelection = name;
    selectionDraft = name;
  }

  function selectionKey(event: KeyboardEvent) {
    if (event.key === 'Enter') {
      event.preventDefault();
      commitSelection();
      return;
    }
    if (event.key === 'Escape') {
      event.stopPropagation();
      savingSelection = false;
      renamingSelection = null;
    }
  }

  function commitSelection() {
    if (savingSelection) {
      const name = cleanName(selectionDraft);
      savingSelection = false;
      if (!name || !nameOk(selections, name)) {
        return;
      }
      onact(DeskAct.FilterSave, name);
      return;
    }
    if (!renamingSelection) {
      return;
    }
    const old = renamingSelection;
    const name = cleanName(selectionDraft);
    renamingSelection = null;
    if (!name || name === old || !nameOk(selections, name, old)) {
      return;
    }
    onact(DeskAct.FilterRename, old, name);
  }

  function removeSelection(selection: NamedSelection) {
    onact(DeskAct.FilterDelete, selection.name);
    ontoast?.(`Deleted ${selection.name}`, { label: 'Undo', run: () => onact(DeskAct.FilterRestore, selection.name, JSON.stringify(selection.folders)) });
  }

  function openAtSide(chat: AllChat) {
    menu = null;
    if (openChats.bring(chat.chat, currentChat)) {
      return;
    }
    const side = chatDock.side === ChatSide.Left ? PanelSide.Left : PanelSide.Right;
    chatPanels.set(openBeside(chatPanels.layout, chat.chat, side));
  }

  function openFloating(chat: AllChat) {
    menu = null;
    if (openChats.bring(chat.chat, currentChat)) {
      return;
    }
    const opened = openPanel(chatPanels.layout, chat.chat);
    const key = opened.panels.find((one) => one.chat === chat.chat)!.key;
    chatPanels.set(setMode(opened, key, PanelMode.Overlay));
  }

  const sceneKey = (project: string): string => `scene:${project}`;
  const rowKey = (row: SceneRow<AllChat>): string => (row.kind === SceneRowKind.Chat ? chatKey(row.chat) : sceneKey(row.project));
  const sceneOpen = (project: string): boolean => openScene.includes(project);
  const sceneOn = (row: GroupSceneRow<AllChat>): boolean => current(row.lead);
  const sceneLabel = (row: GroupSceneRow<AllChat>): string => `${row.title}, ${metaOf(row.lead)}`;

  function toggleScene(project: string) {
    openScene = sceneOpen(project) ? openScene.filter((key) => key !== project) : [...openScene, project];
  }

  function sceneKeydown(event: KeyboardEvent, project: string) {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      if (!sceneOpen(project)) {
        openScene = [...openScene, project];
      }
      return;
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      if (sceneOpen(project)) {
        openScene = openScene.filter((key) => key !== project);
      }
    }
  }

  function pickScene(row: GroupSceneRow<AllChat>) {
    pick(row.lead);
  }

  function dropScene(chat: AllChat) {
    if (renaming === chatKey(chat)) {
      renaming = null;
    }
    openChats.drop(chat.chat);
  }

  function toggleArchive(chat: AllChat) {
    menu = null;
    toHost({ kind: ToHost.AiArchive, chat: chat.chat, archived: !archivedOf(chat) });
  }

  function openImport() {
    menu = null;
    importing = true;
  }

  function openSearch() {
    filterOpen = false;
    searching = true;
  }

  function closeSearch() {
    searching = false;
    query = '';
  }

  function searchKey(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      closeSearch();
    }
  }

  function searchBlur() {
    if (query.trim() === '') {
      closeSearch();
    }
  }

  function railDragStart(event: PointerEvent) {
    if (!open) {
      return;
    }
    event.preventDefault();
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    railStart = { x: event.clientX, width: shownWidth };
    draggingRail = true;
    ondrag(true);
  }

  function railDragMove(event: PointerEvent) {
    if (!draggingRail) {
      return;
    }
    width = clampRail(railStart.width + event.clientX - railStart.x, globalThis.innerWidth);
  }

  function railDragEnd(event?: PointerEvent) {
    if (!draggingRail) {
      return;
    }
    draggingRail = false;
    ondrag(false);
    const handle = event?.currentTarget as HTMLElement | null;
    const id = event?.pointerId;
    if (handle && id !== undefined && handle.hasPointerCapture?.(id)) {
      handle.releasePointerCapture(id);
    }
    width = clampRail(width, globalThis.innerWidth);
    onsave(width);
  }

  const RAIL_KEYS: Record<string, number> = { ArrowLeft: -RAIL_STEP_PX, ArrowRight: RAIL_STEP_PX, ArrowUp: -RAIL_STEP_PX, ArrowDown: RAIL_STEP_PX };

  function resizeRail(px: number) {
    width = clampRail(px, globalThis.innerWidth);
    onsave(width);
  }

  function railKey(event: KeyboardEvent) {
    const step = RAIL_KEYS[event.key];
    if (!step) {
      return;
    }
    event.preventDefault();
    resizeRail(shownWidth + step);
  }

  function resetRail() {
    resizeRail(RAIL_DEFAULT_PX);
  }

  function pick(chat: AllChat) {
    if (inView(chat) && openChats.bring(chat.chat, currentChat)) {
      return;
    }
    picked = { project: chat.project, chat: chat.chat };
    onact(DeskAct.Switch, chat.project, chat.chat);
  }

  function current(chat: AllChat): boolean {
    if (picked) {
      return picked.chat === chat.chat && picked.project === chat.project;
    }

    return chat.chat === currentChat && (!currentKey || chat.project === currentKey);
  }

  function metaOf(chat: AllChat): string {
    if (!chat.projectName) {
      return 'no project';
    }

    const platform = desk.state?.platform ?? '';

    return `${chat.projectName}, ${machineNameOf(platform)}`;
  }

  $effect(() => {
    if (renaming) {
      renameField?.focus();
    }
  });

  $effect(() => {
    if (searching) {
      queueMicrotask(() => searchField?.focus());
    }
  });

  $effect(() => {
    if (!open) {
      searching = false;
      query = '';
    }
  });

  $effect(() => {
    if (savingSelection || renamingSelection) {
      selectionField?.focus();
    }
  });

  $effect(() => {
    if (!filterOpen) {
      savingSelection = false;
      renamingSelection = null;
      return;
    }
    queueMicrotask(() => rowKeys()[0]?.focus());
  });

  function closePop() {
    face = false;
    filterOpen = false;
    savingSelection = false;
    renamingSelection = null;
    menu = null;
  }

  function outside(event: PointerEvent) {
    const target = event.target as HTMLElement;
    face && !target.closest('[data-testid=face-panel], [data-testid=rail-account]') && (face = false);
    filterOpen && !target.closest('[data-testid=rail-filter], [data-testid=rail-filter-menu]') && (filterOpen = false);
    menu && !target.closest('[data-testid=rail-chat-menu], [data-testid=rail-chat-more]') && (menu = null);
  }
</script>

<svelte:window bind:innerWidth={viewportW} onpointerdown={outside} onpointerup={() => railDragEnd()} onpointercancel={() => railDragEnd()} onkeydown={(event) => {
  if (event.key === 'Escape') {
    closePop();
    adding = false;
  }
  shortcut(event);
}} />

{#snippet usageButton()}
  {#if ring}
    <RailTip label={ringName(ring)}>
      <button type="button" class="me" aria-label={ringName(ring)} aria-haspopup="dialog" aria-expanded={usageOpen} data-testid="rail-usage" data-tone={ring.tone} onclick={() => onusage?.()}>
        <svg class="ring" viewBox="0 0 20 20" fill="none" stroke-width="2.6" aria-hidden="true"><circle cx="10" cy="10" r="7.5" stroke="#262626" /><circle class="fill" cx="10" cy="10" r="7.5" pathLength="100" stroke-dasharray={ringArc(ring.percent)} transform="rotate(-90 10 10)" stroke-linecap="round" /></svg>
      </button>
    </RailTip>
  {/if}
{/snippet}

{#snippet sceneFaces(row: GroupSceneRow<AllChat>, key: string)}
  {@const count = row.chats.length}
  {@const layout = count === 2 ? 2 : count === 3 ? 3 : 4}
  {@const size = layout === 2 ? 13 : layout === 3 ? 12 : 13}
  <span class="scene-faces" data-testid="rail-scene-faces" data-count={count} data-layout={layout} style:--cell="{FACE_PX}px">
    {#each row.faces as chat (chatKey(chat))}
      <span class="scene-face"><FeegoMark {size} look={chatLook(chat)} life={active === key ? Life.Alive : Life.Still} /></span>
    {/each}
    {#if row.extra > 0}
      <span class="scene-more" data-testid="rail-scene-more">+{row.extra}</span>
    {/if}
  </span>
{/snippet}

<Tooltip.Provider delayDuration={400}>
  <nav class="rail" class:open class:dragging={draggingRail} aria-label="Chats" data-testid="side-rail" style:width={open ? `${shownWidth}px` : undefined}>
    <div class="drag-top" aria-hidden="true"></div>
    <div class="inner">
      {#if open}
        <div class="rail-head">
          <div class="logo" data-testid="rail-logo"><RailTip label="Feega menu">{@render logo(LogoPlace.Rail)}</RailTip></div>
          <div class="rail-tools">
            {#if searching}
              <label class="search-box"><Search size={16} /><input bind:this={searchField} type="search" placeholder="search chats" aria-label="Search chats" bind:value={query} data-testid="rail-search" onblur={searchBlur} onkeydown={searchKey} /></label>
            {:else}
              <RailTip label="Search chats"><button type="button" class="rail-icon" aria-label="Search chats" onclick={openSearch}><Search size={16} /></button></RailTip>
              <RailTip label={filterTip}><button type="button" class="rail-icon" class:on={filterActive} aria-label={filterTip} aria-expanded={filterOpen} data-testid="rail-filter" onclick={() => (filterOpen = !filterOpen)}><ListFilter size={16} />{#if waitingCount > 0}<span class="ind waiting filter-wait" role="img" aria-label={waitMessage} data-testid="rail-filter-wait"></span>{/if}</button></RailTip>
              <RailTip label="Import conversation"><button type="button" class="rail-icon" aria-label="Import conversation" data-testid="rail-import" onclick={openImport}><Download size={16} /></button></RailTip>
              <RailTip label="New chat"><button type="button" class="rail-icon new" aria-label="New chat" data-testid="rail-new-chat" onclick={onnewchat}><Plus size={16} /></button></RailTip>
            {/if}
          </div>
        </div>
        {#if filterOpen}
          <div class="fmenu filter-menu" role="menu" data-testid="rail-filter-menu" bind:this={filterMenu} onkeydown={filterKeys}>
              {#if local}
                <button type="button" class="fm-row filter-row" role="menuitem" data-filter-row data-testid="rail-filter-option" data-kind="all" aria-checked={!archivedOnly && localProject === ''} onclick={() => ((localProject = ''), (archivedOnly = false), (filterOpen = false))}><span class="fm-name">all projects</span></button>
                {#each localNames as name (name)}
                  <button type="button" class="fm-row filter-row" role="menuitem" data-filter-row data-testid="rail-filter-option" data-kind="project" data-name={name} aria-checked={!archivedOnly && localProject === name} onclick={() => ((localProject = name), (archivedOnly = false), (filterOpen = false))}><span class="fm-name">{name}</span></button>
                {/each}
                <button type="button" class="fm-row filter-row" role="menuitem" data-filter-row data-testid="rail-filter-option" data-kind="archived" aria-checked={archivedOnly} onclick={() => ((localProject = ''), (archivedOnly = true), (filterOpen = false))}><span class="fm-name">archived</span></button>
              {:else}
                <button type="button" class="fm-row filter-row" role="menuitem" data-filter-row data-testid="rail-filter-option" data-kind="all" aria-checked={!filterOn(shownFilter)} onclick={pickAll}>
                  <span class="fm-check">{#if !filterOn(shownFilter)}<Check size={13} />{/if}</span><span class="fm-name">all projects</span>
                </button>
                {#each projects as project (project.key)}
                  {@const checked = projectChecked(project.key)}
                  <div class="fm-row filter-row" role="menuitem" tabindex="0" data-filter-row data-testid="rail-filter-option" data-kind="project" data-project={project.key} aria-checked={checked} onclick={(event) => projectClick(event, project.key)} onkeydown={(event) => rowPick(event, () => (event.metaKey || event.ctrlKey ? toggleProject(project.key) : pickProject(project.key)))}>
                    <button type="button" class="fm-check" role="checkbox" aria-checked={checked} aria-label={`Toggle ${project.name}`} data-testid="rail-filter-check" onclick={(event) => (event.stopPropagation(), toggleProject(project.key))} onkeydown={(event) => event.stopPropagation()}><span>{#if checked}<Check size={13} />{/if}</span></button>
                    {#if project.icon}<img class="fm-fav" src={project.icon} alt="" />{:else}<span class="fm-fav fallback">{(project.name[0] ?? '?').toUpperCase()}</span>{/if}
                    <span class="fm-name">{project.name}</span>
                  </div>
                {/each}
                {#if filterOn(shownFilter) && shownFilter.keys.length > 1}
                  {#if savingSelection}
                    <div class="fm-row filter-row editing"><span class="fm-check"></span><input class="rename-input" bind:this={selectionField} bind:value={selectionDraft} maxlength={FILTER_NAME_MAX} aria-label="Selection name" data-testid="rail-filter-save-input" onblur={commitSelection} onkeydown={selectionKey} /></div>
                  {:else}
                    <div class="fm-row filter-row" role="menuitem" tabindex="0" data-filter-row data-testid="rail-filter-save" onclick={beginSelectionSave} onkeydown={(event) => rowPick(event, beginSelectionSave)}><span class="fm-check"></span><span class="fm-name">save as…</span></div>
                  {/if}
                {/if}
                {#if selections.length > 0}<div class="fm-sep" aria-hidden="true"></div>{/if}
                {#each selections as selection (selection.name)}
                  {#if renamingSelection === selection.name}
                    <div class="fm-row filter-row editing"><span class="fm-check"></span><input class="rename-input" bind:this={selectionField} bind:value={selectionDraft} maxlength={FILTER_NAME_MAX} aria-label="Selection name" data-testid="rail-filter-rename-input" onblur={commitSelection} onkeydown={selectionKey} /></div>
                  {:else}
                    <div class="fm-row filter-row" role="menuitem" tabindex="0" data-filter-row data-testid="rail-filter-option" data-kind="named" data-name={selection.name} aria-checked={shownFilter.name === selection.name} onclick={() => pickNamed(selection.name)} onkeydown={(event) => rowPick(event, () => pickNamed(selection.name))}>
                      <span class="fm-check">{#if shownFilter.name === selection.name}<Check size={13} />{/if}</span>
                      <span class="fm-name">{selection.name}</span>
                      <button type="button" class="filter-act" aria-label={`Rename ${selection.name}`} data-testid="rail-filter-rename" onclick={(event) => (event.stopPropagation(), beginSelectionRename(selection.name))} onkeydown={(event) => event.stopPropagation()}><Pencil size={12} /></button>
                      <button type="button" class="filter-act" aria-label={`Delete ${selection.name}`} data-testid="rail-filter-delete" onclick={(event) => (event.stopPropagation(), removeSelection(selection))} onkeydown={(event) => event.stopPropagation()}><Trash2 size={12} /></button>
                    </div>
                  {/if}
                {/each}
                <button type="button" class="fm-row filter-row" role="menuitem" data-filter-row data-testid="rail-filter-option" data-kind="archived" aria-checked={archivedOnly} onclick={() => ((archivedOnly = !archivedOnly), (filterOpen = false))}>
                  <span class="fm-check">{#if archivedOnly}<Check size={13} />{/if}</span><span class="fm-name">archived</span>
                </button>
              {/if}
            </div>
        {/if}
        <div class="chat-list" data-testid="rail-chats">
          {#each rows as row (rowKey(row))}
            {#if row.kind === SceneRowKind.Chat}
              {@const chat = row.chat}
              {@const key = chatKey(chat)}
              {@const here = inView(chat)}
              {#if renaming === key}
                <div class="chat-row editing">
                  <input class="rename-input" bind:this={renameField} bind:value={draft} aria-label="Chat name" data-testid="rail-chat-rename-input" onblur={commitRename} onkeydown={renameKey} />
                </div>
              {:else}
                <div class="chat-row" class:has-actions={here}>
                  <button type="button" class="chat-item" class:current={current(chat)} aria-current={current(chat) ? 'true' : 'false'} aria-label={`${titleOf(chat)}, ${metaOf(chat)}`} data-testid="rail-chat" data-chat={chat.chat} data-project={chat.project} onpointerenter={() => hoverOn(key)} onpointerleave={() => hoverOff(key)} onfocus={() => focusOn(key)} onblur={() => focusOff(key)} onfocusin={() => focusOn(key)} onfocusout={() => focusOff(key)} oncontextmenu={(event) => openMenu(event, chat)} onkeydown={(event) => menuKeys(event, chat)} onclick={() => pick(chat)}>
                    <FeegoMark size={FACE_PX} look={chatLook(chat)} life={active === key ? Life.Alive : Life.Still} />
                    <span class="chat-text"><span class="chat-title">{titleOf(chat)}</span><span class="chat-meta">{metaOf(chat)}</span></span>
                    <span class="chat-side">
                      {#if chat.state === ChatState.Working}<span class="ind working" role="img" aria-label="Working" data-testid="chat-dot" data-state={chat.state}></span>
                      {:else if chat.state === ChatState.Waiting}<span class="ind waiting" role="img" aria-label="Waiting for you" data-testid="chat-dot" data-state={chat.state}></span>
                      {:else}<span class="chat-time">{agoOf(Date.now(), chat.updatedAt)}</span>{/if}
                    </span>
                  </button>
                  {#if here}
                    <span class="chat-acts">
                      <button type="button" class="chat-act" aria-label="Open beside" title="Open beside" data-testid="rail-chat-row-beside" onclick={() => openAtSide(chat)}><Columns2 size={14} /></button>
                      <button type="button" class="chat-act" aria-label="Float over the page" title="Float over the page" data-testid="rail-chat-row-float" onclick={() => openFloating(chat)}><PictureInPicture2 size={14} /></button>
                      <button type="button" class="chat-more" aria-label="Chat actions" data-testid="rail-chat-more" onclick={(event) => openUnder(event, chat)}>…</button>
                    </span>
                  {/if}
                </div>
              {/if}
            {:else}
              {@const key = sceneKey(row.project)}
              {@const expanded = sceneOpen(row.project)}
              <div class="chat-row scene-row" role="group" onkeydown={(event) => sceneKeydown(event, row.project)} onpointerenter={() => hoverOn(key)} onpointerleave={() => hoverOff(key)} onfocusin={() => focusOn(key)} onfocusout={() => focusOff(key)}>
                <div class="scene-head" class:expanded>
                  <button type="button" class="chat-item scene-item" class:current={sceneOn(row)} aria-current={sceneOn(row) ? 'true' : 'false'} aria-label={sceneLabel(row)} title={row.title} data-testid="rail-scene" data-project={row.project} onkeydown={(event) => (sceneKeydown(event, row.project), menuKeys(event, row.lead, row.chats))} oncontextmenu={(event) => openMenu(event, row.lead, row.chats)} onclick={() => pickScene(row)}>
                    {@render sceneFaces(row, key)}
                    <span class="chat-text"><span class="chat-title">{row.title}</span><span class="chat-meta">{metaOf(row.lead)}</span></span>
                    <span class="chat-side">
                      {#if row.state === ChatState.Waiting}<span class="ind waiting" role="img" aria-label="Waiting for you" data-testid="chat-dot" data-state={row.state}></span>
                      {:else if row.state === ChatState.Working}<span class="ind working" role="img" aria-label="Working" data-testid="chat-dot" data-state={row.state}></span>
                      {:else}<span class="chat-time">{agoOf(Date.now(), row.updatedAt)}</span>{/if}
                    </span>
                  </button>
                  <button type="button" class="scene-toggle" aria-label={expanded ? 'Hide chats' : 'Show chats'} aria-expanded={expanded} data-testid="rail-scene-toggle" onkeydown={(event) => sceneKeydown(event, row.project)} onclick={(event) => (event.stopPropagation(), toggleScene(row.project))}><ChevronRight size={14} /></button>
                </div>
                {#if expanded}
                  <div class="scene-members" data-testid="rail-scene-chats">
                    {#each row.chats as chat (chatKey(chat))}
                      {@const memberKey = chatKey(chat)}
                      {#if renaming === memberKey}
                        <div class="scene-member editing">
                          <input class="rename-input" bind:this={renameField} bind:value={draft} aria-label="Chat name" data-testid="rail-chat-rename-input" onblur={commitRename} onkeydown={renameKey} />
                        </div>
                      {:else}
                        <div class="scene-member" data-testid="rail-scene-chat" data-chat={chat.chat} data-project={chat.project}>
                          <button type="button" class="scene-member-main" aria-label={`Focus ${titleOf(chat)}`} onclick={() => pick(chat)}>
                            <FeegoMark size={16} look={chatLook(chat)} life={Life.Still} /><span class="scene-member-title">{titleOf(chat)}</span>
                            {#if chat.state === ChatState.Waiting}<span class="ind waiting" role="img" aria-label="Waiting for you" data-testid="chat-dot" data-state={chat.state}></span>{:else if chat.state === ChatState.Working}<span class="ind working" role="img" aria-label="Working" data-testid="chat-dot" data-state={chat.state}></span>{/if}
                          </button>
                          <button type="button" class="scene-member-act" aria-label={`Rename ${titleOf(chat)}`} title="Rename" data-testid="rail-scene-rename" onclick={(event) => (event.stopPropagation(), beginRename(chat))}><Pencil size={12} /></button>
                          {#if openChats.removable(chat.chat)}<button type="button" class="scene-member-act" aria-label={`Take ${titleOf(chat)} off the scene`} title="Take off the scene" data-testid="rail-scene-remove" onclick={(event) => (event.stopPropagation(), dropScene(chat))}><X size={12} /></button>{/if}
                        </div>
                      {/if}
                    {/each}
                  </div>
                {/if}
              </div>
            {/if}
          {/each}
          {#if more > 0}
            <button type="button" class="show-more" data-testid="rail-more" onclick={() => (limit += PAGE_ROWS)}>show more</button>
          {/if}
          {#if showOther && !searchElsewhere}<button type="button" class="show-more elsewhere" data-testid="rail-search-elsewhere" onclick={() => (searchElsewhere = true)}>{elsewhere.length} in other projects</button>{:else if filtered.length === 0}<p class="list-empty">no chats match</p>{/if}
        </div>
        <div class="rail-bottom">
          {#if bridge}<button type="button" class="open-project" aria-label="Open project" aria-expanded={adding} data-testid="rail-open-project" onclick={add}><Folder size={15} /><span>open project</span></button>{/if}
          <div class="rail-icons row">
            {@render usageButton()}
            {#if onconnect}<RailTip label="Connect apps"><button type="button" class="me" aria-label="Connect apps" data-testid="rail-connectors" onclick={() => (phonePanel?.close(), (face = false), onconnect())}><Blocks size={18} /></button></RailTip>{/if}
            <PhonePanel bind:this={phonePanel} {pairing} account={accountState} {onpair} {onsignin} onopen={() => ((face = false), closePop())} />
            <RailTip label={account ?? 'Sign in'}><button type="button" class="me" class:quiet={!account} aria-label="Account" data-testid="rail-account" aria-expanded={face} onclick={() => (phonePanel?.close(), (face = !face))}>{#if account}<PersonFace name={account} />{:else}<CircleUser size={20} />{/if}</button></RailTip>
          </div>
        </div>
      {:else}
        <div class="logo" data-testid="rail-logo"><RailTip label="Feega menu">{@render logo(LogoPlace.Rail)}</RailTip></div>
        <div class="face-list" data-testid="rail-chats">
          {#each recentRows as row (rowKey(row))}
            {#if row.kind === SceneRowKind.Chat}
              {@const chat = row.chat}
              {@const on = current(chat)}
              {@const key = chatKey(chat)}
              <RailTip label={`${titleOf(chat)}, ${chat.projectName || 'no project'}`}>
                <button type="button" class="face-tile" class:current={on} aria-label={`${titleOf(chat)}, ${chat.projectName || 'no project'}`} aria-pressed={on} data-testid="rail-chat" data-chat={chat.chat} data-project={chat.project} onpointerenter={() => hoverOn(key)} onpointerleave={() => hoverOff(key)} onfocus={() => focusOn(key)} onblur={() => focusOff(key)} onfocusin={() => focusOn(key)} onfocusout={() => focusOff(key)} oncontextmenu={(event) => openMenu(event, chat)} onkeydown={(event) => menuKeys(event, chat)} onclick={() => pick(chat)}>
                  <FeegoMark size={FACE_PX} look={chatLook(chat)} life={active === key ? Life.Alive : Life.Still} />
                  {#if chat.state === ChatState.Working}<span class="ind working" role="img" aria-label="Working" data-testid="chat-dot" data-state={chat.state}></span>
                  {:else if chat.state === ChatState.Waiting}<span class="ind waiting" role="img" aria-label="Waiting for you" data-testid="chat-dot" data-state={chat.state}></span>{/if}
                  {#if chat.icon}<span class="face-app"><img src={chat.icon} alt="" /></span>{/if}
                </button>
              </RailTip>
            {:else}
              {@const on = sceneOn(row)}
              {@const key = sceneKey(row.project)}
              <RailTip label={`${row.title}, ${row.lead.projectName || 'no project'}`}>
                <button type="button" class="face-tile scene-tile" class:current={on} aria-label={`${row.title}, ${row.lead.projectName || 'no project'}`} aria-pressed={on} title={row.title} data-testid="rail-scene" data-project={row.project} onpointerenter={() => hoverOn(key)} onpointerleave={() => hoverOff(key)} onfocus={() => focusOn(key)} onblur={() => focusOff(key)} onfocusin={() => focusOn(key)} onfocusout={() => focusOff(key)} oncontextmenu={(event) => openMenu(event, row.lead, row.chats)} onkeydown={(event) => menuKeys(event, row.lead, row.chats)} onclick={() => pickScene(row)}>
                  {@render sceneFaces(row, key)}
                  {#if row.state === ChatState.Waiting}<span class="ind waiting" role="img" aria-label="Waiting for you" data-testid="chat-dot" data-state={row.state}></span>
                  {:else if row.state === ChatState.Working}<span class="ind working" role="img" aria-label="Working" data-testid="chat-dot" data-state={row.state}></span>{/if}
                </button>
              </RailTip>
            {/if}
          {/each}
        </div>
        <div class="bottom">
          {@render usageButton()}
          {#if onconnect}<RailTip label="Connect apps"><button type="button" class="me" aria-label="Connect apps" data-testid="rail-connectors" onclick={() => (phonePanel?.close(), (face = false), onconnect())}><Blocks size={18} /></button></RailTip>{/if}
          <PhonePanel bind:this={phonePanel} {pairing} account={accountState} {onpair} {onsignin} onopen={() => ((face = false), closePop())} />
          <RailTip label={account ?? 'Sign in'}><button type="button" class="me" class:quiet={!account} aria-label="Account" data-testid="rail-account" aria-expanded={face} onclick={() => (phonePanel?.close(), (face = !face))}>{#if account}<PersonFace name={account} />{:else}<CircleUser size={20} />{/if}</button></RailTip>
        </div>
      {/if}
    </div>
    {#if open}<div class="edge" role="separator" tabindex="0" aria-orientation="vertical" aria-label="Resize sidebar" aria-valuenow={shownWidth} aria-valuemin={RAIL_MIN_PX} aria-valuemax={railMax(viewportW)} data-testid="rail-edge" onpointerdown={railDragStart} onpointermove={railDragMove} onpointerup={railDragEnd} onpointercancel={railDragEnd} onlostpointercapture={railDragEnd} ondblclick={resetRail} onkeydown={railKey}></div>{/if}
  </nav>
</Tooltip.Provider>

{#if menu}
  {@const chat = menu.chat}
  {@const archived = archivedOf(chat)}
  {@const many = menu.members.length > 1}
  <div class="chat-menu fmenu" role="menu" data-testid="rail-chat-menu" bind:this={menuEl} style:left="{menu.x}px" style:top="{menu.y}px" oncontextmenu={(event) => event.preventDefault()}>
    {#if picking}
      <MenuRows groups={pickRows(picking as RailEntry, menu.members)} bind:page={picking} onclose={() => (menu = null)} />
    {:else}
      <div class="fm-group">
        <button type="button" class="fm-row" role="menuitem" aria-label="Add chat" data-testid="rail-chat-add" onclick={() => addChat(chat)}><Plus size={15} /><span class="fm-name">add chat</span></button>
        {#if inView(chat)}
          <button type="button" class="fm-row" role="menuitem" aria-label="Open beside" data-testid="rail-chat-beside" onclick={() => openAtSide(chat)}><Columns2 size={15} /><span class="fm-name">open beside</span></button>
          <button type="button" class="fm-row" role="menuitem" aria-label="Rename chat" data-testid="rail-chat-rename" onclick={() => choose(RailEntry.Rename)}><Pencil size={15} /><span class="fm-name">rename</span>{#if many}<ChevronRight size={15} />{/if}</button>
          <button type="button" class="fm-row" role="menuitem" aria-label={archived ? 'Unarchive chat' : 'Archive chat'} data-testid="rail-chat-archive" onclick={() => choose(RailEntry.Archive)}><Archive size={15} /><span class="fm-name">{archived ? 'unarchive' : 'archive'}</span>{#if many}<ChevronRight size={15} />{/if}</button>
          <button type="button" class="fm-row" role="menuitem" aria-label="Delete chat" data-testid="rail-chat-delete" onclick={() => choose(RailEntry.Delete)}><Trash2 size={15} /><span class="fm-name">delete</span>{#if many}<ChevronRight size={15} />{/if}</button>
        {/if}
      </div>
    {/if}
  </div>
{/if}

{#if importing}<ImportDialog agent={importAgent} tohost={toHost} onclose={() => (importing = false)} />{/if}

{#if adding && bridge && desk.state}<ProjectDropdown desk={bridge} snapshot={desk.state} onclose={() => (adding = false)} />{/if}

{#if face}
  <div class="face-panel fmenu" role="menu" data-testid="face-panel">
    <div class="fm-group">
      {#if account}
        <div class="face-account" data-testid="face-email">
          <PersonFace name={account} />
          <span class="fm-name">{account}</span>
        </div>
        {#if team}<div class="fm-row face-meta" data-testid="face-team"><Users size={15} /><span class="fm-name">team</span><span class="fm-value">{team}</span></div>{/if}
        <div class="face-sep" aria-hidden="true"></div>
        {#if oninvite}<button type="button" class="fm-row face-action" role="menuitem" data-testid="face-invite" onclick={() => (face = false, oninvite())}><UserPlus size={15} /><span class="fm-name">invite people</span></button>{/if}
        <button type="button" class="fm-row face-action" role="menuitem" data-testid="face-signout" onclick={() => (face = false, onsignout())}><LogOut size={15} /><span class="fm-name">sign out</span></button>
      {:else if waiting}
        <div class="face-intro">
          <p class="face-note" role="status" data-testid="face-waiting">waiting for the browser</p>
        </div>
        <div class="phone-actions">
          <button type="button" class="phone-cta primary" role="menuitem" data-testid="face-signin" onclick={onsignin}><ExternalLink size={15} /><span>open the page again</span></button>
          <button type="button" class="phone-cta secondary" role="menuitem" data-testid="face-cancel" onclick={oncancel}><X size={15} /><span>cancel</span></button>
        </div>
      {:else}
        <div class="face-intro">
          <p class="face-title">Account</p>
          <p class="face-note">Feega works without it</p>
        </div>
        <div class="phone-actions">
          <button type="button" class="phone-cta primary" role="menuitem" data-testid="face-signin" onclick={onsignin}><LogIn size={15} /><span>sign in</span></button>
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .rail {
    position: relative;
    flex: none;
    width: 52px;
    height: 100%;
    overflow: hidden;
    background: var(--ui-bg, #080808);
    transition: width 180ms cubic-bezier(0.4, 0, 0.2, 1);
  }

  .rail.dragging {
    transition: none;
  }

  .edge {
    position: absolute;
    z-index: 2;
    top: 0;
    right: 0;
    bottom: 0;
    width: 8px;
    cursor: col-resize;
    touch-action: none;
    -webkit-app-region: no-drag;
  }

  .edge::after {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    width: 4px;
    background: var(--ui-accent, #1f5eff);
    opacity: 0;
    content: '';
  }

  .edge:hover::after,
  .edge:focus-visible::after,
  .rail.dragging > .edge::after {
    opacity: 1;
  }

  .edge:focus-visible {
    outline: none;
  }

  .drag-top {
    display: none;
  }

  :global(.shell.desk-pc) .drag-top {
    display: block;
    position: absolute;
    z-index: 0;
    top: 0;
    right: 0;
    left: 0;
    height: 40px;
    -webkit-app-region: drag;
  }

  :global(.shell.desk-pc) .inner {
    position: relative;
    z-index: 1;
  }

  :global(.shell.desk-pc .inner button),
  :global(.shell.desk-pc .inner input),
  :global(.shell.desk-pc .inner label),
  :global(.shell.desk-pc .face-list),
  :global(.shell.desk-pc .chat-list) {
    -webkit-app-region: no-drag;
  }

  .inner {
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 52px;
    height: 100%;
    box-sizing: border-box;
    padding: var(--logo-top) 0 12px;
    --logo-top: calc(var(--sh-gap, 8px) + (var(--sh-h32, 32px) - var(--sh-h36, 36px)) / 2);
  }

  .rail.open .inner {
    align-items: stretch;
    width: 100%;
    padding: var(--logo-top) 12px 12px;
  }

  .rail-head {
    display: flex;
    flex: none;
    align-items: center;
    gap: 2px;
    height: var(--sh-h36, 36px);
    margin-bottom: 10px;
  }

  .rail-tools {
    display: flex;
    flex: 1;
    align-items: center;
    justify-content: flex-end;
    gap: 2px;
    min-width: 0;
  }

  .logo {
    display: grid;
    flex: none;
    place-items: center;
    width: var(--sh-h36, 36px);
    height: var(--sh-h36, 36px);
    margin-bottom: 6px;
  }

  .rail.open .logo {
    justify-content: center;
    width: 34px;
    padding-left: 6px;
    margin-bottom: 0;
  }

  .face-list {
    display: flex;
    flex: 1;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 0;
    padding: 6px 0;
    overflow-y: auto;
    scrollbar-width: none;
  }

  .face-list::-webkit-scrollbar {
    display: none;
  }

  .face-tile {
    position: relative;
    display: grid;
    flex: none;
    place-items: center;
    width: 36px;
    height: 36px;
    padding: 0;
    border: 0;
    border-radius: 10px;
    background: none;
    cursor: pointer;
  }

  .face-tile:hover {
    background: #171717;
  }

  .face-tile.current {
    background: #262626;
  }

  .face-tile:focus-visible {
    outline: 1.5px solid var(--ui-accent, #1f5eff);
    outline-offset: 1px;
  }

  .face-tile .ind {
    position: absolute;
    top: -2px;
    right: -2px;
    display: grid;
    place-items: center;
    width: 14px;
    height: 14px;
    background: #080808;
  }

  .face-app {
    position: absolute;
    right: 2px;
    bottom: 1px;
    display: grid;
    place-items: center;
    width: 15px;
    height: 15px;
    overflow: hidden;
    border-radius: 5px;
    background: #0a0a0a;
  }

  .face-app img {
    width: 13px;
    height: 13px;
    object-fit: contain;
  }

  .rail-icon {
    position: relative;
    display: grid;
    flex: none;
    place-items: center;
    width: 30px;
    height: 30px;
    padding: 0;
    border: 0;
    border-radius: 9px;
    background: none;
    color: var(--ui-text-2, #a09b92);
    cursor: pointer;
  }

  .rail-icon:hover,
  .rail-icon.on {
    background: var(--ui-input, #1a1a1a);
    color: var(--ui-text, #f1efe9);
  }

  .rail-icon.new {
    margin-left: 4px;
    background: var(--ui-input, #1a1a1a);
    color: var(--ui-text, #f1efe9);
  }

  .rail-icon.new:hover {
    background: var(--ui-input-hover, #222);
  }

  .rail-icon:focus-visible {
    outline: none;
    box-shadow: 0 0 0 1.5px rgb(255 255 255 / 0.35);
  }

  .rail-icon :global(svg) {
    width: 16px;
    height: 16px;
  }

  .search-box {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 8px;
    min-width: 0;
    height: 30px;
    padding: 0 10px;
    border-radius: 9px;
    background: var(--ui-input, #1a1a1a);
    box-shadow: inset 0 0 0 1px rgb(241 239 233 / 0.08);
    color: var(--ui-text-3, #8b877f);
  }

  .search-box:focus-within {
    box-shadow: inset 0 0 0 1px var(--ui-accent, #1f5eff);
  }

  .search-box :global(svg) {
    flex: none;
    width: 16px;
    height: 16px;
  }

  .search-box input {
    flex: 1;
    min-width: 0;
    height: 100%;
    padding: 0;
    border: 0;
    outline: 0;
    box-shadow: none;
    background: none;
    color: var(--ui-text, #f1efe9);
    font: inherit;
    font-size: 13px;
  }

  .search-box input::placeholder {
    color: #7c7872;
  }

  .rail.open .filter-menu {
    position: absolute;
    z-index: 90;
    top: calc(var(--logo-top, 16px) + var(--sh-h36, 36px) + 4px);
    left: 12px;
    width: min(220px, calc(100% - 24px));
    max-height: calc(100% - 64px);
    margin: 0;
  }

  .filter-menu .filter-row {
    position: relative;
    gap: 6px;
    min-height: 34px;
    cursor: pointer;
  }

  .filter-menu .filter-row:hover,
  .filter-menu .filter-row:focus-visible {
    background: var(--sh-hover, #242424);
  }

  .filter-menu .fm-row[aria-checked='true'] .fm-name {
    color: var(--ui-text, #f1efe9);
  }

  .filter-menu .fm-check {
    display: grid;
    flex: none;
    place-items: center;
    width: 18px;
    height: 22px;
    padding: 0;
    border: 0;
    border-radius: 6px;
    background: none;
    color: var(--ui-text-2, #a09b92);
    cursor: pointer;
  }

  .filter-menu .fm-check svg {
    width: 13px;
    height: 13px;
  }

  .filter-menu .fm-fav {
    flex: none;
    width: 16px;
    height: 16px;
    border-radius: 4px;
    object-fit: contain;
  }

  .filter-menu .fm-fav.fallback {
    display: grid;
    place-items: center;
    background: var(--sh-raised, #303030);
    color: var(--ui-text-2, #a09b92);
    font-size: 10px;
    line-height: 1;
  }

  .filter-menu .filter-row.editing .rename-input {
    box-sizing: border-box;
    width: 100%;
    height: 32px;
    padding: 0 8px;
    border: 0;
    border-radius: 8px;
    background: var(--ui-input, #1a1a1a);
    color: var(--ui-text, #f1efe9);
    font: inherit;
    font-size: 13px;
    outline: 1px solid var(--ui-accent, #1f5eff);
  }

  .filter-menu .filter-act {
    display: grid;
    flex: none;
    place-items: center;
    width: 22px;
    height: 22px;
    padding: 0;
    border: 0;
    border-radius: 6px;
    background: none;
    color: var(--ui-text-3, #8b877f);
    cursor: pointer;
  }

  .filter-menu .filter-act:hover {
    background: var(--sh-raised, #303030);
    color: var(--ui-text, #f1efe9);
  }

  .filter-menu .fm-sep {
    height: 1px;
    margin: 4px 8px;
    background: var(--ui-divider, rgb(255 255 255 / 0.08));
  }

  .filter-wait {
    position: absolute;
    top: 1px;
    right: 1px;
    width: 12px;
    height: 12px;
    background: var(--ui-bg, #080808);
  }

  .chat-menu {
    position: fixed;
    z-index: 95;
    display: flex;
    flex-direction: column;
    width: 180px;
    margin: 0;
    padding: 4px;
    border-radius: 12px;
    background: var(--sh-card, #1a1a1a);
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.4);
  }

  .chat-menu :global(.fm-row) {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 34px;
    padding: 0 10px;
    border: 0;
    border-radius: 8px;
    background: none;
    color: var(--ui-text, #f1efe9);
    font: inherit;
    font-size: 13px;
    text-align: left;
    cursor: pointer;
  }

  .chat-menu :global(.fm-row:hover) {
    background: var(--sh-hover, #242424);
  }

  .chat-menu :global(svg) {
    flex: none;
    width: 15px;
    height: 15px;
    color: var(--ui-text-2, #a09b92);
  }

  .chat-menu :global(.fm-name) {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .chat-list {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 2px;
    min-height: 0;
    margin: 4px -4px 0;
    padding: 4px;
    overflow-x: hidden;
    overflow-y: auto;
    scrollbar-color: #2a2a2a transparent;
    scrollbar-width: thin;
  }

  .chat-row {
    position: relative;
    display: flex;
    flex: none;
    width: 100%;
  }

  .chat-row.scene-row {
    flex-direction: column;
  }

  .chat-row.editing {
    padding: 8px 10px 8px 8px;
  }

  .scene-head {
    position: relative;
    width: 100%;
  }

  .scene-head:hover .chat-time,
  .scene-head:focus-within .chat-time,
  .scene-head.expanded .chat-time {
    visibility: hidden;
  }

  .scene-head:hover .scene-toggle,
  .scene-head:focus-within .scene-toggle,
  .scene-head.expanded .scene-toggle {
    opacity: 1;
  }

  .scene-toggle {
    position: absolute;
    top: 50%;
    right: 6px;
    display: grid;
    opacity: 0;
    transform: translateY(-50%);
    place-items: center;
    width: 26px;
    height: 26px;
    padding: 0;
    border: 0;
    border-radius: 8px;
    background: none;
    color: var(--ui-text-3, #8b877f);
    cursor: pointer;
  }

  .scene-toggle:hover {
    background: #2a2a2a;
    color: var(--ui-text, #f1efe9);
  }

  .scene-toggle:focus-visible {
    box-shadow: inset 0 0 0 1.5px rgb(255 255 255 / 0.35);
    outline: none;
  }

  .scene-toggle :global(svg) {
    transition: transform 120ms ease;
  }

  .scene-toggle[aria-expanded='true'] :global(svg) {
    transform: rotate(90deg);
  }

  .scene-faces {
    position: relative;
    display: grid;
    flex: none;
    place-items: center;
    width: var(--cell);
    height: var(--cell);
  }

  .scene-faces[data-layout='2'] {
    grid-template-columns: repeat(2, 13px);
    column-gap: 2px;
    align-content: center;
  }

  .scene-faces[data-layout='3'] {
    grid-template-columns: repeat(2, 12px);
    grid-template-rows: repeat(2, 12px);
    align-content: center;
    justify-content: center;
    gap: 2px;
  }

  .scene-faces[data-layout='3'] .scene-face:first-child {
    grid-column: 1 / -1;
    justify-self: center;
  }

  .scene-faces[data-layout='4'] {
    grid-template-columns: repeat(2, 13px);
    grid-template-rows: repeat(2, 13px);
    gap: 2px;
  }

  .scene-face {
    display: grid;
    place-items: center;
  }

  .scene-more {
    display: grid;
    place-items: center;
    width: 13px;
    height: 13px;
    border-radius: 50%;
    background: #262626;
    color: var(--ui-text-2, #a09b92);
    font-size: 9px;
    line-height: 1;
  }

  .scene-members {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 2px 0 4px 8px;
  }

  .scene-member {
    display: flex;
    align-items: center;
    gap: 2px;
    min-height: 30px;
    padding: 0 4px 0 8px;
    border-radius: 8px;
  }

  .scene-member:hover {
    background: #1a1a1a;
  }

  .scene-member.editing {
    padding: 4px 8px;
  }

  .scene-member.editing .rename-input {
    box-sizing: border-box;
    width: 100%;
    height: 30px;
    padding: 0 8px;
    border: 0;
    border-radius: 8px;
    background: var(--ui-input, #1a1a1a);
    color: var(--ui-text, #f1efe9);
    font: inherit;
    font-size: 13px;
    outline: 1px solid var(--ui-accent, #1f5eff);
  }

  .scene-member-main {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 6px;
    min-width: 0;
    height: 28px;
    padding: 0 4px;
    border: 0;
    border-radius: 6px;
    background: none;
    color: var(--ui-text-2, #a09b92);
    font: inherit;
    font-size: 12px;
    text-align: left;
    cursor: pointer;
  }

  .scene-member-main:hover {
    color: var(--ui-text, #f1efe9);
  }

  .scene-member-title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .scene-member-act {
    display: grid;
    flex: none;
    place-items: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: 0;
    border-radius: 6px;
    background: none;
    color: var(--ui-text-3, #8b877f);
    cursor: pointer;
  }

  .scene-member-act:hover {
    background: #262626;
    color: var(--ui-text, #f1efe9);
  }

  .chat-item {
    display: flex;
    flex: none;
    align-items: center;
    gap: 10px;
    box-sizing: border-box;
    width: 100%;
    min-height: 52px;
    padding: 8px 10px 8px 8px;
    overflow: hidden;
    border: 0;
    border-radius: 12px;
    background: none;
    color: var(--ui-text, #f1efe9);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .chat-item:hover,
  .chat-row.has-actions:hover .chat-item {
    background: #1a1a1a;
  }

  .chat-acts {
    position: absolute;
    top: 50%;
    right: 6px;
    display: flex;
    gap: 2px;
    padding: 2px;
    border-radius: 8px;
    background: var(--ui-input, #1a1a1a);
    opacity: 0;
    pointer-events: none;
    transform: translateY(-50%);
  }

  .chat-row.has-actions:hover .chat-acts,
  .chat-row.has-actions:focus-within .chat-acts {
    opacity: 1;
    pointer-events: auto;
  }

  .chat-act,
  .chat-more {
    position: static;
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    padding: 0;
    border: 0;
    border-radius: 8px;
    background: none;
    color: var(--ui-text-2, #a09b92);
    font: inherit;
    font-size: 14px;
    line-height: 1;
    cursor: pointer;
    opacity: 1;
    pointer-events: auto;
    transform: none;
  }

  .chat-act:hover,
  .chat-more:hover {
    background: #262626;
    color: var(--ui-text, #f1efe9);
  }

  .chat-row.has-actions:hover .chat-side,
  .chat-row.has-actions:focus-within .chat-side {
    opacity: 0;
  }

  .chat-row.editing .rename-input {
    box-sizing: border-box;
    width: 100%;
    height: 36px;
    padding: 0 10px;
    border: 0;
    border-radius: 10px;
    background: var(--ui-input, #1a1a1a);
    color: var(--ui-text, #f1efe9);
    font: inherit;
    font-size: 13px;
    outline: 1px solid var(--ui-accent, #1f5eff);
  }

  .chat-item.current,
  .chat-row.has-actions:hover .chat-item.current {
    background: #242424;
  }

  .chat-item:focus-visible {
    box-shadow: inset 0 0 0 1.5px rgb(255 255 255 / 0.35);
    outline: none;
  }

  .chat-text {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .chat-title,
  .chat-meta {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .chat-title {
    color: var(--ui-text, #f1efe9);
    font-size: 13px;
    line-height: 18px;
  }

  .chat-meta {
    color: var(--ui-text-3, #8b877f);
    font-size: 11px;
    line-height: 15px;
  }

  .chat-side {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: flex-end;
    min-width: 14px;
    height: 14px;
    margin-left: 4px;
  }

  .chat-time {
    color: var(--ui-text-3, #8b877f);
    font-size: 11px;
    white-space: nowrap;
  }

  .show-more {
    flex: none;
    height: 34px;
    border: 0;
    border-radius: 10px;
    background: none;
    color: var(--ui-text-2, #a09b92);
    font: inherit;
    font-size: 12px;
    cursor: pointer;
  }

  .show-more:hover {
    background: var(--ui-input, #1a1a1a);
    color: var(--ui-text, #f1efe9);
  }

  .list-empty {
    margin: 18px 8px;
    color: var(--ui-text-3, #8b877f);
    font-size: 12px;
    text-align: center;
  }

  .rail-bottom {
    display: flex;
    flex: none;
    flex-direction: column;
    gap: 4px;
    padding-top: 8px;
    border-top: 1px solid rgb(241 239 233 / 0.07);
  }

  .open-project {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    height: 34px;
    padding: 0 10px;
    border: 0;
    border-radius: 10px;
    background: none;
    color: var(--ui-text-2, #a09b92);
    font: inherit;
    font-size: 13px;
    text-align: left;
    cursor: pointer;
  }

  .open-project:hover {
    background: var(--ui-input, #1a1a1a);
    color: var(--ui-text, #f1efe9);
  }

  .open-project :global(svg) {
    width: 15px;
    height: 15px;
    color: var(--ui-text-3, #8b877f);
  }

  .rail-icons.row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 16px;
    padding-top: 8px;
  }

  .bottom {
    display: grid;
    place-items: center;
    gap: 16px;
  }

  .ring {
    width: 20px;
    height: 20px;
  }

  .ring .fill {
    stroke: #a09b92;
  }

  [data-tone='ok'] .fill {
    stroke: var(--ui-accent);
  }

  [data-tone='warn'] .fill {
    stroke: #f0a83a;
  }

  [data-tone='out'] .fill {
    stroke: var(--ui-red, #ff453a);
  }

  .me {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    color: #6b675f;
    outline: none;
    cursor: pointer;
  }

  .me:hover {
    color: #f1efe9;
  }

  .me:focus-visible {
    box-shadow: 0 0 0 1.5px rgb(255 255 255 / 0.35);
  }

  .me :global(.face) {
    width: 26px;
    height: 26px;
    background: #262626;
    font-size: 12px;
    font-weight: 500;
  }

  .ind {
    display: grid;
    place-items: center;
    border-radius: 50%;
  }

  .ind.waiting::before {
    display: block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #1f5eff;
    content: '';
  }

  .ind.working::before {
    display: block;
    width: 9px;
    height: 9px;
    box-sizing: border-box;
    border: 2px solid rgb(255 81 0 / 0.25);
    border-top-color: #ff5100;
    border-right-color: #ff5100;
    border-radius: 50%;
    animation: spin 0.9s linear infinite;
    content: '';
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .rail {
      transition: none;
    }

    .ind.working::before {
      animation: none;
    }
  }

  .face-panel {
    position: fixed;
    z-index: 90;
    left: 56px;
    bottom: 12px;
    width: 280px;
    margin: 0;
  }

  .face-intro {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 6px var(--sh-row-pad) 4px;
  }

  .face-title {
    margin: 0;
    color: var(--ui-text);
    font-size: var(--sh-t14);
    font-weight: 500;
  }

  .face-note {
    margin: 0;
    color: var(--ui-text-3);
    font-size: var(--sh-t13);
    line-height: 1.4;
  }

  .face-account {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: var(--sh-h38);
    padding: 6px var(--sh-row-pad);
    color: var(--ui-text);
    font-size: var(--sh-t14);
    font-weight: 500;
  }

  .face-account :global(.face) {
    flex: none;
    width: 26px;
    height: 26px;
    background: var(--sh-raised);
    font-size: 12px;
    font-weight: 500;
  }

  .face-meta,
  .face-action {
    min-height: var(--sh-h38);
    font-size: var(--sh-t14);
  }

  .face-meta :global(svg),
  .face-action :global(svg) {
    flex: none;
    width: var(--sh-icon-s);
    height: var(--sh-icon-s);
    color: var(--ui-text-2);
  }

  .face-action {
    transition: background var(--ui-dur-fast) ease;
  }

  .face-action:hover {
    background: var(--sh-hover);
  }

  .face-sep {
    height: 1px;
    margin: 4px var(--sh-row-pad);
    background: var(--ui-divider);
  }

  .phone-actions {
    display: flex;
    flex-direction: column;
    gap: var(--sh-gap);
    padding: 6px 4px 4px;
  }

  .phone-cta {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    box-sizing: border-box;
    width: 100%;
    min-height: var(--sh-h38);
    padding: 0 var(--sh-row-pad);
    border: 0;
    border-radius: var(--sh-r-row);
    font: inherit;
    font-size: var(--sh-t14);
    font-weight: 500;
    outline: none;
    cursor: pointer;
    transition: background var(--ui-dur-fast) ease, transform var(--ui-dur-fast) ease;
  }

  .phone-cta:focus-visible {
    box-shadow: 0 0 0 1.5px rgb(255 255 255 / 0.35);
  }

  .phone-cta:active {
    transform: scale(0.99);
  }

  .phone-cta :global(svg) {
    flex: none;
    width: var(--sh-icon-s);
    height: var(--sh-icon-s);
  }

  .phone-cta.primary {
    background: var(--sh-warm);
    color: #fff;
  }

  .phone-cta.primary:hover {
    background: var(--sh-warm-hover);
  }

  .phone-cta.secondary {
    background: var(--sh-hover);
    color: var(--ui-text);
    box-shadow: inset 0 0 0 1px var(--ui-divider);
  }

  .phone-cta.secondary:hover {
    background: var(--sh-raised);
  }
</style>
