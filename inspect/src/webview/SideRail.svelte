<script lang="ts">
  import type { Snippet } from 'svelte';
  import Archive from '@lucide/svelte/icons/archive';
  import Blocks from '@lucide/svelte/icons/blocks';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import CircleUser from '@lucide/svelte/icons/circle-user-round';
  import Columns2 from '@lucide/svelte/icons/columns-2';
  import Download from '@lucide/svelte/icons/download';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import Folder from '@lucide/svelte/icons/folder';
  import LogIn from '@lucide/svelte/icons/log-in';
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
  import { Life } from './glance';
  import PersonFace from './PersonFace.svelte';
  import PhonePanel from './PhonePanel.svelte';
  import { LogoPlace } from './logo-menu';
  import RailTip from './RailTip.svelte';
  import ProjectDropdown from './ProjectDropdown.svelte';
  import ImportDialog from './ImportDialog.svelte';
  import { bridge, desk } from './desk-state.svelte';
  import { toHost } from './host';
  import { chatDock } from './float-bar.svelte';
  import { PanelMode, PanelSide, open as openPanel, openBeside, setMode } from './chat-panels';
  import { chatPanels } from './chat-panels-state.svelte';
  import { openChats } from './open-chats.svelte';
  import OpenMark from './OpenMark.svelte';
  import { ChatSide } from '../view-places';
  import { type Pairing } from './rail-phone';
  import { AccountState, ToHost } from '../messages';
  import { agoOf } from './ai-view';
  import { machineNameOf } from '../host/awake/machine-name';
  import type { AllChat } from '../host/chats/all-chats';
  import { chatLook } from './chat-look';
  import { ChatState, DeskAct, ringArc, type MenuProject } from './project-menu';

  type Props = {
    open?: boolean;
    projects: MenuProject[];
    chats?: AllChat[];
    currentChat?: string | null;
    currentProject?: string;
    account: string | null;
    team: string | null;
    usage?: number | null;
    onact: (act: DeskAct, key?: string, chat?: string) => void;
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
  const ALL = 'all';
  const ARCHIVED = 'archived';
  const MENU_W = 180;
  const MENU_H = 190;
  const CALM = '(prefers-reduced-motion: reduce)';

  let { open = $bindable(false), projects = [], chats, currentChat = null, currentProject = '', account, team, usage = null, onact, onnewchat = () => undefined, onusage, waiting, onsignin, oncancel, onsignout, oninvite, onconnect, pairing, onpair, logo }: Props = $props();

  let adding = $state(false);
  let face = $state(false);
  let filterOpen = $state(false);
  let phonePanel = $state<PhonePanel>();
  let filter = $state(ALL);
  let query = $state('');
  let limit = $state(PAGE_ROWS);
  let picked = $state<{ project: string; chat: string } | null>(null);
  let shownProject = currentProject;
  let shownChat = currentChat;
  let calm = $state(false);
  let hovered = $state<string | null>(null);
  let focused = $state<string | null>(null);
  let menu = $state<{ chat: AllChat; x: number; y: number } | null>(null);
  let renaming = $state<string | null>(null);
  let renameField = $state<HTMLInputElement>();
  let draft = $state('');
  let importing = $state(false);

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
  const projectNames = $derived([...new Set(list.filter(liveOf).map((chat) => chat.projectName).filter((name) => name !== ''))]);
  const searchText = (chat: AllChat): string => `${chat.title} ${chat.last ?? ''} ${chat.projectName} ${chat.agent} ${metaOf(chat)}`.toLowerCase();
  const filtered = $derived.by(() => {
    const needle = query.trim().toLowerCase();

    return list.filter((chat) => {
      const archived = archivedOf(chat);
      if (filter === ARCHIVED) {
        return archived && (!needle || searchText(chat).includes(needle));
      }
      if (!liveOf(chat)) {
        return false;
      }
      if (filter !== ALL && chat.projectName !== filter) {
        return false;
      }

      return !needle || searchText(chat).includes(needle);
    });
  });
  const rows = $derived(filtered.slice(0, limit));
  const more = $derived(filtered.length - rows.length);
  const recent = $derived(list.filter(liveOf).slice(0, FACE_ROWS));
  const filterLabel = $derived(filter === ALL ? 'all projects' : filter);
  const accountState = $derived(waiting ? AccountState.Waiting : account ? AccountState.SignedIn : AccountState.SignedOut);
  const importAgent = $derived(list.find((chat) => current(chat))?.agent ?? null);

  $effect(() => {
    query;
    filter;
    limit = PAGE_ROWS;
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
  const usageTip = (): string => {
    if (usage !== null) {
      return `Usage ${usage}%`;
    }
    if (account) {
      return 'No Feega AI credits';
    }

    return 'Sign in to see your usage';
  };

  function usageClick() {
    if (usage === null && !account) {
      onsignin();
      return;
    }
    onusage?.();
  }

  function openMenu(event: MouseEvent, chat: AllChat) {
    if (!inView(chat)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const x = Math.min(event.clientX, (globalThis.innerWidth || MENU_W) - MENU_W);
    const y = Math.min(event.clientY, (globalThis.innerHeight || MENU_H) - MENU_H);
    menu = { chat, x: Math.max(0, x), y: Math.max(0, y) };
  }

  function openMore(event: MouseEvent, chat: AllChat) {
    if (!inView(chat)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const x = Math.max(8, rect.right - MENU_W);
    const y = Math.max(8, Math.min(rect.bottom + 4, (globalThis.innerHeight || MENU_H) - MENU_H));
    menu = { chat, x, y };
  }

  function beginRename(chat: AllChat) {
    menu = null;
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

  const onScene = (chat: AllChat): boolean => openChats.taken(chat.chat, currentChat) || chat.open === true;

  function toggleArchive(chat: AllChat) {
    menu = null;
    toHost({ kind: ToHost.AiArchive, chat: chat.chat, archived: !archivedOf(chat) });
  }

  function openImport() {
    menu = null;
    importing = true;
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

  function closePop() {
    face = false;
    filterOpen = false;
    menu = null;
  }

  function outside(event: PointerEvent) {
    const target = event.target as HTMLElement;
    face && !target.closest('[data-testid=face-panel], [data-testid=rail-account]') && (face = false);
    filterOpen && !target.closest('[data-testid=rail-filter], [data-testid=rail-filter-menu]') && (filterOpen = false);
    menu && !target.closest('[data-testid=rail-chat-menu], [data-testid=rail-chat-more]') && (menu = null);
  }
</script>

<svelte:window onpointerdown={outside} onkeydown={(event) => {
  if (event.key === 'Escape') {
    closePop();
    adding = false;
  }
  shortcut(event);
}} />

{#snippet usageButton()}
  <RailTip label={usageTip()}>
    <button type="button" class="me" aria-label={usageTip()} data-testid="rail-usage" onclick={usageClick}>
      <svg class="ring" viewBox="0 0 20 20" fill="none" stroke-width="2.6" aria-hidden="true"><circle cx="10" cy="10" r="7.5" stroke="#262626" /><circle cx="10" cy="10" r="7.5" stroke="#a09b92" pathLength="100" stroke-dasharray={ringArc(usage)} transform="rotate(-90 10 10)" stroke-linecap="round" /></svg>
    </button>
  </RailTip>
{/snippet}

<Tooltip.Provider delayDuration={400}>
  <nav class="rail" class:open aria-label="Chats" data-testid="side-rail">
    <div class="drag-top" aria-hidden="true"></div>
    <div class="inner">
      <div class="logo" data-testid="rail-logo"><RailTip label="Feega menu">{@render logo(LogoPlace.Rail)}</RailTip></div>

      {#if open}
        <div class="rail-actions">
          <button type="button" class="new-chat" data-testid="rail-new-chat" onclick={onnewchat}><Plus size={14} /><span>new chat</span></button>
          <RailTip label="Import conversation"><button type="button" class="rail-icon" aria-label="Import conversation" data-testid="rail-import" onclick={openImport}><Download size={15} /></button></RailTip>
        </div>
        <label class="search-box"><Search size={14} /><input type="search" placeholder="search chats" aria-label="Search chats" bind:value={query} data-testid="rail-search" /></label>
        <div class="filter-wrap">
          <button type="button" class="filter-btn" aria-label="Filter chats by project" aria-expanded={filterOpen} data-testid="rail-filter" onclick={() => (filterOpen = !filterOpen)}><span>{filterLabel}</span><ChevronDown size={12} /></button>
          {#if filterOpen}
            <div class="fmenu filter-menu" role="menu" data-testid="rail-filter-menu">
              <button type="button" class="fm-row" role="menuitem" data-testid="rail-filter-option" aria-checked={filter === ALL} onclick={() => ((filter = ALL), (filterOpen = false))}><span class="fm-name">all projects</span></button>
              {#each projectNames as name (name)}
                <button type="button" class="fm-row" role="menuitem" data-testid="rail-filter-option" aria-checked={filter === name} onclick={() => ((filter = name), (filterOpen = false))}><span class="fm-name">{name}</span></button>
              {/each}
              <button type="button" class="fm-row" role="menuitem" data-testid="rail-filter-option" aria-checked={filter === ARCHIVED} onclick={() => ((filter = ARCHIVED), (filterOpen = false))}><span class="fm-name">archived</span></button>
            </div>
          {/if}
        </div>
        <div class="chat-list" data-testid="rail-chats">
          {#each rows as chat (chat.project + ':' + chat.chat)}
            {@const key = chatKey(chat)}
            {@const here = inView(chat)}
            {@const off = onScene(chat)}
            {#if renaming === key}
              <div class="chat-row editing">
                <input class="rename-input" bind:this={renameField} bind:value={draft} aria-label="Chat name" data-testid="rail-chat-rename-input" onblur={commitRename} onkeydown={renameKey} />
              </div>
            {:else}
              <div class="chat-row" class:has-actions={here}>
                <button type="button" class="chat-item" class:current={current(chat)} aria-current={current(chat) ? 'true' : 'false'} aria-disabled={off} aria-label={`${chat.title}, ${metaOf(chat)}`} data-testid="rail-chat" data-chat={chat.chat} data-project={chat.project} onpointerenter={() => hoverOn(key)} onpointerleave={() => hoverOff(key)} onfocus={() => focusOn(key)} onblur={() => focusOff(key)} onfocusin={() => focusOn(key)} onfocusout={() => focusOff(key)} oncontextmenu={(event) => openMenu(event, chat)} onclick={() => pick(chat)}>
                  <FeegoMark size={FACE_PX} look={chatLook(chat)} life={active === key ? Life.Alive : Life.Still} />
                  <span class="chat-text"><span class="chat-title">{chat.title}</span><span class="chat-meta">{metaOf(chat)}</span></span>
                  <span class="chat-side">
                    {#if chat.state === ChatState.Working}<span class="ind working" role="img" aria-label="Working" data-testid="chat-dot" data-state={chat.state}></span>
                    {:else if chat.state === ChatState.Waiting}<span class="ind waiting" role="img" aria-label="Waiting for you" data-testid="chat-dot" data-state={chat.state}></span>
                    {:else}<span class="chat-time">{agoOf(Date.now(), chat.updatedAt)}</span>{/if}
                  </span>
                  {#if off}<OpenMark />{/if}
                </button>
                {#if here}
                  <span class="chat-acts">
                    <button type="button" class="chat-act" aria-label="Open beside" title="Open beside" data-testid="rail-chat-row-beside" onclick={() => openAtSide(chat)}><Columns2 size={14} /></button>
                    <button type="button" class="chat-act" aria-label="Float over the page" title="Float over the page" data-testid="rail-chat-row-float" onclick={() => openFloating(chat)}><PictureInPicture2 size={14} /></button>
                    <button type="button" class="chat-more" aria-label="Chat actions" data-testid="rail-chat-more" onclick={(event) => openMore(event, chat)}>…</button>
                  </span>
                {/if}
              </div>
            {/if}
          {/each}
          {#if more > 0}
            <button type="button" class="show-more" data-testid="rail-more" onclick={() => (limit += PAGE_ROWS)}>show more</button>
          {/if}
          {#if filtered.length === 0}<p class="list-empty">no chats match</p>{/if}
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
        <div class="face-list" data-testid="rail-chats">
          {#each recent as chat (chat.project + ':' + chat.chat)}
            {@const on = current(chat)}
            {@const off = onScene(chat)}
            {@const key = chatKey(chat)}
            <RailTip label={`${chat.title}, ${chat.projectName || 'no project'}`}>
              <button type="button" class="face-tile" class:current={on} aria-label={`${chat.title}, ${chat.projectName || 'no project'}`} aria-pressed={on} aria-disabled={off} data-testid="rail-chat" data-chat={chat.chat} data-project={chat.project} onpointerenter={() => hoverOn(key)} onpointerleave={() => hoverOff(key)} onfocus={() => focusOn(key)} onblur={() => focusOff(key)} onfocusin={() => focusOn(key)} onfocusout={() => focusOff(key)} oncontextmenu={(event) => openMenu(event, chat)} onclick={() => pick(chat)}>
                <FeegoMark size={FACE_PX} look={chatLook(chat)} life={active === key ? Life.Alive : Life.Still} />
                {#if chat.state === ChatState.Working}<span class="ind working" role="img" aria-label="Working" data-testid="chat-dot" data-state={chat.state}></span>
                {:else if chat.state === ChatState.Waiting}<span class="ind waiting" role="img" aria-label="Waiting for you" data-testid="chat-dot" data-state={chat.state}></span>{/if}
                {#if chat.icon}<span class="face-app"><img src={chat.icon} alt="" /></span>{/if}
                {#if off}<OpenMark />{/if}
              </button>
            </RailTip>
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
  </nav>
</Tooltip.Provider>

{#if menu}
  {@const chat = menu.chat}
  {@const archived = archivedOf(chat)}
  <div class="chat-menu fmenu" role="menu" data-testid="rail-chat-menu" style:left="{menu.x}px" style:top="{menu.y}px" oncontextmenu={(event) => event.preventDefault()}>
    <div class="fm-group">
      <button type="button" class="fm-row" role="menuitem" aria-label="Open beside" data-testid="rail-chat-beside" onclick={() => openAtSide(chat)}><Columns2 size={15} /><span class="fm-name">open beside</span></button>
      <button type="button" class="fm-row" role="menuitem" aria-label="Rename chat" data-testid="rail-chat-rename" onclick={() => beginRename(chat)}><Pencil size={15} /><span class="fm-name">rename</span></button>
      <button type="button" class="fm-row" role="menuitem" aria-label={archived ? 'Unarchive chat' : 'Archive chat'} data-testid="rail-chat-archive" onclick={() => toggleArchive(chat)}><Archive size={15} /><span class="fm-name">{archived ? 'unarchive' : 'archive'}</span></button>
      <button type="button" class="fm-row" role="menuitem" aria-label="Delete chat" data-testid="rail-chat-delete" onclick={() => removeChat(chat)}><Trash2 size={15} /><span class="fm-name">delete</span></button>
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

  .rail.open {
    width: 288px;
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
    padding: 16px 0 12px;
    --logo-top: 16px;
  }

  .rail.open .inner {
    align-items: stretch;
    width: 288px;
    padding: 16px 12px 12px;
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
    justify-content: start;
    padding-left: 4px;
    margin-bottom: 8px;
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

  .rail-actions {
    display: flex;
    flex: none;
    gap: 6px;
    width: 100%;
  }

  .rail-icon {
    display: grid;
    flex: none;
    place-items: center;
    width: 36px;
    height: 36px;
    padding: 0;
    border: 0;
    border-radius: 12px;
    background: var(--ui-input, #1a1a1a);
    color: var(--ui-text-2, #a09b92);
    cursor: pointer;
  }

  .rail-icon:hover {
    background: var(--ui-input-hover, #222);
    color: var(--ui-text, #f1efe9);
  }

  .new-chat {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 8px;
    min-width: 0;
    height: 36px;
    padding: 0 12px;
    border: 0;
    border-radius: 12px;
    background: var(--ui-input, #1a1a1a);
    color: var(--ui-text, #f1efe9);
    font: inherit;
    font-size: 13px;
    text-align: left;
    cursor: pointer;
  }

  .new-chat:hover {
    background: var(--ui-input-hover, #222);
  }

  .new-chat :global(svg) {
    width: 14px;
    height: 14px;
    color: var(--ui-text-2, #a09b92);
  }

  .search-box {
    display: flex;
    flex: none;
    align-items: center;
    gap: 8px;
    height: 36px;
    margin-top: 8px;
    padding: 0 10px;
    border-radius: 12px;
    background: #1a1a1a;
    box-shadow: inset 0 0 0 1px rgb(241 239 233 / 0.08);
    color: var(--ui-text-3, #8b877f);
  }

  .search-box:focus-within {
    box-shadow: inset 0 0 0 1px var(--ui-accent, #1f5eff);
  }

  .search-box :global(svg) {
    flex: none;
    width: 14px;
    height: 14px;
  }

  .search-box input {
    flex: 1;
    min-width: 0;
    height: 100%;
    padding: 0;
    border: 0;
    outline: 0;
    background: none;
    color: var(--ui-text, #f1efe9);
    font: inherit;
    font-size: 13px;
  }

  .search-box input::placeholder {
    color: #7c7872;
  }

  .filter-wrap {
    position: relative;
    flex: none;
  }

  .filter-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 24px;
    margin-top: 10px;
    padding: 0 6px;
    border: 0;
    border-radius: 8px;
    background: none;
    color: var(--ui-text-3, #8b877f);
    font: inherit;
    font-size: 12px;
    cursor: pointer;
  }

  .filter-btn:hover {
    background: var(--ui-input, #1a1a1a);
    color: var(--ui-text, #f1efe9);
  }

  .filter-btn :global(svg) {
    width: 12px;
    height: 12px;
  }

  .filter-menu {
    position: absolute;
    z-index: 90;
    top: calc(100% + 4px);
    left: 0;
    width: 200px;
    margin: 0;
  }

  .filter-menu .fm-row[aria-checked='true'] .fm-name {
    color: var(--ui-text, #f1efe9);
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

  .chat-menu .fm-row:hover {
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

  .chat-row.editing {
    padding: 8px 10px 8px 8px;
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

  .chat-item[aria-disabled='true'],
  .face-tile[aria-disabled='true'] {
    cursor: default;
  }

  .chat-item[aria-disabled='true'] > :global(:not(.open-mark)),
  .face-tile[aria-disabled='true'] > :global(:not(.open-mark)) {
    opacity: 0.35;
  }

  .face-tile :global(.open-mark) {
    position: absolute;
    right: 0;
    bottom: 0;
    margin: 0;
    padding: 0 3px;
    border-radius: 4px;
    background: #080808;
    font-size: 9px;
    line-height: 12px;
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
