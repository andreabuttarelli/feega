<script lang="ts">
  import GithubPage from '$lib/components/settings/pages/GithubPage.svelte';

  let { data } = $props();
</script>

<GithubPage {data} />
