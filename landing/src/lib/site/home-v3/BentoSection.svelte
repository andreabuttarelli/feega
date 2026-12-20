<script lang="ts">
  import Cell from './Cell.svelte';
  import Head from './Head.svelte';
  import PanelCell from './real/PanelCell.svelte';
  import DeckCell from './real/DeckCell.svelte';
  import PresenceCell from './real/PresenceCell.svelte';
  import StudioCell from './real/StudioCell.svelte';
  import TalkCell from './real/TalkCell.svelte';
  import MachinesUi from './MachinesUi.svelte';
  import RepoUi from './RepoUi.svelte';
  import { Scene } from './real/chat-demo.svelte';
  import { LOGOS } from '../surface/logos';
  import { EDITORS, FRAMEWORKS, LEAD_AGENTS, WORKS_WITH_CLOSING } from '../home/works-with';
  import { lower } from '../lower';

  const STACK = [...EDITORS, ...FRAMEWORKS];

  const GEMINI = LEAD_AGENTS.find((agent) => agent.name === 'Gemini')!.icon;

  const AGENTS = [
    { name: 'claude', icon: LOGOS.Claude },
    { name: 'codex', icon: LOGOS.Codex },
    { name: 'gemini', icon: GEMINI },
    { name: 'opencode', icon: LOGOS.OpenCode },
    { name: 'antigravity', icon: LOGOS.Antigravity }
  ];
</script>

<section class="bento" id="bento" aria-labelledby="bento-title">
  <Head id="bento" title="everything else you need." lead="agents, your team, your stack. all in the same place." />

  <Cell span="big" title="your agent fixes it. you approve." copy="it edits the page. you swipe to approve.">
    <div class="pair">
      <PanelCell scene={Scene.Edit} height={480} />
      <DeckCell />
    </div>
  </Cell>

  <Cell span="wide" title="works with your agent." copy="bring the one you already use.">
    <ul class="logos">
      {#each AGENTS as agent (agent.name)}
        <li aria-label={agent.name}><span class="icon">{@html agent.icon}</span></li>
      {/each}
    </ul>
  </Cell>

  <Cell title="live presence." copy="see who is on the app.">
    <PresenceCell />
  </Cell>

  <Cell title="talk." copy="say it out loud.">
    <TalkCell />
  </Cell>

  <Cell span="wide" title="studios." copy="clients edit. you publish.">
    <StudioCell />
  </Cell>

  <Cell span="wide" title="team machines." copy="one machine for the whole team.">
    <MachinesUi />
  </Cell>

  <Cell span="wide" title="attach files in chat." copy="drop in a screenshot or a brief.">
    <PanelCell scene={Scene.Attach} height={230} />
  </Cell>

  <Cell span="wide" title="agents keep working." copy="even when the editor is closed.">
    <PanelCell scene={Scene.Background} height={350} />
  </Cell>

  <Cell span="wide" title="open source." copy="your code stays yours. no lock-in.">
    <RepoUi />
  </Cell>

  <Cell span="wide" title="runs on your stack." copy="your editor, your framework, your styles.">
    <ul class="stack">
      {#each STACK as item (item.name)}
        <li><span class="icon">{@html item.icon}</span>{lower(item.name)}</li>
      {/each}
      <li class="more">{lower(WORKS_WITH_CLOSING)}</li>
    </ul>
  </Cell>
</section>

<style>
  .bento {
    display: grid;
    gap: 12px;
  }

  .bento :global(.head) {
    grid-column: 1 / -1;
  }

  .logos {
    display: flex;
    align-items: center;
    justify-content: space-between;
    align-self: end;
    gap: 24px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .logos li {
    display: inline-flex;
    color: #fff;
  }

  .logos .icon,
  .logos .icon :global(svg) {
    width: 30px;
    height: 30px;
  }

  .pair {
    display: grid;
    gap: 10px;
    align-content: center;
  }

  @media (min-width: 900px) {
    .pair {
      grid-template-columns: minmax(0, 4fr) minmax(0, 5fr);
      align-items: start;
    }
  }

  .stack {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .stack li {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px;
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 10px;
    background: #171717;
    color: #fff;
    font-size: 15px;
  }

  .stack .more {
    color: rgba(255, 255, 255, 0.55);
  }

  .icon {
    display: inline-flex;
    width: 20px;
    height: 20px;
  }

  .icon :global(svg) {
    width: 20px;
    height: 20px;
  }

  @media (min-width: 900px) {
    .bento {
      grid-template-columns: repeat(4, minmax(0, 1fr));
      grid-auto-rows: auto;
    }
  }
</style>
