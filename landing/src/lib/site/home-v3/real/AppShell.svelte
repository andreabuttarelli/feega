<script lang="ts">
  import type { Snippet } from 'svelte';
  import ActionPill from '../../../../../../inspect/src/webview/ActionPill.svelte';
  import ChatShell from '../../../../../../inspect/src/webview/ChatShell.svelte';
  import LogoMenu from '../../../../../../inspect/src/webview/LogoMenu.svelte';
  import PublishButton from '../../../../../../inspect/src/webview/PublishButton.svelte';
  import ShareMenu from '../../../../../../inspect/src/webview/ShareMenu.svelte';
  import SideRail from '../../../../../../inspect/src/webview/SideRail.svelte';
  import WorkTabs from '../../../../../../inspect/src/webview/WorkTabs.svelte';
  import { presence } from '../../../../../../inspect/src/webview/header-presence.svelte';
  import { selfAvatar } from '../../../../../../inspect/src/webview/avatars';
  import { ShareItem } from '../../../../../../inspect/src/webview/share-menu';
  import { NO_PUBLISH } from '../../../../../../inspect/src/webview/publish-button';
  import { ProjectKind, ProjectStatus } from '../../../../../../inspect/src/webview/project-menu';
  import { ColumnWidth, SideTab } from '../../../../../../inspect/src/webview/chat-layout';
  import { freshLayout, loneView } from '../../../../../../inspect/src/webview/pane-layout';
  import { ChatSide } from '../../../../../../inspect/src/view-places';
  import { Piece, SHELL, Zone } from '../../../../../../inspect/src/webview/shell-plan';
  import { LogoPlace } from '../../../../../../inspect/src/webview/logo-menu';
  import { AccountState, Mode } from '../../../../../../inspect/src/messages';
  import Skin from './Skin.svelte';
  import { PROJECT } from './project';

  type Props = { column: Snippet; page: Snippet; tab: string; chatPx: number; mode?: Mode; kind?: SideTab; titles?: string[]; onselect?: (title: string) => void };

  let { column, page, tab, chatPx, mode = Mode.Navigate, kind = SideTab.Page, titles = [], onselect }: Props = $props();

  const NOOP = () => undefined;
  const RAIL_PROJECTS = [{ key: PROJECT, kind: ProjectKind.Open, name: PROJECT, status: ProjectStatus.Ready, working: false, waiting: 0, current: true, at: 0, icon: null }];

  const tabs = $derived((titles.length ? titles : [tab]).map((title) => ({ id: title, kind, arg: title, title, pinned: false })));

  const views = $derived({ layout: freshLayout(tab), views: loneView(tab), keeps: [], lead: tab, headed: false, holds: () => true, strip: workTabs, head: empty, body: empty, onlayout: NOOP, onfocus: NOOP, onplace: NOOP, canplace: () => false });

  presence.me = selfAvatar('you@feega.app');
  presence.peers = [
    { userId: 'sofia', name: 'Sofia Conti', role: 'editor' as const },
    { userId: 'marco', name: 'Marco Ferri', role: 'viewer' as const }
  ];
  presence.jump = NOOP;
</script>

{#snippet logo(place: LogoPlace)}
  <LogoMenu {place} account={{ state: AccountState.SignedOut }} onaccount={NOOP} facts={null} values={null} onsetting={NOOP} commands={[]} oncommand={NOOP} onplugins={NOOP} onconnect={NOOP} onlink={NOOP} />
{/snippet}

{#snippet rail()}
  <SideRail projects={RAIL_PROJECTS} account="you@feega.app" team={null} onact={NOOP} onsignin={NOOP} onsignout={NOOP} oninvite={NOOP} {logo} />
{/snippet}

{#snippet share()}
  <ShareMenu items={[ShareItem.Share]} onpick={NOOP} />
{/snippet}

{#snippet publish()}
  <PublishButton publish={NO_PUBLISH} oninfo={NOOP} ondeploy={async () => undefined} onagent={NOOP} oncopy={NOOP} onopen={NOOP} plain />
{/snippet}

{#snippet workTabs()}
  <WorkTabs pieces={SHELL.zones[Zone.Tabs]} {share} {publish} {tabs} active={tab} wide={false} entries={() => null} lists={() => null} onselect={(picked) => onselect?.(picked.id)} onclose={NOOP} onpin={NOOP} onduplicate={NOOP} onothers={NOOP} onreopen={NOOP} recent={[]} onrestore={NOOP} onmove={NOOP} onopen={NOOP} onlist={NOOP} splitId={null} cansplit={() => false} onsplit={NOOP} onwide={NOOP} onadd={NOOP} />
{/snippet}

{#snippet pill()}
  <ActionPill pieces={SHELL.zones[Zone.Pill]} canUndo={false} canRedo={false} groups={[]} language={null} onundo={NOOP} onredo={NOOP} onpreview={NOOP} oncomments={NOOP} {mode} onmode={NOOP} />
{/snippet}

{#snippet empty()}{/snippet}

<Skin>
  <ChatShell plan={SHELL} width={ColumnWidth.Wanted} dragged={chatPx} resumed={chatPx} widthKey={null} panel={false} panelPx={0} pageHidden={false} projectDrawn thumbing={false} side={ChatSide.Left} onside={NOOP} room={{ w: 0, h: 0 }} {views} floating={false} floatKey={PROJECT} onback={NOOP} pieces={{ [Piece.Projects]: rail, [Piece.Chat]: column }} {page} {pill} over={empty} dialogs={empty} />
</Skin>

<style>
  :global(.skin [data-testid='swipes-count']),
  :global(.skin [data-testid='chat-proposal']) {
    display: none !important;
  }
</style>
