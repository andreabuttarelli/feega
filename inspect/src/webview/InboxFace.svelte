<script lang="ts">
  import FeegoMark from './FeegoMark.svelte';
  import PersonaAvatar from './PersonaAvatar.svelte';
  import { chatLook } from './chat-look';
  import { desk } from './desk-state.svelte';
  import { Life } from './glance';
  import type { InboxEntry } from './inbox-entries.svelte';

  let { entry }: { entry: InboxEntry } = $props();

  const FACE_PX = 28;

  const chat = $derived(entry.chat ? desk.state?.chats.find((one) => one.chat === entry.chat) : undefined);
</script>

{#if entry.chat}<FeegoMark size={FACE_PX} look={chatLook({ chat: entry.chat, face: chat?.face ?? null })} life={Life.Still} />{:else}<PersonaAvatar seed={entry.agent} size={FACE_PX} />{/if}
