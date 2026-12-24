<script lang="ts" generics="T extends string">
  type Props = { options: { value: T; label: string }[]; value: T; label: string; testid?: string; onpick?: (value: T) => void };

  let { options, value = $bindable(), label, testid, onpick = (next) => (value = next) }: Props = $props();

  const STEPS: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };

  function arrows(event: KeyboardEvent) {
    const step = STEPS[event.key];
    if (!step) {
      return;
    }
    event.preventDefault();
    const at = options.findIndex((one) => one.value === value);
    const group = (event.currentTarget as HTMLElement).parentElement;
    onpick(options[(at + step + options.length) % options.length].value);
    queueMicrotask(() => group?.querySelector<HTMLElement>('[aria-checked=true]')?.focus());
  }
</script>

<div class="segmented" role="radiogroup" aria-label={label} data-testid="segmented">
  {#each options as option (option.value)}
    <button type="button" role="radio" aria-checked={value === option.value} class:on={value === option.value} tabindex={value === option.value ? 0 : -1} data-testid={testid ? `${testid}-${option.value}` : undefined} onclick={() => onpick(option.value)} onkeydown={arrows}>{option.label}</button>
  {/each}
</div>

<style>
  .segmented {
    display: flex;
    gap: 2px;
    height: var(--seg-h, 28px);
    padding: 2px;
    border-radius: var(--seg-r, var(--ui-radius-sm));
    background: var(--ui-input);
  }

  button {
    flex: 1;
    min-width: 0;
    padding: 0 var(--seg-pad, 8px);
    border: 0;
    border-radius: var(--seg-r, 3px);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--seg-text, var(--ui-text-sm));
    white-space: nowrap;
    cursor: pointer;
  }

  button.on {
    background: var(--ui-thumb);
    color: var(--ui-thumb-ink);
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.2);
  }
</style>
