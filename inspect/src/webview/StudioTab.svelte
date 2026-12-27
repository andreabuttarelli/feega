<script lang="ts">
  import { CollectionKind, type CmsSelection } from './cms';
  import CollectionsBar from './CollectionsBar.svelte';
  import ScheduleBox from './ScheduleBox.svelte';
  import { studio } from './studio-state.svelte';

  const FALLBACK: CmsSelection = { kind: CollectionKind.Pages, route: '/' };
</script>

<div class="studio" data-testid="studio-tab">
  <div class="studio-list">
    <CollectionsBar pages={studio.pages} views={studio.views} dots={studio.dots} selection={studio.selection ?? FALLBACK} sets={studio.sets} onset={(id) => studio.open({ kind: CollectionKind.Entries, id })} onpage={(route) => studio.open({ kind: CollectionKind.Pages, route })} onview={studio.openView} onlink={studio.link} />
  </div>
  <div class="studio-actions">
    {#if studio.invite}<button type="button" class="studio-row" data-testid="studio-invite" onclick={studio.inviteClient}>invite a client</button>{/if}
    {#if studio.team}<ScheduleBox disabled={studio.changes === 0} onschedule={studio.schedule} />{/if}
    {#if studio.finishLabel}<button type="button" class="studio-go" data-testid="studio-finish" disabled={!studio.canFinish} onclick={studio.finish}>{studio.finishLabel}</button>{/if}
  </div>
</div>
