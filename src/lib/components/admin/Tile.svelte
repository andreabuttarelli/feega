<script lang="ts">
  let { value, label }: { value: string | number; label: string } = $props();
</script>

<div class="tile"><span class="value">{value}</span><span class="label">{label}</span></div>
