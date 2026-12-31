<script lang="ts">
  import { untrack } from 'svelte';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import { FLOAT_GLYPH, FLOAT_HINT, ICON_SVG, floatingOf, iconOf } from './layer-icons';
  import Eye from '@lucide/svelte/icons/eye';
  import EyeOff from '@lucide/svelte/icons/eye-off';
  import Lock from '@lucide/svelte/icons/lock';
  import Unlock from '@lucide/svelte/icons/lock-open';
  import { AddKind, AddPlace } from '@feega/live-edit/add-node';
  import { Place } from '@feega/live-edit/move-node';
  import type { LayerNode, Pick, Source } from '../messages';
  import { ADD_DRAG_TYPE, rowPlace } from './insert-drop';
  import { sourceText } from './page-bridge';
  import { lineKey, type Flags } from './problem-pins';
  import { actionsOf, roleOf } from './roles';
  import { hiddenHere } from './layer-state';
  import { Shortcut, isMac, shortcutOf } from './selection-keys';
  import { onMount } from 'svelte';
  import { RowState } from '../messages';
  import { ROW_PX, rowRange, scrolledTo, WINDOW_FROM_ROWS } from './tree-window';
  import './tree-rows.css';

  type Props = {
    nodes: LayerNode[];
    picked: Pick | null;
    selected: Set<string>;
    badge?: string;
    lit?: string | null;
    flags?: Flags;
    open: Record<string, boolean>;
    onselect: (source: Source, instance: number, e?: MouseEvent) => void;
    onhover: (source: Source | null, instance: number) => void;
    onopen: (source: Source) => void;
    onmove: (from: Source, to: Source, place: Place) => void;
    dragging: { source: Source | null; name: string; component: boolean; parentFile: string | null; hint: { id: string; place: AddPlace } | null };
    oncontext: (source: Source, instance: number, at: { x: number; y: number }) => void;
    onadd: (kind: AddKind, source: Source, place: AddPlace) => void;
    onusage: (file: string, from: string, to: string, place: Place) => void;
    hidden: Set<string>;
    locked: Set<string>;
    ontoggle: (flag: 'hidden' | 'locked', source: Source) => void;
    onfocus: (node: LayerNode) => void;
    ondelete: (source: Source, instance: number) => void;
    onrename?: (id: string, name: string) => void;
    onname?: (source: Source, name: string) => void;
    onretry?: (id: string) => void;
  };

  let { nodes, picked, selected, badge = '', lit = null, flags = {}, open, onselect, onhover, onopen, onmove, dragging, onusage, hidden, locked, ontoggle, oncontext, onadd, onfocus, ondelete, onrename, onname, onretry }: Props = $props();

  let renaming = $state<string | null>(null);

  function finishRename(e: Event, node: LayerNode) {
    const name = (e.currentTarget as HTMLInputElement).value;
    const asked = renaming !== null && name !== node.name;
    renaming = null;
    if (!asked) {
      return;
    }
    if (node.renameId) {
      onrename?.(node.renameId, name);
      return;
    }
    node.source && onname?.(node.source, name);
  }

  const renamable = (node: LayerNode): boolean => (node.renameId ? onrename !== undefined : onname !== undefined && node.source !== null && !node.component && visual(node));

  const focusSelected = (input: HTMLInputElement) => (input.focus(), input.select());

  function onRenameKey(e: KeyboardEvent & { currentTarget: HTMLInputElement }) {
    e.stopPropagation();
    if (e.key !== 'Enter' && e.key !== 'Escape') {
      return;
    }
    renaming = e.key === 'Enter' ? renaming : null;
    e.currentTarget.closest<HTMLElement>('.tree-row')?.focus();
  }

  const INDENT_PX = 12;
  const STATE_LABEL: Record<RowState, string> = { [RowState.Loading]: 'Loading…', [RowState.Failed]: "Can't read" };
  const flagOf = (n: LayerNode) => (n.source ? flags[lineKey(n.source)] : undefined);
  const EDGE_BAND = 0.25;
  const key = (n: LayerNode) => (n.source ? sourceText(n.source) : `group:${n.name}`);
  const isPicked = (n: LayerNode) => picked !== null && n.source !== null && sourceText(picked.source) === sourceText(n.source);
  const actions = (n: LayerNode) => actionsOf(roleOf({ tag: n.tag, ownText: false, inlineText: false, elements: n.children.length, display: n.display }));
  const visual = (n: LayerNode) => n.source !== null && actions(n).visibility;
  const choose = (n: LayerNode, e?: MouseEvent) => (n.source ? onselect(n.source, n.instance, e) : (open[key(n)] = !open[key(n)]));

  type Entry = { node: LayerNode; id: string; path: string; depth: number; parentFile: string | null };

  function flatten(level: LayerNode[], depth: number, parentFile: string | null, parentPath: string, out: Entry[]): Entry[] {
    for (const node of level) {
      const id = key(node);
      const path = `${parentPath}>${id}#${node.instance}`;
      out.push({ node, id, path, depth, parentFile });
      if (node.children.length && open[id]) {
        flatten(node.children, depth + 1, node.source?.file ?? null, path, out);
      }
    }

    return out;
  }

  const entries = $derived(flatten(nodes, 0, null, '', []));
  const windowed = $derived(entries.length > WINDOW_FROM_ROWS);

  let host = $state<HTMLElement | null>(null);
  let scroller: HTMLElement | null = null;
  let offset = 0;
  let view = $state({ top: 0, height: 0 });

  const range = $derived(windowed ? rowRange(view, entries.length) : { first: 0, last: entries.length });
  const shown = $derived(entries.slice(range.first, range.last));

  const scrollParentOf = (el: HTMLElement): HTMLElement => {
    for (let at = el.parentElement; at; at = at.parentElement) {
      if (/(auto|scroll)/.test(getComputedStyle(at).overflowY)) {
        return at;
      }
    }

    return document.documentElement;
  };

  const measure = () => {
    if (!scroller || !host) {
      return;
    }
    offset = host.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
    view = { top: Math.max(0, scroller.scrollTop - offset), height: scroller.clientHeight };
  };

  onMount(() => {
    scroller = host ? scrollParentOf(host) : null;
    measure();
    scroller?.addEventListener('scroll', measure, { passive: true });
    const sizing = new ResizeObserver(measure);
    scroller && sizing.observe(scroller);

    return () => {
      scroller?.removeEventListener('scroll', measure);
      sizing.disconnect();
    };
  });

  $effect(() => {
    const wanted = [...selected][0];
    if (!wanted) {
      return;
    }
    untrack(() => {
      const at = entries.findIndex((entry) => entry.id === wanted);
      if (!windowed || !scroller || at < 0 || (at >= range.first + 1 && at < range.last - 1)) {
        return;
      }
      scroller.scrollTop = scrolledTo(at, offset, view.height);
    });
  });

  function onKey(e: KeyboardEvent, { node, path }: Entry) {
    if (node.source && shortcutOf(e, isMac) === Shortcut.Delete) {
      e.preventDefault();
      e.stopPropagation();
      ondelete(node.source, node.instance);
      return;
    }
    const actions: Record<string, () => void> = {
      F2: () => renamable(node) && (renaming = path),
      Enter: () => (node.source ? onopen(node.source) : choose(node)),
      ' ': () => choose(node),
      ArrowRight: () => (open[key(node)] = true),
      ArrowLeft: () => (open[key(node)] = false)
    };
    if (actions[e.key]) {
      e.preventDefault();
      actions[e.key]();
    }
  }

  const addDrag = (e: DragEvent) => e.dataTransfer?.types.includes(ADD_DRAG_TYPE) ?? false;

  const placeOf = (e: DragEvent) => {
    const { top, height } = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return rowPlace((e.clientY - top) / height);
  };

  function onOver(e: DragEvent, node: LayerNode) {
    e.preventDefault();
    if ((addDrag(e) || dragging.source) && node.source) {
      dragging.hint = { id: key(node), place: placeOf(e) };
    }
  }

  function onContext(e: MouseEvent, node: LayerNode) {
    if (!node.source) {
      return;
    }
    e.preventDefault();
    oncontext(node.source, node.instance, { x: e.clientX, y: e.clientY });
  }

  function onDrop(e: DragEvent, node: LayerNode, parentFile: string | null) {
    e.preventDefault();
    dragging.hint = null;
    if (addDrag(e)) {
      const kind = e.dataTransfer?.getData(ADD_DRAG_TYPE) as AddKind;
      if (node.source && kind) {
        onadd(kind, node.source, placeOf(e));
      }
      return;
    }
    const from = dragging.source;
    dragging.source = null;
    if (!from || !node.source) {
      return;
    }
    const row = e.currentTarget as HTMLElement;
    const { top, height } = row.getBoundingClientRect();
    const ratio = (e.clientY - top) / height;
    if (node.component && dragging.component && dragging.name !== node.name && parentFile && parentFile === dragging.parentFile) {
      onusage(parentFile, dragging.name, node.name, ratio < 0.5 ? Place.Before : Place.After);
      return;
    }
    onmove(from, node.source, ratio < EDGE_BAND ? Place.Before : ratio > 1 - EDGE_BAND ? Place.After : Place.Inside);
  }
</script>

<div class="rows" bind:this={host}>
{#if range.first > 0}<div class="gap" style={`height:${range.first * ROW_PX}px`} aria-hidden="true"></div>{/if}
{#each shown as entry (entry.path)}
  {@const node = entry.node}
  {@const id = entry.id}
  {@const depth = entry.depth}
  {@const parentFile = entry.parentFile}
  <div
    class="row tree-row"
    class:picked={selected.has(id)}
    class:lit={lit === id}
    class:dim={hidden.has(id)}
    class:drop-before={dragging.hint?.id === id && dragging.hint.place === AddPlace.Before}
    class:drop-after={dragging.hint?.id === id && dragging.hint.place === AddPlace.After}
    class:drop-child={dragging.hint?.id === id && dragging.hint.place === AddPlace.Child}
    role="treeitem"
    aria-selected={selected.has(id)}
    aria-expanded={node.children.length ? Boolean(open[id]) : undefined}
    tabindex="0"
    draggable={visual(node)}
    style={`padding-left:${8 + depth * INDENT_PX}px`}
    data-layer={id}
    onclick={(e) => choose(node, e)}
    ondblclick={() => (renamable(node) ? (renaming = entry.path) : node.component && onfocus(node))}
    onkeydown={(e) => onKey(e, entry)}
    onpointerenter={() => onhover(visual(node) ? node.source : null, node.instance)}
    onpointerleave={() => onhover(null, 0)}
    ondragstart={() => Object.assign(dragging, { source: node.source, name: node.name, component: node.component, parentFile })}
    ondragend={() => Object.assign(dragging, { source: null, hint: null })}
    ondragover={(e) => onOver(e, node)}
    ondragleave={(e) => !(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null) && dragging.hint?.id === id && (dragging.hint = null)}
    oncontextmenu={(e) => onContext(e, node)}
    ondrop={(e) => onDrop(e, node, parentFile)}
  >
    {#if node.children.length}
      <button type="button" class="twist tree-twist" class:open={open[id]} aria-label={open[id] ? 'Collapse' : 'Expand'} onclick={(e) => (e.stopPropagation(), (open[id] = !open[id]))}><ChevronRight size={12} /></button>
    {:else}
      <span class="twist tree-twist"></span>
    {/if}
    <svg class="type tree-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="0.833" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{@html ICON_SVG[iconOf(node)]}</svg>
    {#if renaming === entry.path}
      <input use:focusSelected class="name tree-name rename" value={node.name} aria-label="Layer name" data-testid="frame-rename" onclick={(e) => e.stopPropagation()} ondblclick={(e) => e.stopPropagation()} onblur={(e) => finishRename(e, node)} onkeydown={onRenameKey} />
    {:else}
    <span class="name tree-name" class:component={node.component}>{node.name}</span>
    {/if}{#if badge && isPicked(node)}<span class="state-badge" data-testid="layer-state-badge">{badge}</span>{/if}
    {#if node.state}<span class="row-state" data-testid="layer-state" data-state={node.state} title={node.note ?? ''}>{STATE_LABEL[node.state]}</span>{/if}
    {#if node.retryId}<button class="row-retry" type="button" data-testid="layer-retry" onclick={(e) => (e.stopPropagation(), onretry?.(node.retryId!))}>Retry</button>{/if}
    {#if flagOf(node)}<span class="flag" data-testid="layer-problem" data-severity={flagOf(node)} title="Has a problem" aria-label="Has a problem"></span>{/if}
    {#if hiddenHere(node)}<span class="hidden-here" title="Hidden at this size" aria-label="Hidden at this size" data-hidden-here><EyeOff size={11} /></span>{/if}
    {#if floatingOf(node.position)}<span class={`float ${floatingOf(node.position)}`} data-float={floatingOf(node.position)} title={FLOAT_HINT[floatingOf(node.position)!]} aria-label={FLOAT_HINT[floatingOf(node.position)!]}><svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true">{@html FLOAT_GLYPH[floatingOf(node.position)!]}</svg></span>{/if}
    {#if node.count > 1 && node.source}<span class="count" title={`Rendered ${node.count} times by a loop in ${node.source.file}:${node.source.line} — edits apply to all ${node.count}`}>×{node.count}</span>{:else if !node.source}<span class="count">{node.count}</span>{/if}
    {#if actions(node).visibility && node.source}<span class="toggles" class:active={hidden.has(id) || locked.has(id)}>
      <button type="button" class="t" title={hidden.has(id) ? 'Show (⇧⌘H)' : 'Hide: display none in code (⇧⌘H)'} aria-label={hidden.has(id) ? 'Show' : 'Hide'} onclick={(e) => (e.stopPropagation(), ontoggle('hidden', node.source!))}>{#if hidden.has(id)}<EyeOff size={12} />{:else}<Eye size={12} />{/if}</button>
      <button type="button" class="t" title={locked.has(id) ? 'Unlock (⇧⌘L)' : 'Lock (⇧⌘L)'} aria-label={locked.has(id) ? 'Unlock' : 'Lock'} onclick={(e) => (e.stopPropagation(), ontoggle('locked', node.source!))}>{#if locked.has(id)}<Lock size={12} />{:else}<Unlock size={12} />{/if}</button>
    </span>{/if}
  </div>
{/each}
{#if range.last < entries.length}<div class="gap" style={`height:${(entries.length - range.last) * ROW_PX}px`} aria-hidden="true"></div>{/if}
</div>

<style>
  .row.lit {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .row-state {
    flex: none;
    margin-left: auto;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .row-retry {
    flex: none;
    margin-left: 6px;
    padding: 0 6px;
    border: 0;
    border-radius: var(--ui-radius-sm, 4px);
    background: transparent;
    color: var(--ui-accent);
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .row-state[data-state='failed'] {
    color: var(--ui-danger, #e5484d);
  }

  .hidden-here {
    display: grid;
    place-items: center;
    color: var(--ui-text-3);
  }

  .row.drop-before {
    box-shadow: inset 0 2px 0 var(--ui-accent);
  }

  .row.drop-after {
    box-shadow: inset 0 -2px 0 var(--ui-accent);
  }

  .row.drop-child {
    box-shadow: inset 0 0 0 1px var(--ui-accent);
    background: color-mix(in srgb, var(--ui-accent) 14%, transparent);
  }

  .flag {
    flex: none;
    width: 6px;
    height: 6px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-orange);
  }

  .flag[data-severity='info'] {
    background: var(--ui-accent);
  }

  .flag[data-severity='error'] {
    background: var(--ui-danger, #e5484d);
  }

  .state-badge {
    flex: none;
    padding: 0 4px;
    border-radius: var(--ui-radius-xs);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font-size: 10px;
    line-height: 14px;
  }

  .rename {
    flex: 1;
    min-width: 0;
    font: inherit;
    color: inherit;
    background: var(--ui-bg, #0f0f0f);
    border: 1px solid var(--ui-border, #2c2c2c);
    border-radius: 4px;
    padding: 0 4px;
  }

  .name.component {
    color: var(--ui-accent);
  }

  .toggles {
    display: none;
    gap: 2px;
    margin-left: auto;
  }

  .row:hover .toggles,
  .toggles.active {
    display: flex;
  }

  .t {
    display: grid;
    place-items: center;
    min-width: 20px;
    height: 20px;
    padding: 0 3px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .t:hover {
    background: var(--ui-input-hover);
    color: var(--ui-text);
  }

  .row.dim .name {
    opacity: 0.45;
  }

  .float {
    display: inline-flex;
    flex: none;
    color: var(--ui-accent);
  }

  .float svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.2;
  }

  .float.sticky {
    color: var(--ui-text-3);
  }

  .count {
    margin-left: auto;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }
</style>
