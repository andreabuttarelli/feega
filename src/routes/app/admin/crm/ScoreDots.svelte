<script lang="ts">
  const DOTS = [1, 2, 3, 4, 5];

  let { score }: { score: number | null } = $props();
</script>

<span class="score" role="img" aria-label={score ? `Score ${score} of 5` : 'No score'}>
  {#each DOTS as dot (dot)}<i class:on={score !== null && dot <= score}></i>{/each}
</span>
