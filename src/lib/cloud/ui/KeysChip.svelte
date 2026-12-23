<script lang="ts">
  type Props = { onopen: () => void };

  let { onopen }: Props = $props();
</script>

<button type="button" class="chip" onclick={onopen} data-testid="keys-chip">Keys missing</button>

<style>
  .chip {
    position: fixed;
    right: 16px;
    bottom: 16px;
    z-index: 50;
    padding: 8px 14px;
    border: 1px solid #ff6a1a;
    border-radius: 999px;
    background: rgb(24 24 24);
    color: #fff;
    font-family: var(--sans);
    font-size: 13px;
    cursor: pointer;
  }
</style>
