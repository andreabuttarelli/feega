<script lang="ts">
  import type { ScreenShot } from '../host/figma-view';
  import { sketch } from './sketch';

  type Made = { name: string; previews: ScreenShot[]; where: string };

  let { made }: { made: Made[] } = $props();

  const FULL_SHARE = 1;

  const FOLD = 900;

  const staged = (shot: ScreenShot) => `<div style="width:${shot.width}px;max-height:${FOLD}px;overflow:hidden">${shot.html}</div>`;
</script>

<div class="made" data-testid="figma-screens-arrived">
  {#each made as one (one.name + one.where)}
    <section class="one" data-testid="figma-screen-made">
      <div class="shots">
        {#each one.previews as shot (shot.size)}
          <figure class="shot" data-size={shot.size}>
            <span class="sketch" use:sketch={{ css: shot.css, html: staged(shot), share: FULL_SHARE }}></span>
          </figure>
        {/each}
      </div>
      <p class="name">{one.name}<span>{one.where}</span></p>
    </section>
  {/each}
</div>

<style>
  .made {
    --ground-dark: #17181b;
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-4);
    margin-bottom: var(--ui-space-5);
  }

  .one {
    padding: var(--ui-space-3);
    border-radius: var(--ui-radius-md, 10px);
    background: var(--ui-input);
  }

  .shots {
    display: flex;
    gap: var(--ui-space-3);
    min-width: 0;
  }

  .shot {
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
    height: 380px;
    overflow: hidden;
    border-radius: var(--ui-radius-sm);
    background: var(--ground-dark);
    pointer-events: none;
  }

  .name {
    display: flex;
    gap: var(--ui-space-2);
    margin: var(--ui-space-3) var(--ui-space-1) 0;
    font-size: var(--ui-text-md, 14px);
    font-weight: 600;
  }

  .name span {
    color: var(--ui-text-2);
    font-weight: 400;
  }
</style>
