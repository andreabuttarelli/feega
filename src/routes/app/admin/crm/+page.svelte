<script lang="ts">
  import { CRM_HOME } from '$lib/admin/pages';
  import TodayStrip from './TodayStrip.svelte';
  import Unavailable from './Unavailable.svelte';

  let { data } = $props();
</script>

{#if data.unavailable}
  <Unavailable />
{:else}
  <TodayStrip due={data.board.due} today={data.board.today} href={(id) => `${CRM_HOME}/contacts/${id}`} />
  <p class="note">{data.board.total} contacts. <a href="{CRM_HOME}/contacts">Open the list</a>.</p>
{/if}
