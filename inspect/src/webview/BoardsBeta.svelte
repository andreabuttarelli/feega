<script lang="ts">
  import { BOARDS_BETA_LABEL, BOARDS_BETA_NOTE } from './boards-beta';
</script>

<span class="beta" data-testid="boards-beta" title={BOARDS_BETA_NOTE}>{BOARDS_BETA_LABEL}</span>

<style>
  .beta {
    flex: none;
    padding: 1px 6px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-weight: 400;
    line-height: 1.4;
    cursor: default;
  }
</style>
