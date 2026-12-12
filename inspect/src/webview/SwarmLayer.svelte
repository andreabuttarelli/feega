<script lang="ts">
  import { Phase, type Noted } from './swarm-engine';
  import { METER_COLOR, inkOf, moodTitle } from './swarm-look';
  import { METERS } from '../swarm/mood';
  import { Severity } from './swarm-scenario';
  import type { Box, Cursor } from './swarm-run.svelte';
  import type { LiveNote, Trail } from './swarm-live.svelte';
  import { SWARM_ZOOM } from './swarm-camera';
  import { Size } from './sizes';

  type Props = { cursors: Cursor[]; notes: (Noted | LiveNote)[]; trails?: Trail[]; boxOf: (route: string, size: Size) => Box | null; onfocus?: (id: string) => void };

  const BUBBLE_SCALE = 0.72 / SWARM_ZOOM;

  let { cursors, notes, trails = [], boxOf, onfocus = () => undefined }: Props = $props();

  const pathOf = (trail: Trail) => `M ${trail.points.map((p) => `${p.x} ${p.y}`).join(' L ')}`;

  const livePlaced = (note: Noted | LiveNote): LiveNote | null => ('bubble' in note ? note : null);

  const edgeOf = (note: LiveNote) => ({ x: Math.min(Math.max(note.anchor.x, note.bubble.x), note.bubble.x + note.bubble.width), y: Math.min(Math.max(note.anchor.y, note.bubble.y), note.bubble.y + note.bubble.height) });

  const placed = (note: Noted) => {
    const box = boxOf(note.route, note.size);

    return box ? { x: box.x + note.at.x * box.width, y: box.y + note.at.y * box.height } : null;
  };
</script>

<div class="swarm" data-testid="swarm-layer">
  {#each trails as trail (trail.id)}
    <svg class="link trail" class:landed={trail.landed} width="1" height="1" aria-hidden="true" data-testid="swarm-trail"><path d={pathOf(trail)} fill="none" stroke={trail.color} stroke-linecap="round" stroke-linejoin="round" style="stroke-width:calc(4px / var(--zoom))" /></svg>
  {/each}
  {#each notes as note (note.id)}
    {@const live = livePlaced(note)}
    {@const at = live ? live.bubble : placed(note)}
    {#if live}
      <svg class="link" width="1" height="1" aria-hidden="true"><line x1={live.anchor.x} y1={live.anchor.y} x2={edgeOf(live).x} y2={edgeOf(live).y} stroke={note.persona.color} style="stroke-width:calc(2.5px / var(--zoom))" stroke-linecap="round" /></svg>
      <div class="note live" class:blocker={note.severity === Severity.Blocker} style={`transform:translate(${live.bubble.x}px,${live.bubble.y}px) scale(${BUBBLE_SCALE});--tone:${note.persona.color};--heat:${Math.round(live.heat * 40)}%`} data-testid="swarm-note">
        <span class="avatar" style={`background:${note.persona.color};color:${inkOf(note.persona.color)}`}>{note.persona.initial}</span>
        <span class="text">{note.note}</span>
      </div>
    {:else if at}
      <div class="note" class:blocker={note.severity === Severity.Blocker} style={`transform:translate(${at.x}px,${at.y}px) scale(calc(0.72 / var(--zoom)));--tone:${note.persona.color}`} data-testid="swarm-note">
        <span class="avatar" style={`background:${note.persona.color};color:${inkOf(note.persona.color)}`}>{note.persona.initial}</span>
        <span class="text">{note.note}</span>
      </div>
    {/if}
  {/each}
  {#each cursors as cursor (cursor.persona.id)}
    <div class="cursor" class:resting={cursor.phase === Phase.Done} style={`transform:translate(${cursor.point.x}px,${cursor.point.y}px) scale(calc(0.85 / var(--zoom)));--tone:${cursor.persona.color}`} data-testid="swarm-cursor" data-persona={cursor.persona.id}>
      <svg class="arrow" width="22" height="26" viewBox="0 0 22 26" aria-hidden="true"><path d="M2 2 L2 21 L7.2 16.4 L10.6 24 L14.2 22.4 L10.8 14.9 L17.6 14.6 Z" fill={cursor.persona.color} stroke="#fff" stroke-width="1.6" stroke-linejoin="round" /></svg>
      <button type="button" class="tag" data-testid="swarm-tag" title={cursor.mood ? moodTitle(cursor.mood) : undefined} onclick={() => onfocus(cursor.persona.id)}><span class="avatar" style={`background:${cursor.persona.color};color:${inkOf(cursor.persona.color)}`}>{cursor.persona.initial}</span>{cursor.persona.name}{#if cursor.crumbs && cursor.crumbs.length > 1}<span class="crumbs" data-testid="swarm-crumbs">{cursor.crumbs.join(' › ')}</span>{/if}{#if cursor.mood}<span class="meters" data-testid="swarm-meters">{#each METERS as meter (meter)}<i style={`height:${Math.max(2, Math.round((cursor.mood[meter] / 100) * 14))}px;background:${METER_COLOR[meter]}`} data-meter={meter}></i>{/each}</span>{/if}</button>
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

  .link {
    position: absolute;
    top: 0;
    left: 0;
    overflow: visible;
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
    pointer-events: auto;
    cursor: pointer;
    border: 0;
    font: inherit;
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

  .trail {
    opacity: 0.95;
  }

  .trail.landed {
    animation: fade 3.2s ease-out forwards;
  }

  .crumbs {
    font-size: 10px;
    font-weight: 500;
    opacity: 0.85;
    max-width: 260px;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  @keyframes fade {
    to {
      opacity: 0.18;
    }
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

  .note.live {
    margin: 0;
    background: color-mix(in srgb, #ff4d4d var(--heat, 0%), #fff);
  }

  .meters {
    display: inline-flex;
    align-items: flex-end;
    gap: 2px;
    height: 14px;
    margin-left: 2px;
  }

  .meters i {
    display: block;
    width: 3px;
    border-radius: 1px;
    box-shadow: 0 0 0 1px #fff8;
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
