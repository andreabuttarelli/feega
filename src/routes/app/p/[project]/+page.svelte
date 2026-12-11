<script lang="ts">
  import CloudApp from '$lib/cloud/CloudApp.svelte';

  let { data } = $props();
</script>

<CloudApp access={data.access} editors={data.editors} teamBanner={data.teamBanner} freeDaysLeft={data.freeDaysLeft} email={data.profile?.email ?? ''} />
