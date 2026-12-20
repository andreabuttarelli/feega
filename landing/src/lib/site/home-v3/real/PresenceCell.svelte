<script lang="ts">
  import { onMount, type Component } from 'svelte';
  import Ui from './Ui.svelte';
  import type { AgentCursorView } from '../../../../../../inspect/src/webview/agent-place';

  const TICK_MS = 1600;
  const ME = { userId: 'self', initials: 'A', colour: '#0a84ff', title: 'You · andrea@studio.dev' };

  const PEERS = [
    { userId: 'sara', name: 'Sara Rossi', role: 'editor' as const },
    { userId: 'luca', name: 'Luca Bianchi', role: 'viewer' as const }
  ];

  const DESIGNER_ROUTE = [
    { x: 12, y: 18 },
    { x: 54, y: 78 },
    { x: 26, y: 46 }
  ];

  const QA_ROUTE = [
    { x: 126, y: 74 },
    { x: 132, y: 18 },
    { x: 118, y: 84 }
  ];

  const cursorsAt = (step: number): AgentCursorView[] => [
    { id: 'designer', name: 'designer', seed: 'feega', provider: '', color: '#0a84ff', label: 'editing Hero', at: Date.now(), point: DESIGNER_ROUTE[step % DESIGNER_ROUTE.length] },
    { id: 'qa', name: 'qa agent', seed: 'qa-agent', provider: '', color: '#ff5100', label: '', at: Date.now(), point: QA_ROUTE[step % QA_ROUTE.length] }
  ];

  let Avatars = $state.raw<Component<any> | null>(null);
  let Cursors = $state.raw<Component<any> | null>(null);
  let cursors = $state.raw<AgentCursorView[]>(cursorsAt(0));
  let clock = $state(Date.now());

  onMount(() => {
    let step = 0;
    const timer = setInterval(() => {
      step += 1;
      clock = Date.now();
      cursors = cursorsAt(step);
    }, TICK_MS);

    void Promise.all([import('../../../../../../inspect/src/webview/PeerAvatars.svelte'), import('../../../../../../inspect/src/webview/AgentCursors.svelte')]).then(([avatars, agents]) => {
      Avatars = avatars.default;
      Cursors = agents.default;
    });

    return () => clearInterval(timer);
  });
</script>

<div class="slot">
  <Ui>
    <div class="bar">
      <span class="title">Hero</span>
      {#if Avatars}
        <Avatars peers={PEERS} me={ME} onjump={() => undefined} />
      {/if}
    </div>

    <div class="page">
      <span class="headline"></span>
      <span class="headline short"></span>
      <span class="button"></span>
      {#if Cursors}
        <Cursors {cursors} {clock} />
      {/if}
    </div>
  </Ui>
</div>

<style>
  .slot {
    display: grid;
    min-height: 184px;
  }

  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: var(--ui-header-h);
    padding: 0 10px 0 14px;
    border-bottom: 1px solid var(--ui-divider);
    font-size: var(--ui-text-sm);
    color: var(--ui-text-2);
  }

  .page {
    position: relative;
    display: grid;
    align-content: center;
    gap: 10px;
    height: 144px;
    padding: 0 22px;
    background-image: radial-gradient(rgba(255, 255, 255, 0.06) 1px, transparent 1px);
    background-size: 16px 16px;
  }

  .headline {
    height: 11px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
  }

  .short {
    width: 58%;
  }

  .button {
    width: 74px;
    height: 24px;
    border-radius: 999px;
    background: var(--ui-accent);
  }
</style>
