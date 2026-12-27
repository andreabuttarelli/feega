<script lang="ts">
  import GitBranch from '@lucide/svelte/icons/git-branch';
</script>

<button type="button" class="branch-chip"><GitBranch size={13} /><span>main</span></button>

<style>
  .branch-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: var(--sh-stack);
    padding: 0 10px;
    border: 0;
    border-radius: 999px;
    background: var(--sh-card);
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--sh-t13);
  }
</style>
