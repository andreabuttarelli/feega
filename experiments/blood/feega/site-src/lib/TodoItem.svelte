<script lang="ts">
  import type { Todo } from '$lib/types';
  let { todo, ontoggle, ondelete }: { todo: Todo; ontoggle: (id: number) => void; ondelete: (id: number) => void } = $props();
</script>

<li class="flex items-center gap-2 p-2">
  <input type="checkbox" checked={todo.done} onchange={() => ontoggle(todo.id)} aria-label="Done" />
  <span class="title" class:done={todo.done}>{todo.title}</span>
  <button class="ml-auto px-2 rounded text-red-600" onclick={() => ondelete(todo.id)}>Delete</button>
</li>

<style>
  .title { font-size: 15px; }
  .done { color: var(--muted); opacity: 0.6; }
</style>
