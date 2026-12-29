<script lang="ts">
  import type { Snippet } from 'svelte';

  type Props = { testid: string; text: string; children?: Snippet };

  let { testid, text, children }: Props = $props();
</script>

<div class="note" role="status" data-testid={testid}>
  <span>{text}</span>
  {@render children?.()}
</div>

<style>
  .note {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
    margin: 0 14px 10px;
    padding: 8px 8px 8px 16px;
    border-radius: 14px;
    background: #1f1f1f;
    color: #f1efe9;
    font-size: 14px;
    line-height: 1.4;
  }

  span {
    flex: 1 1 220px;
    padding: 4px 0;
  }

  .note :global(button),
  .note :global(a) {
    min-height: 34px;
    padding: 0 14px;
    border: 0;
    border-radius: 999px;
    background: #333;
    color: #fff;
    font: inherit;
    font-weight: 500;
    line-height: 34px;
    text-decoration: none;
    cursor: pointer;
  }
</style>
