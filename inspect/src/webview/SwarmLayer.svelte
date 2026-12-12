<script lang="ts">
  import { Phase, type Noted } from './swarm-engine';
  import { inkOf } from './swarm-look';
  import { Severity } from './swarm-scenario';
  import type { Box, Cursor } from './swarm-run.svelte';
  import { Size } from './sizes';

  type Props = { cursors: Cursor[]; notes: Noted[]; boxOf: (route: string, size: Size) => Box | null };

  let { cursors, notes, boxOf }: Props = $props();

  const placed = (note: Noted) => {
    const box = boxOf(note.route, note.size);

    return box ? { x: box.x + note.at.x * box.width, y: box.y + note.at.y * box.height } : null;
  };
</script>

<div class="swarm" data-testid="swarm-layer">
  {#each notes as note (note.id)}
    {@const at = placed(note)}
    {#if at}
      <div class="note" class:blocker={note.severity === Severity.Blocker} style={`transform:translate(${at.x}px,${at.y}px) scale(calc(0.72 / var(--zoom)));--tone:${note.persona.color}`} data-testid="swarm-note">
        <span class="avatar" style={`background:${note.persona.color};color:${inkOf(note.persona.color)}`}>{note.persona.initial}</span>
        <span class="text">{note.note}</span>
      </div>
    {/if}
  {/each}
  {#each cursors as cursor (cursor.persona.id)}
    <div class="cursor" class:resting={cursor.phase === Phase.Done} style={`transform:translate(${cursor.point.x}px,${cursor.point.y}px) scale(calc(0.85 / var(--zoom)));--tone:${cursor.persona.color}`} data-testid="swarm-cursor" data-persona={cursor.persona.id}>
      <svg class="arrow" width="22" height="26" viewBox="0 0 22 26" aria-hidden="true"><path d="M2 2 L2 21 L7.2 16.4 L10.6 24 L14.2 22.4 L10.8 14.9 L17.6 14.6 Z" fill={cursor.persona.color} stroke="#fff" stroke-width="1.6" stroke-linejoin="round" /></svg>
      <span class="tag"><span class="avatar" style={`background:${cursor.persona.color};color:${inkOf(cursor.persona.color)}`}>{cursor.persona.initial}</span>{cursor.persona.name}</span>
    </div>
  {/each}
</div>

<style>
  .swarm {
    position: absolute;
    top: 0;
    left: 0;
    width: 0;
    height: 0;
    overflow: visible;
    pointer-events: none;
    z-index: 30;
  }

  .cursor,
  .note {
    position: absolute;
    top: 0;
    left: 0;
    transform-origin: 0 0;
  }

  .cursor .arrow {
    display: block;
    filter: drop-shadow(0 2px 4px #0006);
  }

  .tag {
    position: absolute;
    top: 22px;
    left: 14px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 10px 3px 3px;
    border-radius: 999px;
    background: var(--tone);
    color: #fff;
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
    box-shadow: 0 4px 14px #0005;
  }

  .avatar {
    display: inline-grid;
    place-items: center;
    flex: none;
    width: 20px;
    height: 20px;
    border: 1.5px solid #fff;
    border-radius: 50%;
    font-size: 11px;
    font-weight: 700;
    line-height: 1;
  }

  .note {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    width: 230px;
    margin: -12px 0 0 -12px;
    padding: 9px 12px 10px 9px;
    border: 1.5px solid var(--tone);
    border-radius: 14px 14px 14px 3px;
    background: #fff;
    color: #1a1f33;
    font-size: 13px;
    line-height: 1.35;
    box-shadow: 0 10px 28px #0007;
    animation: pop 0.45s cubic-bezier(0.16, 1, 0.3, 1) both;
  }

  .note.blocker {
    border-width: 2.5px;
  }

  .note .avatar {
    margin-top: 1px;
    border-color: transparent;
  }

  @keyframes pop {
    from {
      opacity: 0;
      margin-top: 4px;
    }
    to {
      opacity: 1;
    }
  }
</style>
