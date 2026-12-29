<script lang="ts">
  import { coloursOf, presentOf, type LivePerson } from '$lib/web-boards/live';
  import { loadPeople } from '$lib/web-boards/reader';

  type Props = { people: LivePerson[]; onshow?: (item: string) => void };

  let { people, onshow = () => undefined }: Props = $props();
</script>

{#await loadPeople() then { Avatars }}
  <div class="web-look"><Avatars peers={people.map(presentOf)} colours={coloursOf(people)} onjump={({ selection }) => selection && onshow(selection)} /></div>
{/await}
