<script lang="ts">
  import Skin from './Skin.svelte';
  import ProviderChoice from '../../../../../../inspect/src/webview/ProviderChoice.svelte';
  import { markOf } from '../../../../../../inspect/src/webview/ai-view';
  import type { AcpId, AcpAgent } from '../../../../../../inspect/src/host/ai/acp-agents';

  const NOOP = () => undefined;

  const installed = (id: `${AcpId}`, label: string): AcpAgent => ({ id: id as AcpId, label, installed: true, install: '', adapter: true });

  const AGENTS = [installed('claude', 'Claude Code'), installed('codex', 'Codex'), installed('antigravity', 'Antigravity'), installed('opencode', 'OpenCode'), installed('pi', 'Pi'), installed('kiro', 'Kiro')];
</script>

{#snippet glyph(id: string, label: string, size: number)}
  {@const m = markOf(id, label)}
  {#if m.logo}
    <svg width={size} height={size} viewBox={m.logo.viewBox} fill="currentColor" aria-hidden="true"><path d={m.logo.path} /></svg>
  {:else}
    <span style:font-size="{size * 0.6}px" aria-hidden="true">{m.initial}</span>
  {/if}
{/snippet}

<div class="frame" inert>
  <Skin>
    <div class="sheet">
      <ProviderChoice agents={AGENTS} credits={null} onPhone={false} {glyph} onuse={NOOP} onsignin={NOOP} onbuy={NOOP} onopen={NOOP} oncopy={NOOP} oncheck={NOOP} />
    </div>
  </Skin>
</div>

<style>
  .frame {
    width: 100%;
    height: 100%;
    overflow: hidden;
    border-radius: 14px 0 0 0;
  }

  .sheet {
    width: 100%;
    padding: 20px;
    overflow: hidden;
    background: var(--chat-surface);
  }
</style>
