<script lang="ts">
  import { Edge, fadesOf, revealTab } from './tab-scroll';
  import type { Snippet } from 'svelte';
  import Columns2 from '@lucide/svelte/icons/columns-2';
  import Check from '@lucide/svelte/icons/check';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import LayoutTemplate from '@lucide/svelte/icons/layout-template';
  import Focus from '@lucide/svelte/icons/component';
  import GitBranchIcon from '@lucide/svelte/icons/git-branch';
  import Plus from '@lucide/svelte/icons/plus';
  import { iconOfOwnTab, ownTabs } from './own-tabs.svelte';
  import { iconOfName } from './view-icons';
  import { fittedTabs, underItem } from './bar-fit';
  import BarItems from './BarItems.svelte';
  import GroupIcon from './GroupIcon.svelte';
  import { RowKind } from './menu-rows';
  import TabActions from './TabActions.svelte';
  import TabRest from './TabRest.svelte';
  import X from '@lucide/svelte/icons/x';
  import { SideTab } from './chat-layout';
  import { kindShown } from './app-state.svelte';
  import { TABS } from './chat-registry.svelte';
  import { holdOpen } from './open-panels';
  import { isNow, view } from './view-actions.svelte';
  import { topBar } from './top-bar.svelte';
  import type { BarDo } from '../agents/top-bar';
  import { boardAt, boardMenu } from './board-tab';
  import { pageMatches, pageMenu, type MenuPage, type MenuRow } from './page-menu';
  import { Piece } from './shell-plan';
  import { studio } from './studio-state.svelte';
  import { Drop } from '../view-places';
  import { tabDrag } from './work-tabs.svelte';
  import { ordered, Pick, type BarTab, type Entry, type TabList, type Tab } from './tab-bar';
  import { bridge, desk } from './desk-state.svelte';
  import { DeskAct, MenuPart, PART_AT, SeatRole, type DeskSeat, type DeskTab } from './project-menu';
  import { inFilter } from './project-filter';
  import { branchShown, openGroups, sharedGroups, shortBranch, shortcutTarget, tabShortcutOf, TabMove, visibleGroups, type FlatTab, type TabGroup, type TabShortcut } from './project-tabs';
  import WorktreeSwitcher from './WorktreeSwitcher.svelte';
  import { PublishMark } from './publish-button';
  import type { TreeRow } from '../messages';
  import { groupMenuOpen } from './group-menu-open.svelte';

  type PageAction = { id: string; label: string; run?: () => void; rows?: { id: string; label: string; run: () => void }[] };
  type AppPick = { name: string; path: string; icon: string | null };

  type Props = {
    pieces: Piece[];
    share: Snippet;
    publish?: Snippet;
    update?: Snippet;
    tabs: BarTab[];
    active: string;
    entries: (kind: SideTab) => Entry[] | null;
    lists: (tab: Tab) => TabList | null;
    focus?: { name: string; on: boolean; show: () => void; close: () => void } | null;
    onselect: (tab: BarTab) => void;
    onclose: (id: string) => void;
    onpin: (id: string) => void;
    onduplicate: (id: string) => void;
    onothers: (id: string) => void;
    onreopen: () => void;
    recent: Tab[];
    onrestore: (id: string) => void;
    onmove: (dragged: string, onto: string) => void;
    onopen: (kind: SideTab, entry: Entry | null) => void;
    onlist: (tab: Tab, key: string, how: Pick) => void;
    cansplit: (id: string, drop: Drop) => boolean;
    onsplit: (id: string, drop: Drop) => void;
    ondetach: (id: string) => void;
    onscatter: (id: string) => void;
    onbar?: (does: BarDo) => void;
    onback?: () => void;
    onforward?: () => void;
    onreload?: () => void;
    pageActions?: PageAction[];
    canback?: boolean;
    canforward?: boolean;
    apps?: AppPick[];
    currentApp?: string | null;
    onpickapp?: (path: string) => void;
    appNow?: { name: string; icon: string | null } | null;
    mainBranch?: string | null;
    publishMark?: PublishMark;
    canPublish?: boolean;
    publishDisabled?: boolean;
    onpublish?: () => void;
    onmanage?: () => void;
    oncompare?: (row: TreeRow) => void;
    hasGit?: boolean;
    seat?: DeskSeat;
  };

  let { pieces, share, publish, update, tabs, active, entries, lists, focus = null, onselect, onclose, onpin, onduplicate, onothers, onreopen, recent, onrestore, onmove, onopen, onlist, cansplit, onsplit, ondetach, onscatter, onbar, onback, onforward, onreload, canback = false, canforward = false, pageActions = [], apps = [], currentApp = null, onpickapp, appNow = null, mainBranch = null, publishMark, canPublish, publishDisabled, onpublish, onmanage, oncompare, hasGit, seat }: Props = $props();

  const markOf = (group: TabGroup): PublishMark => (group.current && publishMark !== undefined ? publishMark : group.publishMark);
  const canPublishOf = (group: TabGroup): boolean => (group.current && canPublish !== undefined ? canPublish : group.canPublish);
  const disabledOf = (group: TabGroup): boolean => (group.current && publishDisabled !== undefined ? publishDisabled : group.publishDisabled);
  const hasGitOf = (group: TabGroup): boolean => (group.current && hasGit !== undefined ? hasGit : group.hasGit);

  const MIDDLE = 1;
  const SPLIT_CODE = 'Backslash';
  const SPLITS = [
    { drop: Drop.Right, id: 'ctx-split', label: 'split right' },
    { drop: Drop.Below, id: 'ctx-split-below', label: 'split below' }
  ];

  const BAR_GAP = 4;
  const BAR_REST = 36;
  const GROUP_GAP = 4;
  const GROUP_FAV = 32;
  const GROUP_FOLDED = 44;
  const GROUP_TAB_GAP = 2;
  const DEFAULT_TAB_PX = 96;
  const fullWidths = new Map<string, number>();
  const widthKey = (tab: BarTab) => `${tab.id}|${tab.title}`;
  const remoteKey = (group: TabGroup, tab: DeskTab) => `${group.key}|${tab.id}|${tab.title}`;

  const SEGMENTED = '.shell-bar';
  const FADE_PX = 32;

  function fade() {
    if (!strip) {
      return;
    }
    const open = strip.querySelector<HTMLElement>('[aria-selected="true"]');
    const fades = fadesOf(strip, strip.getBoundingClientRect(), open?.getBoundingClientRect() ?? null, FADE_PX);
    strip.style.setProperty('--fade-start', `${fades[Edge.Start]}px`);
    strip.style.setProperty('--fade-end', `${fades[Edge.End]}px`);
  }

  function reveal() {
    const open = strip?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (strip && open) {
      revealTab(strip, open);
    }
    fade();
  }

  let bar = $state<HTMLElement | null>(null);
  let small = $state.raw<string[]>([]);
  let rest = $state.raw<string[]>([]);
  let collapsedGroups = $state.raw<string[]>([]);

  const deskGroups = $derived.by<TabGroup[]>(() => {
    const state = desk.state;
    if (!state) {
      return [];
    }
    const local = ordered(tabs).map((tab) => ({ id: tab.id, title: tab.title, closable: !tab.pinned, kind: tab.kind, split: Boolean(tab.views), pinned: tab.pinned }));
    const base = openGroups(state.projects).filter((group) => group.current || inFilter(state.filter, group.key));
    const current = base.find((group) => group.current);

    return base.map((group) => (group === current ? { ...group, name: appNow?.name ?? group.name, icon: appNow ? appNow.icon : group.icon, tabs: local, active } : group));
  });

  const tabGroups = $derived(visibleGroups(deskGroups));
  const grouped = $derived(tabGroups.length > 1);
  const currentKey = $derived(tabGroups.find((group) => group.current)?.key ?? null);
  const frontKey = $derived(seat?.page ?? currentKey);
  const ownFront = $derived(frontKey === currentKey);
  const frontGroup = $derived(tabGroups.find((group) => group.key === frontKey) ?? null);
  const isFront = (group: TabGroup) => group.key === frontKey;
  const singleGroup = $derived(grouped ? null : (deskGroups.find((group) => group.current) ?? deskGroups[0] ?? null));

  const navGroups = $derived.by<TabGroup[]>(() => {
    if (grouped) {
      return tabGroups;
    }
    const local = ordered(tabs).map((tab) => ({ id: tab.id, title: tab.title, closable: !tab.pinned, kind: tab.kind, split: Boolean(tab.views), pinned: tab.pinned }));

    return [{ key: currentKey ?? singleGroup?.key ?? '', name: singleGroup?.name ?? '', icon: singleGroup?.icon ?? null, branch: singleGroup?.branch ?? null, mainBranch: singleGroup?.mainBranch ?? null, folder: singleGroup?.folder ?? null, current: true, active, tabs: local, publishMark: singleGroup?.publishMark ?? PublishMark.None, publishDisabled: singleGroup?.publishDisabled ?? false, canPublish: singleGroup?.canPublish ?? false, hasGit: singleGroup?.hasGit ?? true }];
  });

  function takenBy(one: HTMLElement): number {
    if (one.matches('[data-testid=bar-items]')) {
      return BAR_REST;
    }
    const grows = one.matches('[data-testid=tab-actions]');
    const parts = grows ? ([...one.children] as HTMLElement[]) : [one];

    return parts.reduce((sum, part) => sum + part.offsetWidth + BAR_GAP, grows ? BAR_GAP * 3 : 0);
  }

  const GROUP_ADD = 28;

  const groupWidth = (group: TabGroup, shut: boolean): number => {
    if (shut) {
      return GROUP_FOLDED;
    }
    const list = group.current ? ordered(tabs) : group.tabs;
    const width = group.current
      ? ordered(tabs).reduce((sum, tab) => sum + (fullWidths.get(widthKey(tab)) ?? DEFAULT_TAB_PX), 0)
      : group.tabs.reduce((sum, tab) => sum + (fullWidths.get(remoteKey(group, tab)) ?? DEFAULT_TAB_PX), 0);

    return GROUP_FAV + GROUP_ADD + width + Math.max(0, list.length - 1) * GROUP_TAB_GAP;
  };

  function fitGroups(room: number) {
    const total = (shut: Set<string>) => tabGroups.reduce((sum, group) => sum + groupWidth(group, shut.has(group.key)), 0) + Math.max(0, tabGroups.length - 1) * GROUP_GAP;
    const chosen = new Set<string>();
    const spare = [...tabGroups].filter((group) => !isFront(group)).reverse();
    while (total(chosen) > room && spare.length > 0) {
      chosen.add(spare.shift()!.key);
    }
    const next = tabGroups.filter((group) => chosen.has(group.key)).map((group) => group.key);
    next.join() !== collapsedGroups.join() && (collapsedGroups = next);
  }

  function fitTabs() {
    if (!bar || !strip || bar.clientWidth === 0) {
      return;
    }
    if (bar.closest(SEGMENTED)) {
      small = [];
      rest = [];
      requestAnimationFrame(reveal);
      return;
    }
    for (const one of strip.querySelectorAll<HTMLElement>('[data-key]:not(.small)')) {
      fullWidths.set(one.dataset.key!, Math.max(fullWidths.get(one.dataset.key!) ?? 0, one.offsetWidth));
    }
    const others = ([...bar.children] as HTMLElement[]).filter((one) => one !== strip && !one.matches('.fmenu, .rest'));
    const alone = strip.querySelector<HTMLElement>('[data-testid=tab-focus]');
    const pad = getComputedStyle(bar);
    const room = bar.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight) - BAR_GAP * 3 - [...others, ...(alone ? [alone] : [])].reduce((sum, one) => sum + takenBy(one), 0);
    if (grouped) {
      small = [];
      rest = [];
      fitGroups(room);
      return;
    }
    collapsedGroups.length > 0 && (collapsedGroups = []);
    const next = fittedTabs(ordered(tabs).map((tab) => ({ id: tab.id, width: fullWidths.get(widthKey(tab)) ?? 0 })), active, room);
    next.small.join() !== small.join() && (small = next.small);
    next.rest.join() !== rest.join() && (rest = next.rest);
  }

  $effect(() => {
    void [tabs, active, focus, topBar.items, pieces, grouped, tabGroups, frontKey];
    fitTabs();
  });

  $effect(() => {
    if (!bar) {
      return;
    }
    const watch = new ResizeObserver(fitTabs);
    watch.observe(bar);

    return () => watch.disconnect();
  });

  const restRows = $derived(ordered(tabs).filter((tab) => rest.includes(tab.id)).map((tab) => ({ id: tab.id, label: tab.title, kind: RowKind.Action as const, icon: tab.views ? Columns2 : iconOf(tab), run: () => onselect(tab) })));

  const kinds = $derived(Object.values(SideTab).filter((one) => one !== SideTab.Compare && one !== SideTab.Document && one !== SideTab.Plugin && (one !== SideTab.Studio || studio.present) && kindShown(one)));

  let menu = $state(false);
  let menuAt = $state({ x: 0, y: 0 });
  let menuGroupKey = $state<string | null>(null);
  let appPicked = $state<string | null>(null);
  let kind = $state<SideTab | null>(null);
  let query = $state('');
  let strip = $state<HTMLElement | null>(null);
  let slugFor = $state<string | null>(null);
  let slugAt = $state({ x: 0, y: 0 });
  let slugQuery = $state('');
  let context = $state<{ id: string; x: number; y: number } | null>(null);
  let groupMenu = $state<{ key: string; x: number; y: number } | null>(null);
  let unfolded = $state<string | null>(null);
  let expanded = $state<string[]>([]);

  const shown = $derived.by(() => {
    const list = kind ? (entries(kind) ?? []) : [];
    const needle = query.trim().toLowerCase();

    return needle ? list.filter((one) => `${one.label} ${one.hint ?? ''}`.toLowerCase().includes(needle)) : list;
  });
  const GROUPED: Partial<Record<SideTab, (list: Entry[]) => MenuRow[]>> = { [SideTab.Page]: pageMenu, [SideTab.Boards]: boardMenu };
  const groups = $derived(kind ? (GROUPED[kind]?.(entries(kind) ?? []) ?? null) : null);
  const matches = $derived(groups && query.trim() ? pageMatches(groups, query) : null);
  const openKeys = $derived(new Set(tabs.filter((tab) => tab.kind === kind).map((tab) => tab.arg)));
  const RECENT_SHOWN = 5;
  const MENU_EDGE = 12;
  const ACTIVE_TAB = '[aria-selected="true"]';

  $effect(() => {
    active;
    focus?.on;
    tabs.length;
    tabGroups.length;
    const shown = strip?.querySelector<HTMLElement>(ACTIVE_TAB);

    if (strip && shown) {
      revealTab(strip, shown);
    }
    requestAnimationFrame(fade);
  });

  const found = $derived.by(() => {
    const needle = query.trim().toLowerCase();
    if (kind !== null || !needle) {
      return [];
    }
    const named = kinds.filter((one) => TABS[one].label.includes(needle)).map((one) => ({ kind: one, entry: null as Entry | null, label: TABS[one].label, where: '' }));
    const inside = kinds.flatMap((one) => (entries(one) ?? []).filter((entry) => `${entry.label} ${entry.hint ?? ''}`.toLowerCase().includes(needle)).slice(0, 8).map((entry) => ({ kind: one, entry: entry as Entry | null, label: entry.label, where: TABS[one].label })));

    return [...named, ...inside];
  });
  const slugTab = $derived(tabs.find((tab) => tab.id === slugFor) ?? null);
  const slugList = $derived(slugTab ? lists(slugTab) : null);
  const slugShown = $derived.by(() => {
    const needle = slugQuery.trim().toLowerCase();

    return (slugList?.items ?? []).filter((one) => !needle || one.label.toLowerCase().includes(needle));
  });

  function close() {
    menu = false;
    menuGroupKey = null;
    appPicked = null;
    kind = null;
    query = '';
    slugFor = null;
    slugQuery = '';
    context = null;
    groupMenu = null;
    unfolded = null;
  }

  function choose(next: SideTab) {
    if (entries(next) === null) {
      onopen(next, null);
      close();
      return;
    }
    kind = next;
    query = '';
    expanded = [];
  }

  function toggle(id: string) {
    expanded = expanded.includes(id) ? expanded.filter((one) => one !== id) : [...expanded, id];
  }

  function pick(entry: Entry) {
    onopen(kind!, entry);
    close();
  }

  function chooseSlug(key: string, how: Pick) {
    slugTab && onlist(slugTab, key, how);
    close();
  }

  const howOf = (event: MouseEvent): Pick => (event.metaKey || event.ctrlKey ? Pick.New : Pick.Same);

  function splitActive(drop: Drop) {
    const all = ordered(tabs);
    const at = all.findIndex((one) => one.id === active);
    const next = [...all.slice(at + 1), ...all.slice(0, at)].find((one) => cansplit(one.id, drop));
    next && onsplit(next.id, drop);
  }

  function droppedOn(event: DragEvent, id: string) {
    event.stopPropagation();
    tabDrag.id && onmove(tabDrag.id, id);
    tabDrag.id = null;
  }

  function joined() {
    tabDrag.id && ondetach(tabDrag.id);
    tabDrag.id = null;
  }

  const groupTip = (group: TabGroup): string => (group.branch ? `${group.name} / ${group.branch}` : group.name);

  const remoteIcon = (tab: DeskTab) => {
    const kind = tab.kind as SideTab | undefined;

    return (kind && TABS[kind]?.icon) || TABS[SideTab.Page].icon;
  };

  const openGroupTab = (group: TabGroup, tab: DeskTab) => bridge?.act(DeskAct.ShowTab, group.key, undefined, tab.id);
  const closeGroupTab = (group: TabGroup, tab: DeskTab) => bridge?.act(DeskAct.CloseTab, group.key, undefined, tab.id);

  function openGroup(event: MouseEvent, group: TabGroup) {
    event.preventDefault();
    event.stopPropagation();
    close();
    groupMenu = { key: group.key, ...underItem(event.currentTarget as HTMLElement) };
  }

  const VIEW_AREA = '.view-area';

  function addPart(button: HTMLElement): string {
    const areaLeft = document.querySelector(VIEW_AREA)?.getBoundingClientRect().left ?? 0;

    return `${MenuPart.Add}${PART_AT}${Math.round(underItem(button).x - areaLeft)}`;
  }

  function openAdd(group: TabGroup | null, event: MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    if (menu && menuGroupKey === (group?.key ?? null)) {
      close();
      return;
    }
    if (group && !group.current) {
      close();
      bridge?.act(DeskAct.ProjectMenu, group.key, undefined, addPart(event.currentTarget as HTMLElement));
      return;
    }
    close();
    menuAt = underItem(event.currentTarget as HTMLElement);
    menuGroupKey = group?.key ?? null;
    menu = true;
  }

  function pickAppRow(app: AppPick) {
    appPicked = app.path;
    if (app.path !== currentApp) {
      onpickapp?.(app.path);
    }
    kind = SideTab.Page;
    query = '';
    expanded = [];
  }

  const MENU_TOP_PX = 52;
  const GUEST_MENU_TOP_PX = 8;
  const menuTop = $derived(seat?.role === SeatRole.Guest ? GUEST_MENU_TOP_PX : MENU_TOP_PX);
  let menuSeen = 0;
  $effect(() => {
    const ask = groupMenuOpen;
    if (ask.n === menuSeen) {
      return;
    }
    const group = tabGroups.find((one) => one.current) ?? null;
    if (!group) {
      return;
    }
    menuSeen = ask.n;
    close();
    if (ask.add) {
      menuAt = { x: ask.x, y: menuTop };
      menuGroupKey = group.key;
      menu = true;
      return;
    }
    groupMenu = { key: group.key, x: ask.x, y: menuTop };
  });

  function selectTarget(target: FlatTab) {
    if (!grouped || target.project === (currentKey ?? '')) {
      const tab = tabs.find((one) => one.id === target.tab);
      tab && onselect(tab);
      return;
    }
    bridge?.act(DeskAct.ShowTab, target.project, undefined, target.tab);
  }

  function keys(event: KeyboardEvent) {
    const meta = event.metaKey || event.ctrlKey;
    if (!ownFront && meta && !event.shiftKey && event.key.toLowerCase() === 't') {
      event.preventDefault();
      bridge?.act(DeskAct.ProjectMenu, frontKey!, undefined, MenuPart.Add);
      return;
    }
    if (ownFront && meta && event.altKey && event.code === SPLIT_CODE) {
      event.preventDefault();
      splitActive(event.shiftKey ? Drop.Below : Drop.Right);
      return;
    }
    if (ownFront && meta && !event.shiftKey && !event.altKey) {
      const move = event.code === 'BracketRight' || event.key === ']' ? TabMove.Next : event.code === 'BracketLeft' || event.key === '[' ? TabMove.Previous : null;
      if (move) {
        event.preventDefault();
        move === TabMove.Next ? onforward?.() : onback?.();
        return;
      }
    }
    if (meta && !event.shiftKey && event.key.toLowerCase() === 't') {
      event.preventDefault();
      const group = tabGroups.find((one) => one.current) ?? singleGroup;
      close();
      menuAt = { x: 24, y: menuTop };
      menuGroupKey = group?.key ?? null;
      menu = true;
      return;
    }
    if (meta && event.shiftKey && event.key.toLowerCase() === 'o') {
      event.preventDefault();
      const group = tabGroups.find((one) => one.current) ?? singleGroup;
      if (group) {
        close();
        groupMenu = { key: group.key, x: 24, y: menuTop };
      }
      return;
    }
    if (meta && event.shiftKey && event.key.toLowerCase() === 't') {
      event.preventDefault();
      onreopen();
      return;
    }
    const shortcut: TabShortcut | null = tabShortcutOf(event);
    if (!shortcut) {
      return;
    }
    if (shortcut.move === TabMove.Close) {
      event.preventDefault();
      if (!ownFront) {
        frontGroup && bridge?.act(DeskAct.CloseTab, frontGroup.key, undefined, frontGroup.active);
        return;
      }
      focus?.on ? focus.close() : onclose(active);
      return;
    }
    const target = shortcutTarget(navGroups, frontKey, ownFront ? active : (frontGroup?.active ?? ''), shortcut);
    if (target) {
      event.preventDefault();
      selectTarget(target);
    }
  }

  let menuEl = $state<HTMLElement | null>(null);
  let slugEl = $state<HTMLElement | null>(null);
  let ctxEl = $state<HTMLElement | null>(null);
  let groupEl = $state<HTMLElement | null>(null);

  $effect(() => {
    kind;
    if (!menuEl) {
      return;
    }
    menuEl.style.left = `${Math.max(MENU_EDGE, Math.min(menuAt.x, window.innerWidth - MENU_EDGE - menuEl.offsetWidth))}px`;
  });

  $effect(() => {
    const el = slugEl ?? ctxEl ?? groupEl;
    const wanted = slugEl ? slugAt.x : (context?.x ?? groupMenu?.x);
    if (!el || wanted === undefined) {
      return;
    }
    el.style.left = `${Math.max(MENU_EDGE, Math.min(wanted, window.innerWidth - MENU_EDGE - el.offsetWidth))}px`;
  });

  $effect(() => {
    if (!menu && !slugFor && !context && !groupMenu) {
      return;
    }

    return holdOpen({
      close,
      back: () => (kind !== null ? ((kind = null), true) : false),
      inside: () => menuEl ?? slugEl ?? ctxEl ?? groupEl,
      ignore: () => [...document.querySelectorAll('[data-testid=tab-plus], [data-testid=slug-arrow]')]
    });
  });

  const actionsOf = (tab: BarTab) => (!tab.views && tab.kind === SideTab.Page ? pageActions.filter((one) => !one.rows || tab.id === active) : []);
  function iconOf(tab: Tab) {
    if (tab.kind === SideTab.Boards && boardAt(tab.arg)?.frame) {
      return LayoutTemplate;
    }

    return tab.kind === SideTab.Data ? iconOfOwnTab(tab.arg, TABS[tab.kind].icon) : TABS[tab.kind].icon;
  }

  const shownNow = (tab: Tab) => ownFront && tab.id === active && !focus?.on;
  const shownRemote = (group: TabGroup, tab: DeskTab) => isFront(group) && tab.id === group.active;

  function aux(event: MouseEvent, id: string) {
    if (event.button === MIDDLE) {
      event.preventDefault();
      onclose(id);
    }
  }

  function contextOf(event: MouseEvent, id: string) {
    event.preventDefault();
    close();
    context = { id, ...underItem(event.currentTarget as HTMLElement) };
  }
</script>

<svelte:window onkeydown={keys} />

{#snippet mark(tab: BarTab)}
  {@const Icon = iconOf(tab)}
  {#if tab.views}<GroupIcon views={tab.views} />{:else}<Icon size={14} />{/if}
{/snippet}

{#snippet localTab(tab: BarTab, project: string | null)}
  {@const slug = tab.views ? null : lists(tab)}
  <div
    class="tab"
    class:on={shownNow(tab)}
    class:pinned={tab.pinned}
    class:small={small.includes(tab.id)}
    data-key={widthKey(tab)}
    role="tab"
    tabindex="0"
    aria-selected={shownNow(tab)}
    title={project ? `${tab.title}, ${project}` : slug ? `${slug.name}: ${tab.title}` : tab.title}
    data-testid="tab"
    data-project={project ?? undefined}
    data-group={tab.views ? '' : undefined}
    draggable="true"
    ondragstart={() => (tabDrag.id = tab.id)}
    ondragend={() => (tabDrag.id = null)}
    ondragover={(event) => event.preventDefault()}
    ondrop={(event) => droppedOn(event, tab.id)}
    onclick={() => onselect(tab)}
    onauxclick={(event) => aux(event, tab.id)}
    oncontextmenu={(event) => contextOf(event, tab.id)}
    onkeydown={(event) => event.key === 'Enter' && onselect(tab)}
  >
    {#if tab.pinned}
      <span class="lead"><span class="ico">{@render mark(tab)}</span></span>
    {:else}
      <span class="lead">
        <span class="ico">{@render mark(tab)}</span>
        <button type="button" class="x" title="close" aria-label="Close {tab.title}" data-testid="tab-close" onclick={(event) => (event.stopPropagation(), onclose(tab.id))}><X size={12} /></button>
      </span>
      <span class="name">{tab.title}</span>
      {#if view.fresh.includes(tab.id)}<span class="fresh" data-testid="tab-fresh"></span>{/if}
      {#if slug || actionsOf(tab).length}<button type="button" class="act arrow" aria-label={slug ? `Choose the value for ${tab.title}` : `Page menu for ${tab.title}`} data-testid="slug-arrow" onclick={(event) => (event.stopPropagation(), (slugAt = underItem(event.currentTarget.closest('.tab')!)), (slugFor = slugFor === tab.id ? null : tab.id), (slugQuery = ''), (unfolded = null), (menu = false), (context = null))}><ChevronDown size={12} /></button>{/if}
    {/if}
  </div>
{/snippet}

{#snippet pageRow(one: MenuPage, group: string | null, child: boolean)}
  <button type="button" class="fm-row" class:child title={`${one.name}\n${one.entry.key}`} data-testid="tab-entry" onclick={() => pick(one.entry)}><span class="fm-name">{one.name}</span>{#if group}<small class="fm-value">{group}</small>{/if}{#if openKeys.has(one.entry.key)}<span class="opened" data-testid="tab-entry-open"><Check size={13} /></span>{/if}</button>
{/snippet}

{#snippet branchTag(group: TabGroup)}
  {@const off = branchShown(group, mainBranch)}
  {#if off}<span class="group-branch" data-testid="group-branch" title={off}>{shortBranch(off)}</span>{/if}
{/snippet}

{#snippet addMenu()}
  <div class="fmenu menu add-menu" class:picking={kind !== null} data-testid="tab-menu" bind:this={menuEl} style:left="{menuAt.x}px" style:top="{menuAt.y}px">
    {#if kind === null}
      {#if apps.length > 1 && !query.trim()}
        <p class="fm-sub">apps</p>
        {#each apps as app (app.path)}
          <button type="button" class="fm-row" data-testid="tab-app" data-app={app.path} onclick={() => pickAppRow(app)}>
            {#if app.icon}<img class="app-icon" src={app.icon} alt="" width="16" height="16" />{:else}<span class="app-glyph" aria-hidden="true">{(app.name.replace(/^@[^/]+\//, '').charAt(0) || '?').toUpperCase()}</span>{/if}
            <span class="fm-name">{app.name}</span>
            {#if (appPicked ?? currentApp) === app.path}<span class="opened" data-testid="tab-app-current"><Check size={13} /></span>{/if}
          </button>
        {/each}
      {/if}
      <!-- svelte-ignore a11y_autofocus -->
      <input class="fm-search" placeholder="Search everything" autofocus bind:value={query} data-testid="tab-search-all" />
      {#if query.trim()}
        <div class="fm-scroll list">
          {#each found as one (`${one.kind}|${one.entry?.key ?? ''}`)}
            {@const Icon = TABS[one.kind].icon}
            <button type="button" class="fm-row" data-testid="tab-found" onclick={() => (onopen(one.kind, one.entry), close())}><Icon size={15} /><span class="fm-name" title={one.label}>{one.label}</span>{#if one.where}<small class="fm-value">{one.where}</small>{/if}</button>
          {/each}
          {#if found.length === 0}<p class="fm-note">Nothing found</p>{/if}
        </div>
      {:else}
        {#each kinds as one (one)}
          {@const Icon = TABS[one].icon}
          <button type="button" class="fm-row" data-testid="tab-kind" data-kind={one} onclick={() => choose(one)}><Icon size={15} />{TABS[one].label}{#if entries(one) !== null}<ChevronRight size={14} class="more" />{/if}</button>
        {/each}
        {#if ownTabs.items.length > 0}
          <p class="fm-sub">your tabs</p>
          {#each ownTabs.items as own (own.key)}
            {@const OwnIcon = iconOfName(own.icon)}
            <button type="button" class="fm-row" data-testid="tab-own" onclick={() => (onopen(SideTab.Data, { key: own.key, label: own.label }), close())}><OwnIcon size={15} />{own.label}</button>
          {/each}
        {/if}
        {#if recent.length > 0}
          <p class="fm-sub">recently closed</p>
          {#each recent.slice(-RECENT_SHOWN).reverse() as old (old.id)}
            {@const Icon = iconOf(old)}
            <button type="button" class="fm-row" data-testid="tab-recent" onclick={() => (onrestore(old.id), close())}><Icon size={15} />{old.title}</button>
          {/each}
        {/if}
      {/if}
    {:else}
      <button type="button" class="fm-row back" data-testid="tab-back" onclick={() => (kind = null)}>{TABS[kind].label}</button>
      <!-- svelte-ignore a11y_autofocus -->
      <input class="fm-search" placeholder="Search {TABS[kind].label}" autofocus bind:value={query} data-testid="tab-search" />
      <div class="fm-scroll list">
        {#if !groups}
          {#each shown as entry (entry.key)}
            <button type="button" class="fm-row" title={entry.label} data-testid="tab-entry" onclick={() => pick(entry)}><span class="fm-name">{entry.label}</span>{#if entry.hint}<small class="fm-value">{entry.hint}</small>{/if}</button>
          {/each}
        {:else if matches}
          {#each matches as one (one.entry.key)}
            {@render pageRow(one, one.group, false)}
          {/each}
        {:else}
          {#each groups as row (row.id)}
            {#if 'page' in row}
              {@render pageRow(row.page, null, false)}
            {:else}
              {@const open = expanded.includes(row.id)}
              <div class="group">
                <button type="button" class="fm-row name-of" title={row.own ? `${row.own.name}\n${row.id}` : row.id} aria-expanded={row.own ? undefined : open} data-testid="tab-group" onclick={() => (row.own ? pick(row.own.entry) : toggle(row.id))}><span class="fm-name">{row.group}</span>{#if row.own && openKeys.has(row.own.entry.key)}<Check size={13} />{/if}</button>
                <button type="button" class="fm-row more-of" aria-label="{open ? 'Collapse' : 'Expand'} {row.group}" aria-expanded={open} data-testid="tab-group-toggle" onclick={() => toggle(row.id)}><small>{row.pages.length}</small>{#if open}<ChevronDown size={14} />{:else}<ChevronRight size={14} />{/if}</button>
              </div>
              {#if open}
                {#each row.pages as one (one.entry.key)}
                  {@render pageRow(one, null, true)}
                {/each}
              {/if}
            {/if}
          {/each}
        {/if}
        {#if (matches ?? groups ?? shown).length === 0}<p class="fm-note">Nothing found</p>{/if}
      </div>
    {/if}
  </div>
{/snippet}

<div class="bar" role="presentation" data-testid="tab-bar" bind:this={bar} ondragover={(event) => tabDrag.id && event.preventDefault()} ondrop={joined}>
  <div class="track">
  <div class="wt-strip" role="group" aria-label="Open views" bind:this={strip} onscroll={fade}>
    {#if grouped}
      {#each tabGroups as group (group.key)}
        {@const shut = !isFront(group) && collapsedGroups.includes(group.key)}
        <div class="group-pill" class:current={isFront(group)} data-testid="project-group" data-project={group.key} data-group-key={group.key} ondrop={(event) => event.stopPropagation()}>
          <button type="button" class="fav-btn" title={groupTip(group)} aria-label={groupTip(group)} data-testid="group-fav" data-project={group.key} onclick={(event) => openGroup(event, group)} oncontextmenu={(event) => openGroup(event, group)}>
            {#if group.icon}<img class="favicon" src={group.icon} alt="" width="16" height="16" />{:else}<span class="favicon fallback" aria-hidden="true">{(group.name[0] ?? '?').toUpperCase()}</span>{/if}
            {#if markOf(group) !== PublishMark.None}<span class="publish-dot {markOf(group)}" data-testid="publish-dot" data-mark={markOf(group)}></span>{/if}
            {#if shut}<span class="group-count" data-testid="group-count">{group.tabs.length}</span>{/if}
          </button>
          {#if !shut}
            {@render branchTag(group)}
            {#if group.current}
              {#each ordered(tabs).filter((one) => !rest.includes(one.id)) as tab (tab.id)}
                {@render localTab(tab, group.name)}
              {/each}
            {:else}
              {#each group.tabs as tab (tab.id)}
                {@const Icon = remoteIcon(tab)}
                <div class="tab" class:on={shownRemote(group, tab)} data-key={remoteKey(group, tab)} role="tab" tabindex="0" aria-selected={shownRemote(group, tab)} title={`${tab.title}, ${group.name}`} data-testid="tab" data-project={group.key} data-remote="true" onclick={() => openGroupTab(group, tab)} onkeydown={(event) => event.key === 'Enter' && openGroupTab(group, tab)}>
                  <span class="lead">
                    <span class="ico">{#if tab.split}<Columns2 size={14} />{:else}<Icon size={14} />{/if}</span>
                    {#if tab.closable}<button type="button" class="x" title="close" aria-label="Close {tab.title}, {group.name}" data-testid="tab-close" onclick={(event) => (event.stopPropagation(), closeGroupTab(group, tab))}><X size={12} /></button>{/if}
                  </span>
                  <span class="name">{tab.title}</span>
                </div>
              {/each}
            {/if}
            <button type="button" class="add group-add" aria-label="Open in {group.name}" aria-expanded={menu && menuGroupKey === group.key} data-testid="tab-plus" data-group={group.key} onclick={(event) => openAdd(group, event)}><Plus size={14} /></button>
          {/if}
        </div>
      {/each}
    {:else}
      {#if singleGroup}
        <button type="button" class="fav-btn single-fav" title={groupTip(singleGroup)} aria-label={groupTip(singleGroup)} data-testid="group-fav" data-project={singleGroup.key} onclick={(event) => openGroup(event, singleGroup)} oncontextmenu={(event) => openGroup(event, singleGroup)}>
          {#if singleGroup.icon}<img class="favicon" src={singleGroup.icon} alt="" width="16" height="16" />{:else}<span class="favicon fallback" aria-hidden="true">{(singleGroup.name[0] ?? '?').toUpperCase()}</span>{/if}
          {#if markOf(singleGroup) !== PublishMark.None}<span class="publish-dot {markOf(singleGroup)}" data-testid="publish-dot" data-mark={markOf(singleGroup)}></span>{/if}
        </button>
        {@render branchTag(singleGroup)}
      {/if}
      {#each ordered(tabs).filter((one) => !rest.includes(one.id)) as tab (tab.id)}
        {@render localTab(tab, null)}
      {/each}
    {/if}
    {#if focus}
      <div class="tab" class:on={focus.on} role="tab" tabindex="0" aria-selected={focus.on} title="{focus.name}, alone" data-testid="tab-focus" onclick={focus.show} onkeydown={(event) => event.key === 'Enter' && focus.show()}>
        <span class="lead">
          <span class="ico"><Focus size={14} /></span>
          <button type="button" class="x" title="close" aria-label="Close {focus.name}" data-testid="tab-focus-close" onclick={(event) => (event.stopPropagation(), focus.close())}><X size={12} /></button>
        </span>
        <span class="name">{focus.name}</span>
      </div>
    {/if}
  </div>
  {#if restRows.length > 0}<TabRest groups={[restRows]} />{/if}
  {#if !grouped}
    <div class="plus">
      <button type="button" class="add" aria-label="Open" aria-expanded={menu} data-testid="tab-plus" onclick={(event) => openAdd(singleGroup, event)}><Plus size={16} /></button>
    </div>
  {/if}
  </div>
  {#if ownFront && topBar.items.length > 0 && pieces.length > 0 && onbar}<BarItems onrun={onbar} onnow={(does) => (does.steps ? isNow(does.steps) : null)} />{/if}
  <TabActions {pieces} {share} {publish} here={ownFront} />
  {@render update?.()}
  {#if menu}{@render addMenu()}{/if}

  {#if slugTab && (slugList || actionsOf(slugTab).length)}
    <div class="fmenu menu slug" style:left="{slugAt.x}px" style:top="{slugAt.y}px" data-testid="slug-menu" bind:this={slugEl}>
      {#if slugList}
        <!-- svelte-ignore a11y_autofocus -->
        <input class="fm-search" placeholder={slugList.typed && slugList.items.length === 0 ? 'Type a value' : 'Search'} autofocus bind:value={slugQuery} onkeydown={(event) => event.key === 'Enter' && slugList.typed && slugQuery.trim() && slugShown.length === 0 && chooseSlug(slugQuery.trim(), Pick.Typed)} data-testid="slug-search" />
      {/if}
      <div class="fm-scroll list">
        {#each slugShown as item (item.key)}
          <button type="button" class="fm-row" data-testid="slug-entry" onclick={(event) => chooseSlug(item.key, howOf(event))}><span class="check">{#if item.key === slugTab.arg}<Check size={13} />{/if}</span>{item.label}</button>
        {/each}
        {#if slugList && slugShown.length === 0}<p class="fm-note">{slugList.typed && slugQuery.trim() ? 'Enter to open this value' : slugList.typed ? 'Nothing found. Type one.' : 'Nothing found'}</p>{/if}
        {#if slugList?.extra}<button type="button" class="fm-row" data-testid="slug-extra" onclick={() => chooseSlug(slugList.extra!.key, Pick.Same)}><span class="check"></span>{slugList.extra.label}</button>{/if}
        {#each actionsOf(slugTab) as action (action.id)}
          {#if action.rows}
            <button type="button" class="fm-row" aria-expanded={unfolded === action.id} data-testid="slug-{action.id}" onclick={() => (unfolded = unfolded === action.id ? null : action.id)}><span class="check"></span><span class="fm-name">{action.label}</span>{#if unfolded === action.id}<ChevronDown size={14} />{:else}<ChevronRight size={14} />{/if}</button>
            {#if unfolded === action.id}
              {#each action.rows as row (row.id)}
                <button type="button" class="fm-row" data-testid="slug-board" onclick={() => (row.run(), close())}><span class="check"></span><span class="check"></span>{row.label}</button>
              {/each}
            {/if}
          {:else}
            <button type="button" class="fm-row" data-testid="slug-{action.id}" onclick={() => (action.run?.(), close())}><span class="check"></span>{action.label}</button>
          {/if}
        {/each}
      </div>
    </div>
  {/if}

  {#if context}
    {@const target = tabs.find((tab) => tab.id === context!.id)}
    <div class="fmenu menu ctx" style:left="{context.x}px" style:top="{context.y}px" data-testid="tab-context" bind:this={ctxEl}>
      {#if target?.views}
        <button type="button" class="fm-row" data-testid="ctx-scatter" onclick={() => (onscatter(target.id), close())}>separate all</button>
      {:else}
        {#if onback}<button type="button" class="fm-row" data-testid="ctx-back" disabled={!canback} onclick={() => (onback?.(), close())}>back</button>{/if}
        {#if onforward}<button type="button" class="fm-row" data-testid="ctx-forward" disabled={!canforward} onclick={() => (onforward?.(), close())}>forward</button>{/if}
        {#if onreload}<button type="button" class="fm-row" data-testid="ctx-reload" onclick={() => (onreload?.(), close())}>reload</button>{/if}
        <button type="button" class="fm-row" data-testid="ctx-duplicate" onclick={() => (onduplicate(context!.id), close())}>duplicate tab</button>
        {#each SPLITS as split (split.id)}
          {#if cansplit(context.id, split.drop)}<button type="button" class="fm-row" data-testid={split.id} onclick={() => (onsplit(context!.id, split.drop), close())}>{split.label}</button>{/if}
        {/each}
      {/if}
      <button type="button" class="fm-row" data-testid="ctx-pin" onclick={() => (onpin(context!.id), close())}>{target?.pinned ? 'unpin' : 'pin'}</button>
      <button type="button" class="fm-row" data-testid="ctx-others" onclick={() => (onothers(context!.id), close())}>close others</button>
      <button type="button" class="fm-row" data-testid="ctx-close" onclick={() => (onclose(context!.id), close())}>close</button>
    </div>
  {/if}

  {#if groupMenu}
    {@const group = tabGroups.find((one) => one.key === groupMenu!.key) ?? deskGroups.find((one) => one.key === groupMenu!.key)}
    <div class="fmenu menu ctx group-menu" style:left="{groupMenu.x}px" style:top="{groupMenu.y}px" data-testid="group-context" bind:this={groupEl}>
      {#if group}
        {@const peers = sharedGroups(tabGroups, group)}
        <div class="group-head">
          {#if group.icon}<img class="favicon" src={group.icon} alt="" width="16" height="16" />{:else}<span class="favicon fallback" aria-hidden="true">{(group.name[0] ?? '?').toUpperCase()}</span>{/if}
          <span class="group-name">{group.name}</span>
        </div>
        {#if group.current && hasGitOf(group)}
          <WorktreeSwitcher onclose={close} oncompare={oncompare} onmanage={onmanage} />
        {:else if group.branch && hasGitOf(group)}
          <button type="button" class="fm-row group-branch-row" data-testid="group-branch" onclick={() => (bridge?.act(DeskAct.ProjectMenu, group.key), close())}><GitBranchIcon size={13} /><span class="fm-name">{group.branch}</span></button>
        {:else if group.branch}
          <div class="group-branch-row" data-testid="group-branch"><GitBranchIcon size={13} /><span>{group.branch}</span></div>
        {:else if hasGitOf(group) && !group.current}
          <button type="button" class="fm-row" data-testid="group-branch" onclick={() => (bridge?.act(DeskAct.ProjectMenu, group.key), close())}><GitBranchIcon size={13} /><span class="fm-name">branch</span></button>
        {/if}
        {#if peers.length > 0}<p class="group-shared" data-testid="shared-branch">Shared with {peers.map((one) => one.name).join(', ')}</p>{/if}
        {#if canPublishOf(group)}
          <button type="button" class="fm-row" role="menuitem" data-testid="publish-row" disabled={disabledOf(group)} onclick={() => (group.current ? (onpublish?.(), close()) : (bridge?.act(DeskAct.ProjectMenu, group.key, undefined, MenuPart.Publish), close()))}><span class="fm-name">publish {group.name}</span></button>
        {/if}
        <button type="button" class="fm-row" role="menuitem" data-testid="group-close-project" onclick={() => (bridge?.act(DeskAct.CloseProject, group.key), close())}>close project</button>
      {/if}
    </div>
  {/if}
</div>

<style>
  .bar:has(.menu),
  .bar:has(:global(.fmenu)) {
    z-index: 90;
  }

  .bar {
    position: relative;
    z-index: 30;
    display: flex;
    grid-column: 2;
    grid-row: 1;
    align-items: center;
    gap: 4px;
    min-width: 0;
    height: var(--sh-h52);
    margin: 0 12px;
    padding: 0 4px;
    background: transparent;
    -webkit-app-region: drag;
  }

  .wt-strip {
    display: flex;
    flex: 0 1 auto;
    gap: 10px;
    min-width: 0;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .wt-strip::-webkit-scrollbar {
    display: none;
  }

  .tab,
  .fav-btn,
  .add,
  .menu {
    -webkit-app-region: no-drag;
  }

  .group-pill {
    display: flex;
    flex: none;
    align-items: center;
    gap: 2px;
    padding: 2px;
    border-radius: 999px;
    background: var(--ui-input);
    transition: opacity 120ms ease;
  }

  .group-pill:not(.current) {
    opacity: 0.55;
  }

  .group-pill:not(.current):hover {
    opacity: 0.78;
  }

  .fav-btn {
    position: relative;
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    gap: 3px;
    min-width: 28px;
    height: var(--sh-h28);
    padding: 0 4px;
    border: 0;
    border-radius: 999px;
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .single-fav {
    margin-right: 2px;
  }

  .group-branch {
    max-width: 96px;
    overflow: hidden;
    color: var(--ui-text-3);
    font-family: var(--vscode-editor-font-family, ui-monospace, SFMono-Regular, Menlo, monospace);
    font-size: 11px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .publish-dot {
    position: absolute;
    top: 3px;
    right: 2px;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    pointer-events: none;
  }

  .publish-dot.running {
    background: #ff5100;
  }

  .publish-dot.failed {
    background: #ff3b30;
  }

  .group-pill .add {
    width: var(--sh-h28);
    height: var(--sh-h28);
  }

  .app-icon {
    flex: none;
    width: 16px;
    height: 16px;
    border-radius: 4px;
    object-fit: contain;
  }

  .app-glyph {
    display: grid;
    flex: none;
    place-items: center;
    width: 16px;
    height: 16px;
    border-radius: 4px;
    background: var(--sh-raised);
    color: var(--ui-text-2);
    font-size: 10px;
    line-height: 1;
  }

  .fmenu.menu.add-menu {
    position: fixed;
  }

  .fmenu.menu.ctx.group-menu {
    width: 280px;
    padding: 6px;
  }

  .group-head {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 4px 8px 6px;
    color: var(--ui-text);
  }

  .group-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .group-branch-row {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    color: var(--ui-text-2);
    font-family: var(--vscode-editor-font-family, ui-monospace, SFMono-Regular, Menlo, monospace);
    font-size: var(--ui-text-xs);
  }

  .group-shared {
    margin: 0;
    padding: 2px 8px 6px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .group-menu :global(.scrim) {
    display: none;
  }

  .group-menu :global(.switcher) {
    position: static;
    width: auto;
    max-height: none;
    padding: 0;
    overflow: visible;
    background: none;
    box-shadow: none;
    animation: none;
  }

  .fav-btn:hover {
    background: var(--sh-hover);
    color: var(--ui-text);
  }

  .favicon {
    display: block;
    flex: none;
    width: 16px;
    height: 16px;
    border-radius: 4px;
    object-fit: contain;
  }

  .favicon.fallback {
    display: grid;
    place-items: center;
    background: var(--sh-raised);
    color: var(--ui-text-2);
    font-size: 10px;
    line-height: 1;
  }

  .group-count {
    color: var(--ui-text-2);
    font-size: 11px;
    line-height: 1;
  }

  .tab {
    display: flex;
    position: relative;
    flex: 0 0 auto;
    max-width: 200px;
    align-items: center;
    gap: 7px;
    min-width: 92px;
    height: var(--sh-h32);
    padding: 0 12px;
    border-radius: 16px;
    color: var(--ui-text-2);
    font-size: var(--sh-t14);
    white-space: nowrap;
    cursor: pointer;
  }

  .tab.pinned {
    flex: none;
    min-width: 0;
    padding: 0 10px;
  }

  .tab.on {
    flex-shrink: 1;
  }

  .tab.small {
    width: 40px;
    min-width: 0;
    padding: 0 10px;
  }

  .tab.small .name,
  .tab.small .arrow {
    display: none;
  }

  .tab.small .fresh {
    position: absolute;
    top: 2px;
    right: 4px;
  }

  .tab:hover {
    background: var(--sh-card);
  }

  .tab.on {
    background: var(--sh-hover);
    color: var(--ui-text);
  }

  .name {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .act {
    display: grid;
    flex: none;
    place-items: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--ui-text-3);
    cursor: pointer;
  }

  .lead {
    position: relative;
    display: grid;
    flex: none;
    place-items: center;
    width: 20px;
    height: 20px;
  }

  .lead::after {
    content: '';
    position: absolute;
    inset: -4px;
  }

  .ico,
  .x {
    grid-area: 1 / 1;
    transition: opacity 0.12s;
  }

  .ico {
    display: grid;
  }

  .x::after {
    content: '';
    position: absolute;
    inset: calc((20px - var(--sh-h28)) / 2);
  }

  .x {
    position: relative;
    z-index: 1;
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: var(--sh-press);
    color: var(--ui-text);
    cursor: pointer;
    opacity: 0;
    pointer-events: none;
  }

  .tab:hover .x,
  .tab:focus-visible .x {
    opacity: 1;
    pointer-events: auto;
  }

  .tab:hover .ico,
  .tab:focus-visible .ico {
    opacity: 0;
  }

  .act:hover {
    background: var(--sh-press);
    color: var(--ui-text);
  }

  .add {
    display: grid;
    flex: none;
    place-items: center;
    width: var(--sh-h32);
    height: var(--sh-h32);
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .add:hover {
    background: var(--sh-card);
    color: var(--ui-text);
  }

  .plus {
    position: relative;
    flex: none;
  }

  .menu {
    position: absolute;
    z-index: 60;
    top: calc(var(--sh-h32) + var(--sh-gap));
    left: 0;
    margin: 0;
    gap: 0;
  }

  .menu.slug {
    position: fixed;
  }

  .menu.ctx {
    position: fixed;
    width: 240px;
  }

  .fm-row :global(.more),
  .fm-value {
    margin-left: auto;
  }

  .fmenu.menu.picking {
    width: min(320px, calc(100vw - 24px));
    overflow: hidden;
  }

  .picking .list {
    flex: 1;
    min-height: 0;
  }

  .picking > :not(.list) {
    flex: none;
  }

  .list > .fm-row,
  .group {
    flex: none;
  }

  .fmenu .list .fm-row.child {
    padding-left: calc(var(--sh-row-pad) * 2);
  }

  .group {
    display: flex;
    gap: 2px;
  }

  .name-of {
    flex: 1;
    min-width: 0;
  }

  .more-of {
    flex: none;
    justify-content: flex-end;
    min-width: 64px;
    color: var(--ui-text-3);
  }

  .opened {
    display: grid;
    flex: none;
    color: var(--ui-text-3);
  }

  .fm-name + .opened {
    margin-left: auto;
  }

  .check {
    display: inline-grid;
    width: 14px;
  }

  .list {
    display: flex;
    flex-direction: column;
  }

  .back {
    color: var(--ui-text-3);
  }
  .track {
    display: contents;
  }

  :global(.shell-bar) .track {
    display: flex;
    flex: 0 1 auto;
    align-items: center;
    gap: 2px;
    box-sizing: border-box;
    min-width: 0;
    height: var(--bar-control-h);
    margin: 0 auto;
    padding: 2px;
    border-radius: 999px;
    background: var(--ui-input);
    -webkit-app-region: no-drag;
  }

  :global(.shell-bar) .wt-strip {
    gap: 0;
  }

  :global(.shell-bar) .track:has(:global(.group-pill)) {
    padding: 0;
    background: transparent;
  }

  :global(.shell-bar) .track:has(:global(.group-pill)) .wt-strip {
    gap: 8px;
  }

  :global(.shell-bar) .wt-strip {
    mask-image: linear-gradient(to right, transparent, #000 var(--fade-start, 0px), #000 calc(100% - var(--fade-end, 0px)), transparent);
  }

  :global(.shell-bar) .tab,
  :global(.shell-bar) .tab.on {
    flex: 1 1 220px;
    justify-content: center;
    box-sizing: border-box;
    min-width: 128px;
    max-width: 220px;
    height: calc(var(--bar-control-h) - 4px);
  }

  :global(.shell-bar) .tab.pinned {
    flex: none;
    min-width: 0;
  }

  :global(.shell-bar) .tab:hover {
    background: var(--ui-hover);
  }

  :global(.shell-bar) .tab.on {
    background: var(--ui-input-hover);
    box-shadow: inset 0 0 0 1px var(--ui-field-border);
  }

  :global(.shell-bar) .tab:not(.on):not(:hover) + .tab:not(.on):not(:hover)::before {
    position: absolute;
    top: 6px;
    bottom: 6px;
    left: 0;
    width: 1px;
    background: color-mix(in srgb, var(--ui-text) 16%, transparent);
    content: '';
  }

  :global(.shell-bar) .add {
    width: calc(var(--bar-control-h) - 4px);
    height: calc(var(--bar-control-h) - 4px);
  }

  .fresh {
    flex: none;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--sh-warm);
    pointer-events: none;
  }
</style>
