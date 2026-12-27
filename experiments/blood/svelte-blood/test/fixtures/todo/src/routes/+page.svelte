<script lang="ts">
  import { onMount } from 'svelte';
  import TodoItem from '$lib/TodoItem.svelte';
  import type { Todo } from '$lib/types';

  let todos = $state<Todo[]>([{ id: 1, title: 'Write the spec', done: true }, { id: 2, title: 'Ship it', done: false }]);
  let draft = $state('');
  let nextId = $state(3);
  let filter = $state<'all' | 'open' | 'done'>('all');
  let visible = $derived(todos.filter((t) => filter === 'all' || (filter === 'done') === t.done));
  let remaining = $derived(todos.filter((t) => !t.done).length);

  function add(e: Event) {
    e.preventDefault();
    if (!draft.trim()) return;
    todos.push({ id: nextId, title: draft.trim(), done: false });
    nextId++;
    draft = '';
  }
  function toggle(id: number) {
    todos = todos.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
  }
  function remove(id: number) {
    todos = todos.filter((t) => t.id !== id);
  }

  onMount(async () => {
    todos = await (await fetch('/api/todos')).json();
  });
  $effect(() => {
    localStorage.setItem('todos', JSON.stringify(todos));
  });
</script>

<h1>Todos</h1>
<p class="count">{remaining} remaining</p>
<form class="flex gap-2" onsubmit={add}>
  <input class="flex-1 border rounded p-2" placeholder="What next?" bind:value={draft} />
  <button type="submit" class="px-4 py-2 rounded bg-primary text-white">Add</button>
</form>
<div class="flex gap-2 py-3">
  <button class="chip" class:selected={filter === 'all'} onclick={() => (filter = 'all')}>All</button>
  <button class="chip" class:selected={filter === 'open'} onclick={() => (filter = 'open')}>Open</button>
  <button class="chip" class:selected={filter === 'done'} onclick={() => (filter = 'done')}>Done</button>
</div>
{#if visible.length === 0}
  <p class="count">Nothing here.</p>
{:else}
  <ul>
    {#each visible as todo (todo.id)}
      <TodoItem {todo} ontoggle={toggle} ondelete={remove} />
    {/each}
  </ul>
{/if}

<style>
  .count { color: var(--muted); }
  .chip { padding: 4px 12px; border: 1px solid var(--muted); border-radius: 999px; }
  .selected { background: var(--primary); color: #fff; }
</style>
