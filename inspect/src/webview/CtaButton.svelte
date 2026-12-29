<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import { CtaLook } from './cta-look';

  type Props = HTMLButtonAttributes & { look?: CtaLook; children: Snippet };

  let { look = CtaLook.Quiet, children, ...rest }: Props = $props();
</script>

<button type="button" class="cta" data-look={look} {...rest}>{@render children()}</button>

<style>
  .cta {
    height: var(--sh-h40, 40px);
    padding: 0 18px;
    border: 0;
    border-radius: 999px;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--sh-t15, 15px);
    cursor: pointer;
  }

  .cta:hover {
    background: var(--ui-input-hover);
  }

  .cta:focus-visible {
    outline: 2px solid var(--ui-accent);
    outline-offset: 2px;
  }

  .cta[data-look='main'] {
    background: var(--ui-orange);
    color: #fff;
  }

  .cta:disabled {
    background: var(--ui-input);
    color: var(--ui-text-2);
    cursor: default;
  }
</style>
