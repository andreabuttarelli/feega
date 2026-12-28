<script lang="ts">
  import { CompactChoice, MIN_NOTE, MIN_TOKENS, choicesFor, parseTokens, type CompactSetting } from '../host/ai/auto-compact';

  type Props = { setting: CompactSetting; limit: number | null; supported: boolean; who: string; onchange: (setting: CompactSetting) => void; testid?: string };

  const CUSTOM = 'custom';
  const AGENT = 'agent';
  const kilo = (tokens: number): string => (tokens >= 1_000_000 ? `${tokens / 1_000_000}M` : `${Math.round(tokens / 1000)}K`);

  let { setting, limit, supported, who, onchange, testid = 'compact' }: Props = $props();

  const presets = $derived(choicesFor(limit));
  const inPresets = $derived(setting.kind === CompactChoice.Tokens && presets.includes(setting.tokens));
  const selected = $derived(setting.kind === CompactChoice.Agent ? AGENT : inPresets && setting.kind === CompactChoice.Tokens ? String(setting.tokens) : CUSTOM);
  let custom = $state('');
  let editing = $state(false);
  const showField = $derived(editing || selected === CUSTOM);
  const typed = $derived(parseTokens(custom));
  const problem = $derived(custom.trim() === '' ? null : typed === null ? 'Use a number like 250k or 250000.' : typed < MIN_TOKENS ? MIN_NOTE : limit !== null && typed > limit ? `This model stops at ${kilo(limit)}.` : null);

  function pick(value: string) {
    editing = value === CUSTOM;
    if (value === AGENT) {
      onchange({ kind: CompactChoice.Agent });
    } else if (value !== CUSTOM) {
      onchange({ kind: CompactChoice.Tokens, tokens: Number(value) });
    }
  }

  function commit() {
    if (typed !== null && !problem) {
      onchange({ kind: CompactChoice.Tokens, tokens: typed });
    }
  }
</script>

{#if !supported}
  <span class="decided" data-testid="{testid}-decided">Decided by {who}</span>
{:else}
  <div class="choice" data-testid={testid}>
    <select value={selected} aria-label="Compact at" data-testid="{testid}-select" onchange={(e) => pick(e.currentTarget.value)}>
      <option value={AGENT}>Agent's limit</option>
      {#each presets as tokens (tokens)}<option value={String(tokens)}>{kilo(tokens)}</option>{/each}
      <option value={CUSTOM}>Custom</option>
    </select>
    {#if showField}
      <input type="text" inputmode="numeric" placeholder="250k" value={setting.kind === CompactChoice.Tokens && !inPresets ? kilo(setting.tokens) : custom} aria-label="Custom tokens" data-testid="{testid}-custom" oninput={(e) => (custom = e.currentTarget.value)} onchange={commit} />
      <p class="hint" data-testid="{testid}-hint">{problem ?? MIN_NOTE}</p>
    {/if}
  </div>
{/if}

<style>
  .choice {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  select,
  input {
    padding: 4px 8px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: inherit;
    font: inherit;
  }

  .hint,
  .decided {
    margin: 0;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }
</style>
