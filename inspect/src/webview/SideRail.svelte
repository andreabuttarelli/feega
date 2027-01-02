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
  import InboxIcon from '@lucide/svelte/icons/inbox';
  import LogIn from '@lucide/svelte/icons/log-in';
  import ListFilter from '@lucide/svelte/icons/list-filter';
  import LogOut from '@lucide/svelte/icons/log-out';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Pin from '@lucide/svelte/icons/pin';
  import Plus from '@lucide/svelte/icons/plus';
  import PictureInPicture2 from '@lucide/svelte/icons/picture-in-picture-2';
  import Search from '@lucide/svelte/icons/search';
  import Settings from '@lucide/svelte/icons/settings';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import UserPlus from '@lucide/svelte/icons/user-plus';
  import Users from '@lucide/svelte/icons/users';
  import X from '@lucide/svelte/icons/x';
  import { Tooltip } from 'bits-ui';
  import FeegoMark from './FeegoMark.svelte';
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
  import { EMPTY_PANELS, PanelMode, PanelSide, open as openPanel, openBeside, setMode } from './chat-panels';
  import { chatPanels } from './chat-panels-state.svelte';
  import { openChats } from './open-chats.svelte';
  import { isMenuKey } from './rail-menu';
  import { SceneRowKind, titleOf } from './scene-rows';
  import { GROUP_NAME_MAX, ChatRailOp, emptyRail, railRows, splitRecent, type ChatGroup, type ChatRail, type ChatRailChange, type RailGroupRow, type RailRow } from './chat-groups';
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
  import { farRowId, isFarId, matchesCurrent, rawFarOf } from './far-chat';

  type Props = {
    open?: boolean;
    width?: number;
    onsave?: (px: number) => void;
    ondrag?: (on: boolean) => void;
    projects: MenuProject[];
    chats?: AllChat[];
    rail?: ChatRail | null;
    currentChat?: string | null;
    currentProject?: string;
    account: string | null;
    team: string | null;
    ring?: UsageRing | null;
    usageOpen?: boolean;
    inbox?: number;
    oninbox?: () => void;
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
    onsettings?: () => void;
    oninvite: (() => void) | null;
    onconnect: (() => void) | null;
    pairing: Pairing | null;
    onpair: () => void;
    logo: Snippet<[LogoPlace]>;
  };

  const PAGE_ROWS = 60;
  const FACE_ROWS = 6;
  const FACE_PX = 28;
  const GROUP_FACE_PX = 17;
  const TILE_FACE_PX = 15;
  const MENU_W = 180;
  const MENU_H = 230;
  const CALM = '(prefers-reduced-motion: reduce)';
  const DRAG_START_PX = 5;
  const SCROLL_EDGE_PX = 28;
  const DRAG_SCROLL_PX = 12;
  const GROUP_FACES = 3;

  type MenuState =
    | { kind: 'chat'; chat: AllChat; group?: RailGroupRow<AllChat>; x: number; y: number; pick?: 'group' | 'add' | null }
    | { kind: 'group'; group: RailGroupRow<AllChat>; x: number; y: number; pick?: 'add' | null };

  type DragSource = { kind: 'chat' | 'group'; id: string; groupId?: string; pinned: boolean; row: RailRow<AllChat> };

  type DragTarget = { key: string | null; change: ChatRailChange | null; label: string | null; line: number | null };

  let { open = $bindable(false), width = $bindable(RAIL_DEFAULT_PX), onsave = () => undefined, ondrag = () => undefined, projects = [], chats, rail = null, currentChat = null, currentProject = '', account, team, ring = null, usageOpen = false, inbox = 0, oninbox, onact, filter, selections = [], local = false, ontoast, onnewchat = () => undefined, onusage, waiting, onsignin, oncancel, onsignout, onsettings, oninvite, onconnect, pairing, onpair, logo }: Props = $props();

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
  let menu = $state<MenuState | null>(null);
  let renaming = $state<string | null>(null);
  let renamingGroup = $state<string | null>(null);
  let groupDraft = $state('');
  let groupField = $state<HTMLInputElement>();
  let listEl = $state<HTMLElement | null>(null);
  let drag = $state<DragSource | null>(null);
  let dragTarget = $state<DragTarget | null>(null);
  let dragAt = $state({ x: 0, y: 0 });
  let pendingDrag: { pointerId: number; x: number; y: number; source: DragSource; el: Element | null } | null = null;
  let dragCapture: { el: Element; id: number } | null = null;
  let suppressClick = false;
  let railStart = { x: 0, width: RAIL_DEFAULT_PX };
  let renameField = $state<HTMLInputElement>();
  let draft = $state('');
  let filterMenu = $state<HTMLElement | null>(null);
  let savingSelection = $state(false);
  let renamingSelection = $state<string | null>(null);
  let selectionField = $state<HTMLInputElement>();
  let selectionDraft = $state('');
  let importing = $state(false);

  const active = $derived(calm || globalThis.matchMedia?.(CALM).matches ? null : (hovered ?? focused));
  const stateChats = $derived(desk.state?.chats ?? []);
  const list = $derived([...(chats ?? stateChats)].sort((a, b) => b.updatedAt - a.updatedAt));
  const currentKey = $derived(projects.find((project) => project.current)?.key ?? currentProject);
  const currentRaw = $derived(isFarId(currentChat) ? rawFarOf(currentChat) : currentChat);
  const railProject = $derived(isFarId(currentChat) ? undefined : currentKey);
  const chatKey = (chat: AllChat): string => `${chat.project}:${chat.chat}`;
  const panelIdOf = (chat: AllChat): string => farRowId(chat) ?? chat.chat;
  const offOf = (chat: AllChat): boolean => chat.computer?.online === false;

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
  const railData = $derived(rail ?? desk.state?.chatRail ?? emptyRail());
  const pinSet = $derived(new Set(railData.pins));
  const localNames = $derived([...new Set(list.filter(liveOf).map((chat) => chat.projectName).filter((name) => name !== ''))]);
  const inSelection = (chat: AllChat): boolean => (local ? localProject === '' || chat.projectName === localProject : inFilter(shownFilter, chat.project));
  const searchText = (chat: AllChat): string => `${titleOf(chat)} ${chat.last ?? ''} ${chat.projectName} ${chat.agent} ${metaOf(chat)}`.toLowerCase();
  const baseOf = (chat: AllChat): boolean => (archivedOnly ? archivedOf(chat) : liveOf(chat));
  const needleNow = $derived(query.trim().toLowerCase());
  const matchesNow = (chat: AllChat): boolean => !needleNow || searchText(chat).includes(needleNow);
  const inside = $derived(list.filter((chat) => baseOf(chat) && inSelection(chat) && matchesNow(chat)));
  const elsewhere = $derived(!local && needleNow ? list.filter((chat) => baseOf(chat) && !inFilter(shownFilter, chat.project) && matchesNow(chat)) : []);
  const showOther = $derived(needleNow !== '' && inside.length === 0 && elsewhere.length > 0);
  const searchActive = $derived(needleNow !== '');
  const liveChats = $derived(showOther && searchElsewhere ? list.filter((chat) => liveOf(chat) && matchesNow(chat)) : list.filter((chat) => liveOf(chat) && inSelection(chat) && matchesNow(chat)));
  const liveRows = $derived(railRows(liveChats, railData, currentRaw, railProject));
  const liveSplit = $derived(splitRecent(liveRows.rest, Date.now(), currentRaw, railProject));
  const restRows = $derived((searchActive ? liveRows.rest : liveSplit.recent).slice(0, limit));
  const more = $derived((searchActive ? liveRows.rest.length : liveSplit.recent.length) - restRows.length);
  const olderRows = $derived(liveSplit.older);
  const olderCount = $derived(olderRows.reduce((count, row) => count + (row.kind === SceneRowKind.Chat ? 1 : row.chats.length), 0));
  const archivedChats = $derived(list.filter((chat) => archivedOf(chat) && inSelection(chat) && matchesNow(chat)));
  const archivedRows = $derived(railRows(archivedChats, railData, currentRaw, railProject));
  const archivedRest = $derived([...archivedRows.pinned, ...archivedRows.rest]);
  const recentSource = $derived(local ? list.filter(liveOf) : list.filter((chat) => liveOf(chat) && inFilter(shownFilter, chat.project)));
  const closedRows = $derived(railRows(recentSource, railData, currentRaw, railProject));
  const closedSplit = $derived(splitRecent(closedRows.rest, Date.now(), currentRaw, railProject));
  const closedRest = $derived(closedSplit.recent.slice(0, FACE_ROWS));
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
  const menuSpot = (x: number, y: number) => ({
    x: Math.max(0, Math.min(x, (globalThis.innerWidth || MENU_W) - MENU_W)),
    y: Math.max(0, Math.min(y, (globalThis.innerHeight || MENU_H) - MENU_H))
  });

  function openMenu(event: MouseEvent, chat: AllChat, group?: RailGroupRow<AllChat>) {
    event.preventDefault();
    event.stopPropagation();
    menu = { kind: 'chat', chat, ...(group && { group }), ...menuSpot(event.clientX, event.clientY) };
  }

  function openMore(event: Event, chat: AllChat, group?: RailGroupRow<AllChat>) {
    event.preventDefault();
    event.stopPropagation();
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    menu = { kind: 'chat', chat, ...(group && { group }), x: Math.max(8, rect.right - MENU_W), y: Math.max(8, Math.min(rect.bottom + 4, (globalThis.innerHeight || MENU_H) - MENU_H)) };
  }

  function openGroupMenu(event: MouseEvent, group: RailGroupRow<AllChat>) {
    event.preventDefault();
    event.stopPropagation();
    menu = { kind: 'group', group, ...menuSpot(event.clientX, event.clientY) };
  }

  function openGroupMore(event: Event, group: RailGroupRow<AllChat>) {
    event.preventDefault();
    event.stopPropagation();
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    menu = { kind: 'group', group, x: Math.max(8, rect.right - MENU_W), y: Math.max(8, Math.min(rect.bottom + 4, (globalThis.innerHeight || MENU_H) - MENU_H)) };
  }

  function menuKey(event: KeyboardEvent, show: (event: Event) => void) {
    if (isMenuKey(event)) {
      show(event);
    }
  }

  function addChat(chat: AllChat) {
    menu = null;
    onact(DeskAct.AddChat, chat.project, chat.chat);
  }

  function beginRename(chat: AllChat) {
    menu = null;
    renaming = chatKey(chat);
    draft = chat.title;
  }

  function beginGroupRename(row: RailGroupRow<AllChat>) {
    menu = null;
    renamingGroup = row.groupId;
    groupDraft = row.name ?? '';
  }

  function groupRenameKey(event: KeyboardEvent) {
    if (event.key === 'Enter') {
      event.preventDefault();
      commitGroupRename();
      return;
    }
    if (event.key === 'Escape') {
      event.stopPropagation();
      renamingGroup = null;
    }
  }

  function commitGroupRename() {
    if (!renamingGroup) {
      return;
    }
    const group = renamingGroup;
    renamingGroup = null;
    const name = groupDraft.trim().slice(0, GROUP_NAME_MAX) || null;
    changeRail({ op: ChatRailOp.Rename, group, name });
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
    toHost({ kind: ToHost.AiRename, chat: panelIdOf(chat), title });
  }

  function removeChat(chat: AllChat) {
    menu = null;
    toHost({ kind: ToHost.AiDelete, chat: panelIdOf(chat) });
  }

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

  const changeRail = (change: ChatRailChange) => onact(DeskAct.ChatRail, JSON.stringify(change));
  const rowKey = (row: RailRow<AllChat>): string => (row.kind === SceneRowKind.Chat ? `chat:${row.chat.chat}` : `group:${row.groupId}`);
  const groupExpanded = (id: string): boolean => railData.groups.some((one) => one.id === id && one.open === true);
  const groupOn = (row: RailGroupRow<AllChat>): boolean => current(row.lead);
  const groupLabel = (row: RailGroupRow<AllChat>): string => `${row.title}, ${metaOf(row.lead)}`;
  const panelSide = (): PanelSide => (chatDock.side === ChatSide.Left ? PanelSide.Left : PanelSide.Right);
  const panelOpen = (chat: string): boolean => chatPanels.layout.panels.some((panel) => panel.chat === chat);

  function toggleGroup(id: string) {
    changeRail({ op: groupExpanded(id) ? ChatRailOp.Fold : ChatRailOp.Unfold, group: id });
  }

  function groupKeydown(event: KeyboardEvent, id: string) {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      if (!groupExpanded(id)) {
        toggleGroup(id);
      }
      return;
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      if (groupExpanded(id)) {
        toggleGroup(id);
      }
    }
  }

  function closePanels() {
    if (chatPanels.layout.panels.length > 0) {
      chatPanels.set(EMPTY_PANELS);
    }
  }

  function groupLead(row: RailGroupRow<AllChat>): AllChat {
    const lead = row.lead;
    if (lead.computer || !currentKey || lead.project === currentKey) {
      return lead;
    }

    return row.chats.find((chat) => Boolean(chat.computer)) ?? row.chats.find((chat) => chat.project === currentKey) ?? lead;
  }

  function openGroupPanels(row: RailGroupRow<AllChat>, lead: AllChat) {
    const project = currentKey || lead.project;
    const members = new Set(row.chats.map((chat) => panelIdOf(chat)));
    let layout = { ...chatPanels.layout, panels: chatPanels.layout.panels.filter((panel) => members.has(panel.chat)) };
    const leadId = panelIdOf(lead);
    for (const chat of row.chats) {
      const id = panelIdOf(chat);
      if (id === leadId || (!chat.computer && chat.project !== project) || panelOpen(id)) {
        continue;
      }
      layout = openBeside(layout, id, panelSide());
    }
    chatPanels.set(layout);
  }

  function pickGroup(row: RailGroupRow<AllChat>) {
    menu = null;
    if (suppressClick) {
      return;
    }
    const lead = groupLead(row);
    picked = { project: lead.project, chat: lead.chat };
    const same = matchesCurrent(lead, currentChat, currentKey);
    if (!same && (lead.computer || inView(lead))) {
      onact(DeskAct.Switch, lead.project, lead.chat);
    }
    openGroupPanels(row, lead);
  }

  function joinCurrent(chat: AllChat) {
    const target = currentChat ? rawFarOf(currentChat) : null;
    if (target && chat.chat !== target && inView(chat)) {
      changeRail({ op: ChatRailOp.Join, chat: chat.chat, target });
    }
  }

  function openAtSide(chat: AllChat) {
    menu = null;
    const id = panelIdOf(chat);
    if (openChats.bring(id, currentChat)) {
      return;
    }
    chatPanels.set(openBeside(chatPanels.layout, id, panelSide()));
    joinCurrent(chat);
  }

  function openFloating(chat: AllChat) {
    menu = null;
    const id = panelIdOf(chat);
    if (openChats.bring(id, currentChat)) {
      return;
    }
    const opened = openPanel(chatPanels.layout, id);
    const key = opened.panels.find((one) => one.chat === id)!.key;
    chatPanels.set(setMode(opened, key, PanelMode.Overlay));
    joinCurrent(chat);
  }

  function pickMember(chat: AllChat) {
    menu = null;
    pick(chat);
  }

  function projectTabOf(chat: AllChat) {
    const found = projects.find((project) => project.key === chat.project);
    const name = found?.name ?? chat.projectName ?? chat.project;

    return { key: chat.project, name, icon: found?.icon ?? chat.icon ?? null };
  }

  const projectTabs = (row: RailGroupRow<AllChat>) => {
    const seen = new Set<string>();

    return row.chats.flatMap((chat) => {
      if (seen.has(chat.project)) {
        return [];
      }
      seen.add(chat.project);

      return [projectTabOf(chat)];
    });
  };

  const candidatesFor = (exclude: readonly string[]) => {
    const skip = new Set(exclude);

    return list.filter((chat) => liveOf(chat) && !skip.has(chat.chat));
  };

  const groupTitle = (group: ChatGroup): string => group.name ?? group.chats.map((id) => {
    const found = list.find((chat) => chat.chat === id);

    return found ? titleOf(found) : id;
  }).join(', ');

  const rowFromGroup = (id: string): RailGroupRow<AllChat> | undefined => {
    const group = railData.groups.find((one) => one.id === id);
    if (!group) {
      return undefined;
    }
    const members = group.chats.map((chat) => list.find((one) => one.chat === chat)).filter((chat): chat is AllChat => chat !== undefined);
    if (members.length === 0) {
      return undefined;
    }
    const lead = members.find((chat) => matchesCurrent(chat, currentChat, currentKey)) ?? members[0]!;

    return { kind: SceneRowKind.Scene, project: members[0]!.project, chats: members, lead, title: groupTitle(group), updatedAt: Math.max(...members.map((chat) => chat.updatedAt)), state: ChatState.Idle, faces: members.slice(0, GROUP_FACES), extra: Math.max(0, members.length - GROUP_FACES), groupId: group.id, name: group.name, order: 0 };
  };

  function pinTop(id: string) {
    menu = null;
    changeRail({ op: ChatRailOp.Pin, id, at: 0 });
  }

  function unpinRow(id: string) {
    menu = null;
    changeRail({ op: ChatRailOp.Unpin, id });
  }

  function unpinButton(event: MouseEvent, id: string) {
    event.stopPropagation();
    changeRail({ op: ChatRailOp.Unpin, id });
  }

  function movePin(id: string, delta: number) {
    const at = railData.pins.indexOf(id);
    if (at < 0) {
      return;
    }
    menu = null;
    const spot = Math.max(0, Math.min(railData.pins.length - 1, at + delta));
    spot !== at && changeRail({ op: ChatRailOp.ReorderPins, id, at: spot });
  }

  function moveMember(group: string, chat: string, delta: number) {
    const found = railData.groups.find((one) => one.id === group);
    const at = found?.chats.indexOf(chat) ?? -1;
    if (!found || at < 0) {
      return;
    }
    menu = null;
    const spot = Math.max(0, Math.min(found.chats.length - 1, at + delta));
    spot !== at && changeRail({ op: ChatRailOp.Reorder, group, chat, at: spot });
  }

  function addToGroup(group: string, chat: string) {
    menu = null;
    changeRail({ op: ChatRailOp.Put, chat, group });
  }

  function ungroup(group: string) {
    menu = null;
    changeRail({ op: ChatRailOp.Ungroup, group });
  }

  function takeOut(chat: string) {
    menu = null;
    changeRail({ op: ChatRailOp.TakeOut, chat });
  }

  function joinMenu(chat: string, target: string) {
    menu = null;
    changeRail({ op: ChatRailOp.Join, chat, target });
  }

  function pickMenu(next: 'group' | 'add' | null) {
    if (!menu) {
      return;
    }
    if (menu.kind === 'chat') {
      menu.pick = next;
      return;
    }
    if (next !== 'group') {
      menu.pick = next;
    }
  }

  function dropScene(chat: AllChat) {
    if (renaming === chatKey(chat)) {
      renaming = null;
    }
    openChats.drop(panelIdOf(chat));
  }

  function toggleArchive(chat: AllChat) {
    menu = null;
    if (chat.computer) {
      return;
    }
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
    if (suppressClick) {
      return;
    }
    picked = { project: chat.project, chat: chat.chat };
    closePanels();
    onact(DeskAct.Switch, chat.project, chat.chat);
  }

  function current(chat: AllChat): boolean {
    if (picked) {
      return picked.chat === chat.chat && picked.project === chat.project;
    }

    return matchesCurrent(chat, currentChat, currentKey);
  }

  function metaOf(chat: AllChat): string {
    if (chat.computer) {
      return `${chat.projectName || 'no project'}, ${chat.computer.name}`;
    }
    if (!chat.projectName) {
      return 'no project';
    }

    const platform = desk.state?.platform ?? '';

    return `${chat.projectName}, ${machineNameOf(platform)}`;
  }

  const pinnedRows = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[data-rail-row][data-row-pinned="true"]')];
  const groupRows = (groupId: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[data-rail-row="chat"]')].filter((el) => el.dataset.rowGroup === groupId);

  function slotAt(rows: HTMLElement[], clientY: number, fallback: HTMLElement | null): number {
    let index = rows.length;
    let measured = false;
    for (let at = 0; at < rows.length; at += 1) {
      const box = rows[at]!.getBoundingClientRect();
      if (box.height <= 0) {
        continue;
      }
      measured = true;
      if (clientY < box.top + box.height / 2) {
        index = at;
        break;
      }
    }
    if (!measured && fallback) {
      const found = rows.indexOf(fallback);
      if (found >= 0) {
        index = found;
      }
    }

    return index;
  }

  function lineFor(rows: HTMLElement[], index: number, fallback: HTMLElement | null): number {
    const row = rows[Math.min(index, rows.length - 1)] ?? null;
    const box = row?.getBoundingClientRect();
    if (box && box.height > 0) {
      return index >= rows.length ? box.bottom : box.top;
    }
    const other = fallback?.getBoundingClientRect();

    return other && other.height > 0 ? other.top : 0;
  }

  function railTargetAt(clientX: number, clientY: number, target: EventTarget | null): HTMLElement | null {
    const pickAt = (el: Element | null): HTMLElement | null => {
      if (!(el instanceof Element)) {
        return null;
      }
      const found = el.closest<HTMLElement>('[data-rail-row], [data-rail-pinned-zone]');
      if (found) {
        return found;
      }

      return el.closest<HTMLElement>('.chat-list');
    };
    const atPoint = typeof document.elementFromPoint === 'function' ? document.elementFromPoint(clientX, clientY) : null;
    if (atPoint && atPoint !== document.body && atPoint !== document.documentElement) {
      return pickAt(atPoint);
    }
    const spotted = [...document.querySelectorAll<HTMLElement>('[data-rail-row]')].find((row) => {
      const box = row.getBoundingClientRect();

      return box.height > 0 && clientX >= box.left && clientX <= box.right && clientY >= box.top && clientY <= box.bottom;
    });
    if (spotted) {
      return spotted;
    }
    const fallback = target instanceof Element ? target : null;

    return pickAt(fallback);
  }

  function pinDrop(source: DragSource, index: number, rowEl: HTMLElement | null, clientY: number): DragTarget {
    const rows = pinnedRows();
    const slot = rowEl ? slotAt(rows, clientY, rowEl) : 0;
    const spot = Math.min(slot, railData.pins.length);
    const key = rowEl ? `${rowEl.dataset.railRow === 'group' ? 'group' : 'chat'}:${rowEl.dataset.rowId}` : 'pin';
    const line = rowEl ? lineFor(rows, slot, rowEl) : null;
    if (source.pinned) {
      const from = railData.pins.indexOf(source.id);
      const at = Math.max(0, Math.min(railData.pins.length - 1, from >= 0 && from < spot ? spot - 1 : spot));
      if (at === from) {
        return { key, change: null, label: null, line };
      }

      return { key, change: { op: ChatRailOp.ReorderPins, id: source.id, at }, label: 'Move pinned', line };
    }
    const at = Math.max(0, Math.min(index, spot));

    return { key, change: { op: ChatRailOp.Pin, id: source.id, at }, label: 'Pin on top', line };
  }

  function resolveDrop(source: DragSource, el: HTMLElement | null, clientY: number): DragTarget {
    const rowEl = el?.closest<HTMLElement>('[data-rail-row]') ?? null;
    const zoneEl = el?.closest<HTMLElement>('[data-rail-pinned-zone]') ?? null;
    const inList = el?.closest('.chat-list') !== null && el?.closest('.chat-list') !== undefined;
    if (zoneEl) {
      return pinDrop(source, 0, null, clientY);
    }
    if (rowEl?.dataset.rowPinned === 'true') {
      return pinDrop(source, 0, rowEl, clientY);
    }
    if (rowEl?.dataset.railRow === 'group' && source.kind === 'chat') {
      const groupId = rowEl.dataset.rowId ?? '';
      const label = rowEl.dataset.rowLabel ?? 'group';
      if (source.groupId === groupId) {
        return { key: `group:${groupId}`, change: null, label: null, line: null };
      }

      return { key: `group:${groupId}`, change: { op: ChatRailOp.Put, chat: source.id, group: groupId }, label: `Add to ${label}`, line: null };
    }
    if (rowEl?.dataset.railRow === 'chat' && source.kind === 'chat') {
      const targetId = rowEl.dataset.rowId ?? '';
      const targetGroup = rowEl.dataset.rowGroup || null;
      const label = rowEl.dataset.rowLabel ?? '';
      if (targetGroup) {
        const rows = groupRows(targetGroup);
        const slot = slotAt(rows, clientY, rowEl);
        const line = lineFor(rows, slot, rowEl);
        const group = railData.groups.find((one) => one.id === targetGroup);
        const groupName = group?.name ?? rowEl.dataset.rowGroupLabel ?? 'group';
        if (source.groupId === targetGroup) {
          const from = group?.chats.indexOf(source.id) ?? -1;
          const at = Math.max(0, Math.min((group?.chats.length ?? 1) - 1, from >= 0 && from < slot ? slot - 1 : slot));
          if (at === from) {
            return { key: `chat:${targetId}`, change: null, label: null, line: null };
          }

          return { key: `chat:${targetId}`, change: { op: ChatRailOp.Reorder, group: targetGroup, chat: source.id, at }, label: `Move in ${groupName}`, line };
        }
        const at = Math.min(slot, group?.chats.length ?? slot);

        return { key: `chat:${targetId}`, change: { op: ChatRailOp.Put, chat: source.id, group: targetGroup, at }, label: `Add to ${groupName}`, line };
      }
      if (targetId === source.id) {
        return { key: `chat:${targetId}`, change: null, label: null, line: null };
      }

      return { key: `chat:${targetId}`, change: { op: ChatRailOp.Join, chat: source.id, target: targetId }, label: `New group with ${label}`, line: null };
    }
    if (!inList) {
      return { key: null, change: null, label: null, line: null };
    }
    if (source.kind === 'chat' && source.groupId) {
      return { key: 'out', change: { op: ChatRailOp.TakeOut, chat: source.id }, label: 'Take out of group', line: null };
    }
    if (source.pinned) {
      return { key: 'out', change: { op: ChatRailOp.Unpin, id: source.id }, label: 'Unpin', line: null };
    }

    return { key: null, change: null, label: null, line: null };
  }

  function autoScroll(clientY: number) {
    const el = listEl;
    if (!el) {
      return;
    }
    const box = el.getBoundingClientRect();
    if (box.height <= 0) {
      return;
    }
    if (clientY < box.top + SCROLL_EDGE_PX) {
      el.scrollTop = Math.max(0, el.scrollTop - DRAG_SCROLL_PX);
    } else if (clientY > box.bottom - SCROLL_EDGE_PX) {
      el.scrollTop += DRAG_SCROLL_PX;
    }
  }

  function clearDrag() {
    const held = dragCapture;
    dragCapture = null;
    if (held) {
      try {
        held.el.hasPointerCapture?.(held.id) && held.el.releasePointerCapture?.(held.id);
      } catch {
        dragCapture = null;
      }
    }
    drag = null;
    dragTarget = null;
    dragAt = { x: 0, y: 0 };
  }

  function startRowDrag(event: PointerEvent, source: DragSource) {
    if (!open || event.button > 0) {
      return;
    }
    const target = event.target;
    if (target instanceof Element) {
      const button = target.closest('button, input');
      if (button && !button.matches('.chat-item, .scene-member-main')) {
        return;
      }
    }
    pendingDrag = { pointerId: event.pointerId ?? 0, x: event.clientX, y: event.clientY, source, el: event.currentTarget instanceof Element ? event.currentTarget : null };
  }

  function rowPointerMove(event: PointerEvent) {
    if (!pendingDrag && !drag) {
      return;
    }
    if (pendingDrag && !drag) {
      if (Math.hypot(event.clientX - pendingDrag.x, event.clientY - pendingDrag.y) < DRAG_START_PX) {
        return;
      }
      const started = pendingDrag;
      drag = started.source;
      pendingDrag = null;
      if (started.el) {
        try {
          started.el.setPointerCapture?.(started.pointerId);
          dragCapture = { el: started.el, id: started.pointerId };
        } catch {
          dragCapture = null;
        }
      }
    }
    if (!drag) {
      return;
    }
    event.preventDefault?.();
    dragAt = { x: event.clientX, y: event.clientY };
    autoScroll(event.clientY);
    const el = railTargetAt(event.clientX, event.clientY, event.target);
    dragTarget = resolveDrop(drag, el, event.clientY);
  }

  function rowPointerUp(event?: PointerEvent) {
    if (drag) {
      const change = dragTarget?.change ?? null;
      clearDrag();
      pendingDrag = null;
      suppressClick = true;
      setTimeout(() => (suppressClick = false), 0);
      change && changeRail(change);
      return;
    }
    if (pendingDrag && event) {
      pendingDrag = null;
    }
  }

  function cancelRowDrag(): boolean {
    if (!drag && !pendingDrag) {
      return false;
    }
    clearDrag();
    pendingDrag = null;
    suppressClick = true;
    setTimeout(() => (suppressClick = false), 0);

    return true;
  }

  const chatSource = (chat: AllChat, row: RailRow<AllChat>, pinned: boolean, groupId?: string): DragSource => ({ kind: 'chat', id: chat.chat, ...(groupId && { groupId }), pinned, row });
  const groupSource = (row: RailGroupRow<AllChat>): DragSource => ({ kind: 'group', id: row.groupId, pinned: pinSet.has(row.groupId), row });

  const ghostOf = (source: DragSource): { title: string; chat: AllChat | null; row: RailRow<AllChat> } => {
    if (source.kind === 'group') {
      const row = source.row as RailGroupRow<AllChat>;

      return { title: row.title, chat: null, row: source.row };
    }
    const chat = (source.row as RailRow<AllChat> & { kind: SceneRowKind.Chat }).chat;

    return { title: titleOf(chat), chat, row: source.row };
  };

  $effect(() => {
    if (renaming) {
      renameField?.focus();
    }
  });

  $effect(() => {
    if (renamingGroup) {
      groupField?.focus();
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
    menu && !target.closest('[data-testid=rail-chat-menu], [data-testid=rail-group-menu], [data-testid=rail-chat-more], [data-testid=rail-group-more]') && (menu = null);
  }

  function windowUp(event: PointerEvent) {
    railDragEnd(event);
    rowPointerUp(event);
  }

  function windowCancel() {
    railDragEnd();
    clearDrag();
    pendingDrag = null;
  }

  const MENU_STEPS: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };

  function keyedMenu(node: HTMLElement, _pick: MenuState['pick']) {
    const opener = document.activeElement;
    const items = () => [...node.querySelectorAll<HTMLElement>('[role=menuitem]')];
    const heard = (event: KeyboardEvent) => {
      const step = MENU_STEPS[event.key];
      if (!step) {
        return;
      }
      event.preventDefault();
      const all = items();
      const at = all.indexOf(document.activeElement as HTMLElement);
      all[(at + step + all.length) % all.length]?.focus();
    };
    node.addEventListener('keydown', heard);
    items()[0]?.focus();

    return {
      update: () => {
        !node.contains(document.activeElement) && items()[0]?.focus();
      },
      destroy: () => {
        node.removeEventListener('keydown', heard);
        const lost = document.activeElement === document.body || node.contains(document.activeElement);
        lost && opener instanceof HTMLElement && opener.focus();
      }
    };
  }

  function windowKey(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      if (cancelRowDrag()) {
        event.preventDefault();
        return;
      }
      closePop();
      adding = false;
    }
    shortcut(event);
  }
</script>

<svelte:window bind:innerWidth={viewportW} onpointerdown={outside} onpointermove={rowPointerMove} onpointerup={windowUp} onpointercancel={windowCancel} onblur={windowCancel} onkeydown={windowKey} />

{#snippet settingsButton()}
  {#if onsettings}<RailTip label="Settings"><button type="button" class="me" aria-label="Settings" data-testid="rail-settings" onclick={() => (phonePanel?.close(), (face = false), onsettings())}><Settings size={18} /></button></RailTip>{/if}
{/snippet}

{#snippet usageButton()}
  {#if ring}
    <RailTip label={ringName(ring)}>
      <button type="button" class="me" aria-label={ringName(ring)} aria-haspopup="dialog" aria-expanded={usageOpen} data-testid="rail-usage" data-tone={ring.tone} onclick={() => onusage?.()}>
        <svg class="ring" viewBox="0 0 20 20" fill="none" stroke-width="2.6" aria-hidden="true"><circle cx="10" cy="10" r="7.5" stroke="#262626" /><circle class="fill" cx="10" cy="10" r="7.5" pathLength="100" stroke-dasharray={ringArc(ring.percent)} transform="rotate(-90 10 10)" stroke-linecap="round" /></svg>
      </button>
    </RailTip>
  {/if}
{/snippet}

{#snippet groupFaces(row: RailGroupRow<AllChat>, liveKey: string, size: number)}
  <span class="faces" class:pair={row.chats.length === 2} class:trio={row.chats.length === 3} style:--cell="{size}px" data-testid="rail-group-faces" data-count={row.chats.length}>
    {#each row.faces as chat (chatKey(chat))}
      <span class="group-face"><FeegoMark {size} look={chatLook(chat)} life={liveKey === `chat:${chat.chat}` || liveKey === `group:${row.groupId}` ? Life.Alive : Life.Still} /></span>
    {/each}
    {#if row.extra > 0}
      <span class="faces-more" data-testid="rail-group-more-count">+{row.extra}</span>
    {/if}
  </span>
{/snippet}

{#snippet chatRow(chat: AllChat, pinned: boolean, groupId: string | null, groupName: string, child: boolean)}
  {@const key = chatKey(chat)}
  {@const dragKey = `chat:${chat.chat}`}
  {#if renaming === key}
    {#if child}
      <div class="scene-member editing">
        <input class="rename-input" bind:this={renameField} bind:value={draft} aria-label="Chat name" data-testid="rail-chat-rename-input" onblur={commitRename} onkeydown={renameKey} />
      </div>
    {:else}
      <div class="chat-row editing">
        <input class="rename-input" bind:this={renameField} bind:value={draft} aria-label="Chat name" data-testid="rail-chat-rename-input" onblur={commitRename} onkeydown={renameKey} />
      </div>
    {/if}
  {:else if child}
    <div
      class="chat-row child-row has-actions"
      class:off={offOf(chat)}
      class:quiet={offOf(chat)}
      class:ghost={drag?.kind === 'chat' && drag.id === chat.chat}
      class:drop={dragTarget?.key === dragKey}
      data-offline={offOf(chat) ? 'true' : undefined}
      data-testid="rail-group-chat"
      data-chat={chat.chat}
      data-project={chat.project}
      data-rail-row="chat"
      data-row-id={chat.chat}
      data-row-label={titleOf(chat)}
      data-row-group={groupId ?? undefined}
      data-row-group-label={groupName}
      onpointerdown={(event) => startRowDrag(event, chatSource(chat, { kind: SceneRowKind.Chat, chat }, false, groupId ?? undefined))}
      oncontextmenu={(event) => openMenu(event, chat, groupId ? rowFromGroup(groupId) : undefined)}
      onkeydown={(event) => menuKey(event, (at) => openMore(at, chat, groupId ? rowFromGroup(groupId) : undefined))}
    >
      <button type="button" class="scene-member-main chat-item" aria-label={`${titleOf(chat)}, ${metaOf(chat)}`} data-testid="rail-chat" data-chat={chat.chat} data-project={chat.project} onpointerenter={() => hoverOn(key)} onpointerleave={() => hoverOff(key)} onfocus={() => focusOn(key)} onblur={() => focusOff(key)} onfocusin={() => focusOn(key)} onfocusout={() => focusOff(key)} onclick={() => pick(chat)}>
        <FeegoMark size={FACE_PX} look={chatLook(chat)} life={active === key ? Life.Alive : Life.Still} />
        <span class="chat-text">
          <span class="chat-title">{titleOf(chat)}</span>
          <span class="chat-meta">{metaOf(chat)}</span>
        </span>
        <span class="chat-side">
          {#if chat.state === ChatState.Working}<span class="ind working" role="img" aria-label="Working" data-testid="chat-dot" data-state={chat.state}></span>
          {:else if chat.state === ChatState.Waiting}<span class="ind waiting" role="img" aria-label="Waiting for you" data-testid="chat-dot" data-state={chat.state}></span>
          {:else}<span class="chat-time">{agoOf(Date.now(), chat.updatedAt)}</span>{/if}
        </span>
      </button>
      <span class="chat-acts">
        <button type="button" class="chat-more" aria-label="Chat actions" data-testid="rail-chat-more" onclick={(event) => openMore(event, chat, groupId ? rowFromGroup(groupId) : undefined)}>…</button>
      </span>
    </div>
  {:else}
    <div
      class="chat-row has-actions"
      class:pinned-row={pinned}
      class:off={offOf(chat)}
      class:quiet={offOf(chat)}
      class:ghost={drag?.kind === 'chat' && drag.id === chat.chat}
      class:drop={dragTarget?.key === dragKey}
      class:out={dragTarget?.key === 'out' && drag?.kind === 'chat' && drag.id === chat.chat}
      data-offline={offOf(chat) ? 'true' : undefined}
      data-testid="rail-chat-row"
      data-rail-row="chat"
      data-row-id={chat.chat}
      data-row-label={titleOf(chat)}
      data-row-pinned={pinned ? 'true' : undefined}
      onpointerenter={() => hoverOn(key)}
      onpointerleave={() => hoverOff(key)}
      onfocusin={() => focusOn(key)}
      onfocusout={() => focusOff(key)}
      onpointerdown={(event) => startRowDrag(event, chatSource(chat, { kind: SceneRowKind.Chat, chat }, pinned))}
      oncontextmenu={(event) => openMenu(event, chat)}
      onkeydown={(event) => menuKey(event, (at) => openMore(at, chat))}
    >
      <button type="button" class="chat-item" class:current={current(chat)} aria-current={current(chat) ? 'true' : 'false'} aria-label={`${titleOf(chat)}, ${metaOf(chat)}`} data-testid="rail-chat" data-chat={chat.chat} data-project={chat.project} onpointerenter={() => hoverOn(key)} onpointerleave={() => hoverOff(key)} onfocus={() => focusOn(key)} onblur={() => focusOff(key)} onfocusin={() => focusOn(key)} onfocusout={() => focusOff(key)} onclick={() => pick(chat)}>
        <FeegoMark size={FACE_PX} look={chatLook(chat)} life={active === key ? Life.Alive : Life.Still} />
        <span class="chat-text"><span class="chat-title">{titleOf(chat)}</span><span class="chat-meta">{metaOf(chat)}</span></span>
        <span class="chat-side">
          {#if chat.state === ChatState.Working}<span class="ind working" role="img" aria-label="Working" data-testid="chat-dot" data-state={chat.state}></span>
          {:else if chat.state === ChatState.Waiting}<span class="ind waiting" role="img" aria-label="Waiting for you" data-testid="chat-dot" data-state={chat.state}></span>
          {:else}<span class="chat-time">{agoOf(Date.now(), chat.updatedAt)}</span>{/if}
        </span>
      </button>
      {#if pinned}
        <button type="button" class="row-pin on" aria-label="Unpin" title="Unpin" data-testid="rail-chat-row-unpin" onclick={(event) => unpinButton(event, chat.chat)}><Pin size={14} /></button>
      {/if}
      <span class="chat-acts">
        {#if inView(chat)}
          <button type="button" class="chat-act" aria-label="Open beside" title="Open beside" data-testid="rail-chat-row-beside" onclick={() => openAtSide(chat)}><Columns2 size={14} /></button>
          <button type="button" class="chat-act" aria-label="Float over the page" title="Float over the page" data-testid="rail-chat-row-float" onclick={() => openFloating(chat)}><PictureInPicture2 size={14} /></button>
        {/if}
        <button type="button" class="chat-more" aria-label="Chat actions" data-testid="rail-chat-more" onclick={(event) => openMore(event, chat)}>…</button>
      </span>
    </div>
  {/if}
{/snippet}

{#snippet groupRow(row: RailGroupRow<AllChat>, pinned: boolean)}
  {@const key = rowKey(row)}
  {@const expanded = groupExpanded(row.groupId)}
  <div
    class="chat-row group-row scene-row"
    class:ghost={drag?.kind === 'group' && drag.id === row.groupId}
    class:drop={dragTarget?.key === key}
    role="group"
    data-testid="rail-group-row"
    data-group={row.groupId}
    data-rail-row="group"
    data-row-id={row.groupId}
    data-row-label={row.title}
    data-row-pinned={pinned ? 'true' : undefined}
    onkeydown={(event) => (groupKeydown(event, row.groupId), menuKey(event, (at) => openGroupMore(at, row)))}
    onpointerenter={() => hoverOn(key)}
    onpointerleave={() => hoverOff(key)}
    onfocusin={() => focusOn(key)}
    onfocusout={() => focusOff(key)}
    onpointerdown={(event) => startRowDrag(event, groupSource(row))}
    oncontextmenu={(event) => openGroupMenu(event, row)}
  >
    {#if renamingGroup === row.groupId}
      <div class="chat-row editing">
        <input class="rename-input" bind:this={groupField} bind:value={groupDraft} maxlength={GROUP_NAME_MAX} aria-label="Group name" data-testid="rail-group-rename-input" onblur={commitGroupRename} onkeydown={groupRenameKey} />
      </div>
    {:else}
      <div class="scene-head" class:expanded>
        <button type="button" class="chat-item group-item" class:current={groupOn(row)} aria-current={groupOn(row) ? 'true' : 'false'} aria-label={groupLabel(row)} title={row.title} data-testid="rail-group" data-group={row.groupId} data-project={row.project} onkeydown={(event) => groupKeydown(event, row.groupId)} onclick={() => pickGroup(row)}>
          {@render groupFaces(row, key, GROUP_FACE_PX)}
          <span class="chat-text">
            <span class="chat-title">{row.title}</span>
            <span class="chat-meta group-projects">
              {#each projectTabs(row) as tab (tab.key)}
                <span class="project-tab" data-testid="rail-group-project" data-project={tab.key}>
                  {#if tab.icon}<img src={tab.icon} alt="" />{:else}<em>{(tab.name[0] ?? '?').toUpperCase()}</em>{/if}<span>{tab.name}</span>
                </span>
              {/each}
            </span>
          </span>
          <span class="chat-side">
            {#if row.state === ChatState.Waiting}<span class="ind waiting" role="img" aria-label="Waiting for you" data-testid="chat-dot" data-state={row.state}></span>
            {:else if row.state === ChatState.Working}<span class="ind working" role="img" aria-label="Working" data-testid="chat-dot" data-state={row.state}></span>
            {:else}<span class="chat-time">{agoOf(Date.now(), row.updatedAt)}</span>{/if}
          </span>
        </button>
        <span class="group-tools">
          {#if pinned}<button type="button" class="chat-act row-pin on" aria-label="Unpin" title="Unpin" data-testid="rail-group-row-unpin" onclick={(event) => unpinButton(event, row.groupId)}><Pin size={12} /></button>{/if}
          <button type="button" class="chat-more" aria-label="Group actions" data-testid="rail-group-more" onclick={(event) => openGroupMore(event, row)}>…</button>
          <button type="button" class="scene-toggle" aria-label={expanded ? 'Hide chats' : 'Show chats'} aria-expanded={expanded} data-testid="rail-group-toggle" onkeydown={(event) => groupKeydown(event, row.groupId)} onclick={(event) => (event.stopPropagation(), toggleGroup(row.groupId))}><ChevronRight size={14} /></button>
        </span>
      </div>
      {#if expanded}
        <div class="scene-members" data-testid="rail-group-chats">
          {#each row.chats as chat (chatKey(chat))}
            {@render chatRow(chat, false, row.groupId, row.name ?? row.title, true)}
          {/each}
        </div>
      {/if}
    {/if}
  </div>
{/snippet}

<Tooltip.Provider delayDuration={400}>
  <nav class="rail" class:open class:dragging={draggingRail} aria-label="Chats" data-testid="side-rail" style:width={open ? `${shownWidth}px` : undefined}>
    <div class="drag-top" aria-hidden="true"></div>
    <div class="inner">
      {#if open}
        <div class="rail-head">
          {#if drag}<div class="pin-zone" class:on={dragTarget?.key === 'pin'} data-testid="rail-pinned-zone" data-rail-pinned-zone>Pin to top</div>{/if}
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
        {#if oninbox}
          <button type="button" class="open-project inbox" aria-label={inbox > 0 ? `Inbox, ${inbox} waiting` : 'Inbox'} data-testid="rail-inbox" onclick={oninbox}><InboxIcon size={16} /><span>Inbox</span>{#if inbox > 0}<b class="inbox-count">{inbox}</b>{/if}</button>
        {/if}
        <div class="chat-list" class:drag-on={drag !== null} data-testid="rail-chats" bind:this={listEl}>
          {#if archivedOnly}
            <button type="button" class="show-more back-to-chats" data-testid="rail-back-to-chats" onclick={() => (archivedOnly = false)}>back to chats</button>
            {#if olderRows.length > 0}
              <h3 class="rail-label" data-testid="rail-older-label">Older</h3>
              {#each olderRows as row (rowKey(row))}
                {#if row.kind === SceneRowKind.Chat}
                  {@render chatRow(row.chat, false, null, '', false)}
                {:else}
                  {@render groupRow(row, false)}
                {/if}
              {/each}
            {/if}
            {#if archivedRest.length > 0}
              <h3 class="rail-label" data-testid="rail-archived-label">Archived</h3>
              {#each archivedRest as row (rowKey(row))}
                {#if row.kind === SceneRowKind.Chat}
                  {@render chatRow(row.chat, pinSet.has(row.chat.chat), null, '', false)}
                {:else}
                  {@render groupRow(row, pinSet.has(row.groupId))}
                {/if}
              {/each}
            {/if}
            {#if olderRows.length === 0 && archivedRest.length === 0}<p class="list-empty">no chats match</p>{/if}
          {:else}
            {#if liveRows.pinned.length > 0}
              <h3 class="rail-label" data-testid="rail-pinned-label" data-rail-pinned-zone>Pinned</h3>
              {#each liveRows.pinned as row (rowKey(row))}
                {#if row.kind === SceneRowKind.Chat}
                  {@render chatRow(row.chat, true, null, '', false)}
                {:else}
                  {@render groupRow(row, true)}
                {/if}
              {/each}
              <h3 class="rail-label" data-testid="rail-chats-label">Chats</h3>
            {/if}
            {#each restRows as row (rowKey(row))}
              {#if row.kind === SceneRowKind.Chat}
                {@render chatRow(row.chat, false, null, '', false)}
              {:else}
                {@render groupRow(row, false)}
              {/if}
            {/each}
            {#if more > 0}
              <button type="button" class="show-more" data-testid="rail-more" onclick={() => (limit += PAGE_ROWS)}>show more</button>
            {/if}
            {#if !searchActive && olderCount > 0}
              <button type="button" class="show-more older-more" data-testid="rail-older" onclick={() => ((query = ''), (archivedOnly = true))}>{olderCount} older {olderCount === 1 ? 'chat' : 'chats'}</button>
            {/if}
            {#if showOther && !searchElsewhere}<button type="button" class="show-more elsewhere" data-testid="rail-search-elsewhere" onclick={() => (searchElsewhere = true)}>{elsewhere.length} in other projects</button>{:else if liveChats.length === 0}<p class="list-empty">no chats match</p>{/if}
          {/if}
        </div>
        <div class="rail-bottom">
          {#if bridge}<button type="button" class="open-project" aria-label="Open project" aria-expanded={adding} data-testid="rail-open-project" onclick={add}><Folder size={15} /><span>open project</span></button>{/if}
          <div class="rail-icons row">
            {@render usageButton()}
            {#if onconnect}<RailTip label="Connect apps"><button type="button" class="me" aria-label="Connect apps" data-testid="rail-connectors" onclick={() => (phonePanel?.close(), (face = false), onconnect())}><Blocks size={18} /></button></RailTip>{/if}
            <PhonePanel bind:this={phonePanel} {pairing} account={accountState} {onpair} {onsignin} onopen={() => ((face = false), closePop())} />
            {@render settingsButton()}
            <RailTip label={account ?? 'Sign in'}><button type="button" class="me" class:quiet={!account} aria-label="Account" data-testid="rail-account" aria-expanded={face} onclick={() => (phonePanel?.close(), (face = !face))}>{#if account}<PersonFace name={account} />{:else}<CircleUser size={20} />{/if}</button></RailTip>
          </div>
        </div>
      {:else}
        <div class="logo" data-testid="rail-logo"><RailTip label="Feega menu">{@render logo(LogoPlace.Rail)}</RailTip></div>
        {#if oninbox}
          <RailTip label={inbox > 0 ? `Inbox, ${inbox} waiting` : 'Inbox'}><button type="button" class="me inbox-tile" aria-label={inbox > 0 ? `Inbox, ${inbox} waiting` : 'Inbox'} data-testid="rail-inbox" onclick={oninbox}><InboxIcon size={18} />{#if inbox > 0}<b class="inbox-count">{inbox}</b>{/if}</button></RailTip>
        {/if}
        <div class="face-list" data-testid="rail-chats">
          {#each [...closedRows.pinned, ...closedRest] as row (rowKey(row))}
            {#if row.kind === SceneRowKind.Chat}
              {@const chat = row.chat}
              {@const on = current(chat)}
              {@const key = chatKey(chat)}
              {@const pinned = pinSet.has(chat.chat)}
              <RailTip label={`${titleOf(chat)}, ${chat.projectName || 'no project'}`}>
                <button type="button" class="face-tile" class:current={on} class:off={offOf(chat)} class:quiet={offOf(chat)} aria-label={`${titleOf(chat)}, ${chat.computer ? metaOf(chat) : (chat.projectName || 'no project')}`} aria-pressed={on} data-offline={offOf(chat) ? 'true' : undefined} data-testid="rail-chat" data-chat={chat.chat} data-project={chat.project} onpointerenter={() => hoverOn(key)} onpointerleave={() => hoverOff(key)} onfocus={() => focusOn(key)} onblur={() => focusOff(key)} onfocusin={() => focusOn(key)} onfocusout={() => focusOff(key)} oncontextmenu={(event) => openMenu(event, chat)} onkeydown={(event) => menuKey(event, (at) => openMore(at, chat))} onclick={() => pick(chat)}>
                  <FeegoMark size={FACE_PX} look={chatLook(chat)} life={active === key ? Life.Alive : Life.Still} />
                  {#if chat.state === ChatState.Working}<span class="ind working" role="img" aria-label="Working" data-testid="chat-dot" data-state={chat.state}></span>
                  {:else if chat.state === ChatState.Waiting}<span class="ind waiting" role="img" aria-label="Waiting for you" data-testid="chat-dot" data-state={chat.state}></span>{/if}
                  {#if chat.icon}<span class="face-app"><img src={chat.icon} alt="" /></span>{/if}
                  {#if pinned}<span class="face-pin"><Pin size={9} /></span>{/if}
                </button>
              </RailTip>
            {:else}
              {@const on = groupOn(row)}
              {@const key = rowKey(row)}
              <RailTip label={`${row.title}, ${row.lead.projectName || 'no project'}`}>
                <button type="button" class="face-tile scene-tile group-tile" class:current={on} aria-label={`${row.title}, ${row.lead.projectName || 'no project'}`} aria-pressed={on} title={row.title} data-testid="rail-group" data-group={row.groupId} data-project={row.project} onpointerenter={() => hoverOn(key)} onpointerleave={() => hoverOff(key)} onfocus={() => focusOn(key)} onblur={() => focusOff(key)} onfocusin={() => focusOn(key)} onfocusout={() => focusOff(key)} oncontextmenu={(event) => openGroupMenu(event, row)} onkeydown={(event) => menuKey(event, (at) => openGroupMore(at, row))} onclick={() => pickGroup(row)}>
                  {@render groupFaces(row, key, TILE_FACE_PX)}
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
          {@render settingsButton()}
          <RailTip label={account ?? 'Sign in'}><button type="button" class="me" class:quiet={!account} aria-label="Account" data-testid="rail-account" aria-expanded={face} onclick={() => (phonePanel?.close(), (face = !face))}>{#if account}<PersonFace name={account} />{:else}<CircleUser size={20} />{/if}</button></RailTip>
        </div>
      {/if}
    </div>
    {#if open}<div class="edge" role="separator" tabindex="0" aria-orientation="vertical" aria-label="Resize sidebar" aria-valuenow={shownWidth} aria-valuemin={RAIL_MIN_PX} aria-valuemax={railMax(viewportW)} data-testid="rail-edge" onpointerdown={railDragStart} onpointermove={railDragMove} onpointerup={railDragEnd} onpointercancel={railDragEnd} onlostpointercapture={railDragEnd} ondblclick={resetRail} onkeydown={railKey}></div>{/if}
  </nav>
</Tooltip.Provider>

{#if drag}
  {@const ghost = ghostOf(drag)}
  <div class="held" data-testid="rail-drag-ghost" style:left="{dragAt.x + 12}px" style:top="{dragAt.y + 12}px">
    <div class="chat-row ghost-row">
      {#if ghost.chat}
        <FeegoMark size={FACE_PX} look={chatLook(ghost.chat)} life={Life.Still} />
      {:else if ghost.row.kind === SceneRowKind.Scene}
        {@render groupFaces(ghost.row, '', GROUP_FACE_PX)}
      {/if}
      <span class="chat-text"><span class="chat-title">{ghost.title}</span>{#if dragTarget?.label}<span class="chat-meta">{dragTarget.label}</span>{/if}</span>
    </div>
  </div>
{/if}
{#if drag && dragTarget?.line !== null && dragTarget?.line !== undefined}
  <div class="drop-line" data-testid="rail-drop-line" style:top="{dragTarget.line}px" style:width="{shownWidth - 28}px"></div>
{/if}

{#if menu?.kind === 'chat'}
  {@const chat = menu.chat}
  {@const archived = archivedOf(chat)}
  {@const memberGroup = menu.group ?? (railData.groups.find((one) => one.chats.includes(chat.chat)) ? rowFromGroup(railData.groups.find((one) => one.chats.includes(chat.chat))!.id) : undefined)}
  {@const pinned = pinSet.has(chat.chat)}
  <div class="chat-menu fmenu" role="menu" use:keyedMenu={menu.pick} data-testid="rail-chat-menu" style:left="{menu.x}px" style:top="{menu.y}px" oncontextmenu={(event) => event.preventDefault()}>
    <div class="fm-group">
      <button type="button" class="fm-row" role="menuitem" data-testid="rail-chat-add" onclick={() => addChat(chat)}><Plus size={15} /><span class="fm-name">add chat</span></button>
      {#if inView(chat)}
        <button type="button" class="fm-row" role="menuitem" aria-label="Open beside" data-testid="rail-chat-beside" onclick={() => openAtSide(chat)}><Columns2 size={15} /><span class="fm-name">open beside</span></button>
        <button type="button" class="fm-row" role="menuitem" aria-label="Float over the page" data-testid="rail-chat-float" onclick={() => openFloating(chat)}><PictureInPicture2 size={15} /><span class="fm-name">float</span></button>
      {/if}
      {#if pinned}
        <button type="button" class="fm-row" role="menuitem" aria-label="Unpin chat" data-testid="rail-chat-unpin" onclick={() => unpinRow(chat.chat)}><Pin size={15} /><span class="fm-name">unpin</span></button>
        <button type="button" class="fm-row" role="menuitem" aria-label="Move up" data-testid="rail-chat-up" onclick={() => movePin(chat.chat, -1)}><span class="fm-name">move up</span></button>
        <button type="button" class="fm-row" role="menuitem" aria-label="Move down" data-testid="rail-chat-down" onclick={() => movePin(chat.chat, 1)}><span class="fm-name">move down</span></button>
      {:else if !memberGroup}
        <button type="button" class="fm-row" role="menuitem" aria-label="Pin on top" data-testid="rail-chat-pin" onclick={() => pinTop(chat.chat)}><Pin size={15} /><span class="fm-name">pin on top</span></button>
      {/if}
      {#if memberGroup}
        <button type="button" class="fm-row" role="menuitem" aria-label="Take out of group" data-testid="rail-chat-take-out" onclick={() => takeOut(chat.chat)}><X size={15} /><span class="fm-name">take out of group</span></button>
        <button type="button" class="fm-row" role="menuitem" aria-label="Move up" data-testid="rail-chat-up" onclick={() => moveMember(memberGroup.groupId, chat.chat, -1)}><span class="fm-name">move up</span></button>
        <button type="button" class="fm-row" role="menuitem" aria-label="Move down" data-testid="rail-chat-down" onclick={() => moveMember(memberGroup.groupId, chat.chat, 1)}><span class="fm-name">move down</span></button>
      {:else}
        {#if menu.pick === 'group'}
          <button type="button" class="fm-row" role="menuitem" data-testid="rail-chat-group-back" onclick={() => pickMenu(null)}><span class="fm-name">new group with</span></button>
          {#each candidatesFor([chat.chat]) as option (chatKey(option))}
            <button type="button" class="fm-row" role="menuitem" data-testid="rail-chat-group-option" data-chat={option.chat} onclick={() => joinMenu(option.chat, chat.chat)}>
              <FeegoMark size={18} look={chatLook(option)} life={Life.Still} /><span class="fm-name">{titleOf(option)}</span>
            </button>
          {/each}
        {:else}
          <button type="button" class="fm-row" role="menuitem" aria-label="New group with" data-testid="rail-chat-group-pick" onclick={() => pickMenu('group')}><span class="fm-name">new group with…</span></button>
        {/if}
        {#if menu.pick === 'add'}
          <button type="button" class="fm-row" role="menuitem" data-testid="rail-chat-add-back" onclick={() => pickMenu(null)}><span class="fm-name">add to group</span></button>
          {#each railData.groups.filter((one) => !one.chats.includes(chat.chat)) as group (group.id)}
            <button type="button" class="fm-row" role="menuitem" data-testid="rail-chat-add-option" data-group={group.id} onclick={() => addToGroup(group.id, chat.chat)}>
              <span class="fm-name">{groupTitle(group)}</span>
            </button>
          {/each}
        {:else}
          <button type="button" class="fm-row" role="menuitem" aria-label="Add to group" data-testid="rail-chat-add-pick" onclick={() => pickMenu('add')}><span class="fm-name">add to group…</span></button>
        {/if}
      {/if}
      {#if inView(chat) || chat.computer}
        <button type="button" class="fm-row" role="menuitem" aria-label="Rename chat" data-testid="rail-chat-rename" onclick={() => beginRename(chat)}><Pencil size={15} /><span class="fm-name">rename</span></button>
        {#if inView(chat) && !chat.computer}
          <button type="button" class="fm-row" role="menuitem" aria-label={archived ? 'Unarchive chat' : 'Archive chat'} data-testid="rail-chat-archive" onclick={() => toggleArchive(chat)}><Archive size={15} /><span class="fm-name">{archived ? 'unarchive' : 'archive'}</span></button>
        {/if}
        <button type="button" class="fm-row" role="menuitem" aria-label="Delete chat" data-testid="rail-chat-delete" onclick={() => removeChat(chat)}><Trash2 size={15} /><span class="fm-name">delete</span></button>
      {/if}
    </div>
  </div>
{:else if menu?.kind === 'group'}
  {@const row = menu.group}
  {@const pinned = pinSet.has(row.groupId)}
  <div class="chat-menu fmenu" role="menu" use:keyedMenu={menu.pick} data-testid="rail-group-menu" style:left="{menu.x}px" style:top="{menu.y}px" oncontextmenu={(event) => event.preventDefault()}>
    <div class="fm-group">
      <button type="button" class="fm-row" role="menuitem" data-testid="rail-chat-add" onclick={() => addChat(row.lead)}><Plus size={15} /><span class="fm-name">add chat</span></button>
      <button type="button" class="fm-row" role="menuitem" aria-label="Open all chats" data-testid="rail-group-open" onclick={() => pickGroup(row)}><span class="fm-name">open all {row.chats.length} chats</span></button>
      {#if menu.pick === 'add'}
        <button type="button" class="fm-row" role="menuitem" data-testid="rail-group-add-back" onclick={() => pickMenu(null)}><span class="fm-name">add existing chat</span></button>
        {#each candidatesFor(row.chats.map((chat) => chat.chat)) as option (chatKey(option))}
          <button type="button" class="fm-row" role="menuitem" data-testid="rail-group-add-option" data-chat={option.chat} onclick={() => addToGroup(row.groupId, option.chat)}>
            <FeegoMark size={18} look={chatLook(option)} life={Life.Still} /><span class="fm-name">{titleOf(option)}</span>
          </button>
        {/each}
      {:else}
        <button type="button" class="fm-row" role="menuitem" aria-label="Add an existing chat" data-testid="rail-group-add" onclick={() => pickMenu('add')}><span class="fm-name">add existing chat…</span></button>
      {/if}
      <div class="fm-sep" aria-hidden="true"></div>
      {#each row.chats as chat (chatKey(chat))}
        <button type="button" class="fm-row" role="menuitem" data-testid="rail-group-member" data-chat={chat.chat} onclick={() => pickMember(chat)}>
          <FeegoMark size={18} look={chatLook(chat)} life={Life.Still} /><span class="fm-name">{titleOf(chat)}</span>
        </button>
      {/each}
      <div class="fm-sep" aria-hidden="true"></div>
      {#if pinned}
        <button type="button" class="fm-row" role="menuitem" aria-label="Unpin group" data-testid="rail-group-unpin" onclick={() => unpinRow(row.groupId)}><Pin size={15} /><span class="fm-name">unpin</span></button>
        <button type="button" class="fm-row" role="menuitem" aria-label="Move up" data-testid="rail-group-up" onclick={() => movePin(row.groupId, -1)}><span class="fm-name">move up</span></button>
        <button type="button" class="fm-row" role="menuitem" aria-label="Move down" data-testid="rail-group-down" onclick={() => movePin(row.groupId, 1)}><span class="fm-name">move down</span></button>
      {:else}
        <button type="button" class="fm-row" role="menuitem" aria-label="Pin on top" data-testid="rail-group-pin" onclick={() => pinTop(row.groupId)}><Pin size={15} /><span class="fm-name">pin on top</span></button>
      {/if}
      <button type="button" class="fm-row" role="menuitem" aria-label="Rename group" data-testid="rail-group-rename" onclick={() => beginGroupRename(row)}><Pencil size={15} /><span class="fm-name">rename group</span></button>
      <button type="button" class="fm-row" role="menuitem" aria-label="Ungroup" data-testid="rail-group-ungroup" onclick={() => ungroup(row.groupId)}><X size={15} /><span class="fm-name">ungroup</span></button>
    </div>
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
    position: relative;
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

  .chat-menu .fm-row {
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

  .chat-menu .fm-row:hover,
  .chat-menu .fm-row:focus-visible {
    outline: none;
    background: var(--sh-hover, #242424);
  }

  .chat-menu :global(svg) {
    flex: none;
    width: 15px;
    height: 15px;
    color: var(--ui-text-2, #a09b92);
  }

  .chat-menu .fm-name {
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

  .open-project.inbox {
    flex: none;
    height: 36px;
    margin-bottom: 8px;
    color: var(--ui-text, #f1efe9);
  }

  .inbox-count {
    min-width: 20px;
    margin-left: auto;
    padding: 0 6px;
    border-radius: 999px;
    background: #1f5eff;
    color: #fff;
    font-size: 12px;
    font-weight: 600;
    line-height: 18px;
    text-align: center;
  }

  .me.inbox-tile {
    position: relative;
    flex: none;
    width: 36px;
    height: 36px;
    margin: 2px 0;
    border-radius: 10px;
  }

  .me.inbox-tile:hover {
    background: #171717;
  }

  .inbox-tile .inbox-count {
    position: absolute;
    top: 0;
    right: -1px;
    box-sizing: border-box;
    min-width: 16px;
    padding: 0 4px;
    font-size: 11px;
    line-height: 16px;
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

  .faces {
    display: grid;
    flex: none;
    grid-template: repeat(2, var(--cell)) / repeat(4, calc(var(--cell) / 2));
  }

  .group-face,
  .faces-more {
    display: grid;
    grid-column: span 2;
    place-items: center;
    min-width: 0;
  }

  .group-face:only-child {
    grid-area: 1 / 1 / span 2 / span 4;
  }

  .pair .group-face:first-child {
    grid-column: 3 / span 2;
  }

  .pair .group-face:last-child {
    grid-area: 2 / 1 / auto / span 2;
  }

  .trio .group-face:first-child {
    grid-column: 2 / span 2;
  }

  .trio .group-face:nth-child(2) {
    grid-column: 1 / span 2;
  }

  .faces-more {
    border-radius: 50%;
    background: var(--sh-raised, #303030);
    color: var(--ui-text-2, #a09b92);
    font-size: 9px;
    line-height: 1;
  }

  .group-projects {
    display: flex;
    gap: 8px;
  }

  .project-tab {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
    color: var(--ui-text-3, #8b877f);
    font-size: 11px;
    line-height: 15px;
  }

  .project-tab span {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .project-tab img,
  .project-tab em {
    width: 13px;
    height: 13px;
    border-radius: 3px;
  }

  .project-tab img {
    object-fit: contain;
  }

  .project-tab em {
    display: grid;
    flex: none;
    place-items: center;
    background: #3a3a3a;
    color: var(--ui-text, #f1efe9);
    font: 600 9px/13px sans-serif;
    font-style: normal;
  }

  .group-row .chat-item {
    padding-right: 36px;
  }

  .scene-head:hover .group-item,
  .scene-head:focus-within .group-item {
    padding-right: 64px;
  }

  .scene-head:hover .chat-side,
  .scene-head:focus-within .chat-side,
  .scene-head.expanded .chat-side {
    display: none;
  }

  .scene-head:not(:hover, :focus-within) .chat-more,
  .scene-head:not(:hover, :focus-within) .row-pin {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  .group-tools {
    position: absolute;
    top: 50%;
    right: 6px;
    display: flex;
    align-items: center;
    gap: 2px;
    transform: translateY(-50%);
  }

  .group-tools .scene-toggle {
    position: static;
    opacity: 1;
    transform: none;
  }

  .group-tools .chat-more,
  .group-tools .row-pin {
    position: static;
    transform: none;
  }

  .row-pin {
    position: absolute;
    top: 50%;
    right: 10px;
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    padding: 0;
    border: 0;
    border-radius: 8px;
    background: none;
    color: var(--ui-text-2, #a09b92);
    cursor: pointer;
    transform: translateY(-50%);
  }

  .row-pin.on {
    color: var(--ui-text, #f1efe9);
  }

  .row-pin:hover {
    background: #262626;
    color: var(--ui-text, #f1efe9);
  }

  .pinned-row .chat-item {
    padding-right: 42px;
  }

  .chat-row.has-actions:hover .row-pin,
  .chat-row.has-actions:focus-within .row-pin {
    opacity: 0;
  }

  .chat-row.child-row {
    width: calc(100% - 18px);
    margin-left: 18px;
  }

  .child-row .chat-item {
    min-height: 44px;
    padding-right: 10px;
  }

  .chat-row.drop .chat-item {
    background: #242424;
    box-shadow: inset 0 0 0 1.5px #2b5cff;
  }

  .chat-row.ghost {
    opacity: 0.3;
  }

  .chat-row.out .chat-item {
    opacity: 0.55;
  }

  .chat-row.off .chat-item,
  .chat-row.off .scene-member-main,
  .chat-row.quiet .chat-item,
  .chat-row.quiet .scene-member-main,
  .face-tile.off,
  .face-tile.quiet {
    opacity: 0.55;
  }

  .rail-label {
    flex: none;
    margin: 0;
    padding: 8px 8px 4px;
    color: var(--ui-text-3, #8b877f);
    font-size: 12px;
    font-weight: 500;
  }

  .pin-zone {
    position: absolute;
    z-index: 3;
    inset: 0;
    display: grid;
    place-items: center;
    border-radius: 10px;
    background: #1b1b1b;
    color: var(--ui-text-2, #a09b92);
    font-size: 12px;
  }

  .pin-zone.on {
    background: #242424;
    box-shadow: inset 0 0 0 1.5px #2b5cff;
    color: var(--ui-text, #f1efe9);
  }

  .older-more,
  .back-to-chats {
    color: var(--ui-text-3, #8b877f);
  }

  .back-to-chats {
    text-align: left;
    padding: 0 8px;
  }

  .held {
    position: fixed;
    z-index: 100;
    width: 244px;
    padding: 4px;
    border-radius: 12px;
    background: #2c2c2c;
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.5);
    color: var(--ui-text, #f1efe9);
    pointer-events: none;
  }

  .ghost-row {
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
  }

  .ghost-row .chat-text {
    min-width: 0;
  }

  .drop-line {
    position: fixed;
    left: 14px;
    z-index: 99;
    height: 2px;
    border-radius: 1px;
    background: #2b5cff;
    pointer-events: none;
  }

  .chat-menu {
    width: 216px;
  }

  .chat-menu .fm-sep {
    height: 1px;
    margin: 4px 8px;
    background: var(--ui-divider, rgb(255 255 255 / 0.08));
  }

  .face-tile .face-pin {
    position: absolute;
    top: 1px;
    left: 1px;
    display: grid;
    place-items: center;
    width: 13px;
    height: 13px;
    color: var(--ui-text-2, #a09b92);
  }

  .chat-row.scene-row > .chat-row.editing {
    padding: 6px 8px;
  }
</style>
