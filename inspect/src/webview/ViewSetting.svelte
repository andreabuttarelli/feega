<script lang="ts">
  import { chooseSetting, view } from './view-actions.svelte';
  import { MoveSetting } from './view-manners';

  const CHOICES: { value: MoveSetting; label: string }[] = [
    { value: MoveSetting.Always, label: 'always' },
    { value: MoveSetting.Asked, label: 'when I ask' },
    { value: MoveSetting.Never, label: 'never' }
  ];
</script>

<label class="row" data-testid="view-setting">
  <span>your agent may move my view</span>
  <select value={view.setting} onchange={(event) => chooseSetting(event.currentTarget.value as MoveSetting)}>
    {#each CHOICES as choice (choice.value)}
      <option value={choice.value}>{choice.label}</option>
    {/each}
  </select>
</label>

<style>
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    font-size: 13px;
  }

  select {
    border: 0;
    border-radius: 14px;
    padding: 6px 10px;
    background: #262626;
    color: #fff;
    font: inherit;
  }
</style>
