<script lang="ts">
  type Props = { count: number; onopen: () => void };

  let { count, onopen }: Props = $props();

  const label = $derived(`${count} ${count === 1 ? 'key' : 'keys'} empty`);
</script>

<button type="button" class="chip" onclick={onopen} data-testid="keys-chip">{label}</button>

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
