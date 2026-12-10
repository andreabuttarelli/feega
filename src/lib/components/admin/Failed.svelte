<script lang="ts">
  let { text = "Couldn't load this table." }: { text?: string } = $props();
</script>

<p class="note">{text}</p>
