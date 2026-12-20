<script lang="ts">
  import Cell from './Cell.svelte';
  import Head from './Head.svelte';
  import ProvidersUi from './ProvidersUi.svelte';
  import ConnectorsUi from './ConnectorsUi.svelte';
  import TeamRelayUi from './TeamRelayUi.svelte';
  import TalkCell from './real/TalkCell.svelte';
  import RepoUi from './RepoUi.svelte';
  import StackUi from './StackUi.svelte';
</script>

<section class="bento" id="bento" aria-labelledby="bento-title">
  <Head id="bento" title="built for your team, your tools, and your stack" lead="bring your own provider, connect your apps, collaborate over a secure relay, and keep full control of your code." />

  <Cell span="three" phone={{ width: 564, height: 369 }} title="works with any provider" copy="bring claude, codex, antigravity, opencode, pi, and more.">
    <ProvidersUi />
  </Cell>

  <Cell span="three" phone={{ width: 572, height: 293 }} title="connected to your apps" copy="proactive agents read analytics, issues, and designs, and push changes straight back.">
    <ConnectorsUi />
  </Cell>

  <Cell span="four" phone={{ width: 880, height: 322 }} title="built for teams. remote &amp; real-time" copy="share local projects over an encrypted E2E relay, edit together live, and let clients update copy in studios.">
    <TeamRelayUi />
  </Cell>

  <Cell span="two" phone={{ width: 520, height: 200 }} title="talk to your canvas" copy="speak edits out loud while you inspect.">
    <TalkCell />
  </Cell>

  <Cell span="three" phone={{ width: 568, height: 192 }} title="open source. local-first" copy="runs directly on your machine with zero lock-in, or self-host it wherever you want.">
    <RepoUi />
  </Cell>

  <Cell span="three" phone={{ width: 520, height: 120 }} title="runs on your stack" copy="your editor, your framework, your styles. no migration required.">
    <StackUi />
  </Cell>
</section>

<style>
  .bento {
    display: grid;
    gap: 14px;
  }

  .bento :global(.head) {
    grid-column: 1 / -1;
  }

  @media (min-width: 900px) {
    .bento {
      grid-template-columns: repeat(6, minmax(0, 1fr));
      gap: 16px;
    }
  }
</style>
