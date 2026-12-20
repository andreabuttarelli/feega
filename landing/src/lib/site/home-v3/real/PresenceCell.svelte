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

  const ROUTE = [
    { x: 24, y: 44 },
    { x: 70, y: 70 },
    { x: 96, y: 34 }
  ];

  const cursorsAt = (step: number): AgentCursorView[] => [
    { id: 'claude', name: 'claude', seed: 'claude', provider: 'claude', color: '#0a84ff', label: 'editing Hero', at: Date.now(), point: ROUTE[step % ROUTE.length] },
    { id: 'codex', name: 'codex', seed: 'codex', provider: 'codex', color: '#ff5a14', label: '', at: Date.now(), point: ROUTE[(step + 1) % ROUTE.length] }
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
    min-height: 110px;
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
    gap: 8px;
    height: 110px;
    padding: 0 24px;
  }

  .headline {
    height: 12px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
  }

  .short {
    width: 60%;
  }

  .button {
    width: 72px;
    height: 24px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-accent);
  }
</style>
