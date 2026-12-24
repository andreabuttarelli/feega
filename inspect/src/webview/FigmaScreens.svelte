<script lang="ts">
  import { ScreenMode } from '@feega/figma-components/page-plan';
  import { EditOp, type PickEdit, type ScreenRow, type ScreenShot } from '../host/figma-view';
  import Segmented from './Segmented.svelte';
  import { sketch } from './sketch';
  import { MODE_OPTIONS, clashLine, screensTitle } from './figma-screens-copy';

  type Props = { screens: ScreenRow[]; onpick: (id: string, edit: PickEdit) => void };

  let { screens, onpick }: Props = $props();

  const FULL_SHARE = 1;

  const FOLD: Record<string, number> = { desktop: 900, tablet: 1024, phone: 844 };

  const staged = (shot: ScreenShot) => `<div style="width:${shot.width}px;max-height:${FOLD[shot.size] ?? 900}px;overflow:hidden">${shot.html}</div>`;

  const commit = (row: ScreenRow, text: string) => text.trim() !== row.route && onpick(row.id, { op: EditOp.Route, id: row.id, route: text });
</script>

<h3 class="group" data-testid="figma-screens-title">{screensTitle(screens.length)}</h3>

<div class="screens" data-testid="figma-screens">
  {#each screens as row (row.id)}
    <section class="screen" class:off={row.mode === ScreenMode.Skip} data-row={row.id} data-testid="figma-screen" data-mode={row.mode}>
      <div class="shots">
        {#each row.previews as shot, at (`${shot.size}${at}`)}
          <figure class="shot" data-size={shot.size} data-testid="figma-screen-shot">
            <span class="sketch" use:sketch={{ css: shot.css, html: staged(shot), share: FULL_SHARE }}></span>
            <figcaption>{shot.size} {shot.width}</figcaption>
          </figure>
        {/each}
      </div>
      <div class="meta">
        <span class="name">{row.name}</span>
        <Segmented label={`${row.name}: import as`} options={MODE_OPTIONS} bind:value={() => row.mode, (mode) => onpick(row.id, { op: EditOp.Screen, id: row.id, mode })} />
        {#if row.mode === ScreenMode.Page}
          <label class="route">
            <span>Route</span>
            <input type="text" spellcheck="false" aria-label={`${row.name} route`} data-testid="figma-screen-route" value={row.route} onchange={(e) => commit(row, e.currentTarget.value)} />
          </label>
          {#if row.clash}<p class="clash" data-testid="figma-screen-clash">{clashLine(row.route, row.saved)}</p>{:else if row.why}<p class="muted" data-testid="figma-screen-why">{row.why}</p>{/if}
        {/if}
        {#each row.warnings as warning, at (`${at}${warning}`)}<p class="muted">{warning}</p>{/each}
      </div>
    </section>
  {/each}
</div>

<style>
  .group {
    margin: var(--ui-space-3) 0 var(--ui-space-3);
    font-size: var(--ui-text-md, 14px);
    font-weight: 600;
  }

  .screens {
    --ground-dark: #17181b;
    --ground-light: #eceef1;
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-4);
    margin-bottom: var(--ui-space-5);
  }

  .screen {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 280px;
    gap: var(--ui-space-4);
    padding: var(--ui-space-3);
    border-radius: var(--ui-radius-md, 10px);
    background: var(--ui-input);
    animation: arrive 360ms cubic-bezier(0.16, 1, 0.3, 1) both;
  }

  @keyframes arrive {
    from {
      opacity: 0;
      transform: translateY(10px) scale(0.98);
    }
  }

  @media (max-width: 860px) {
    .screen {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .screen.off .shots {
    opacity: 0.45;
  }

  .shots {
    display: flex;
    gap: var(--ui-space-3);
    min-width: 0;
  }

  .shot {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
    margin: 0;
  }

  .shot[data-size='desktop'] {
    flex: 3;
  }

  .shot:not([data-size='desktop']) {
    flex: 1;
  }

  .sketch {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 340px;
    overflow: hidden;
    border-radius: var(--ui-radius-sm);
    background: var(--ground-dark);
    pointer-events: none;
  }

  .sketch[data-ground='light'] {
    background: var(--ground-light);
  }

  figcaption {
    padding: 0 var(--ui-space-1);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .meta {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-3);
    min-width: 0;
    padding: var(--ui-space-1);
  }

  .name {
    overflow: hidden;
    font-size: var(--ui-text-md, 14px);
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .route {
    display: flex;
    flex-direction: column;
    gap: 4px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .route input {
    height: 32px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-panel);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
  }

  .clash {
    margin: 0;
    color: #f97316;
    font-size: var(--ui-text-xs);
    line-height: 1.45;
  }

  .muted {
    margin: 0;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    line-height: 1.45;
  }
</style>
