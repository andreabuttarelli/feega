<script lang="ts">
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import PersonaAvatar from '../PersonaAvatar.svelte';
  import { Idle } from '../avatar-motion';

  type Props = { agent: string; project: string; color?: string; idle?: Idle; details?: boolean; ondetails?: () => void; onmenu?: (event: MouseEvent) => void; menuId?: string };

  let { agent, project, color, idle = Idle.Off, details = false, ondetails, onmenu, menuId }: Props = $props();
</script>

<div class="who">
  <span class="face" role="presentation" oncontextmenu={onmenu} data-testid={menuId}>
    {#if agent}<PersonaAvatar seed={agent} {color} label={agent} size={22} {idle} />{/if}
    <b>{agent}</b>
  </span>
  <span class="project">{project}</span>
  {#if details}
    <button type="button" data-testid="swipe-details" onclick={ondetails}>Details<ChevronRight size={13} /></button>
  {/if}
</div>

<style>
  .who {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    min-height: 28px;
    color: #fff;
    font-size: 13px;
  }

  .face {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 7px;
  }

  b {
    font-weight: 600;
  }

  .project {
    min-width: 0;
    margin-right: auto;
    overflow: hidden;
    color: #a6a6a6;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  button {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 3px;
    height: 28px;
    padding: 0 10px 0 12px;
    border: 0;
    border-radius: 999px;
    background: rgb(8 8 8 / 0.55);
    color: #fff;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
</style>
