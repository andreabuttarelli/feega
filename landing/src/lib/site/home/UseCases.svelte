<script lang="ts">
  import { USE_CASES, tabAfterKey } from './use-cases';

  let active = $state(0);
  let tabs: HTMLButtonElement[] = [];
  let track: HTMLDivElement;
  let pill = $state({ left: 0, width: 0 });

  function measure() {
    const tab = tabs[active];
    if (!tab) {
      return;
    }

    pill = { left: tab.offsetLeft, width: tab.offsetWidth };
  }

  $effect(() => {
    const watcher = new ResizeObserver(measure);
    tabs.forEach((tab) => watcher.observe(tab));
    document.fonts?.ready.then(measure);
    return () => watcher.disconnect();
  });

  $effect(() => {
    const tab = tabs[active];
    if (!tab) {
      return;
    }

    measure();
    const centred = tab.offsetLeft - (track.clientWidth - tab.offsetWidth) / 2;
    track.scrollTo({ left: centred, behavior: 'auto' });
  });

  function onKey(event: KeyboardEvent) {
    const next = tabAfterKey(active, event.key, USE_CASES.length);
    if (next === active) {
      return;
    }

    event.preventDefault();
    active = next;
    tabs[next]?.focus();
  }
</script>

<div class="use-cases">
  <div class="stage">
    {#each USE_CASES as shot, i (shot.id)}
      <div class="panel" class:on={i === active} id="use-case-{shot.id}" role="tabpanel" aria-labelledby="use-case-tab-{shot.id}" aria-hidden={i !== active}>
        <img
          src={shot.src}
          alt={shot.alt}
          width="2560"
          height="1680"
          loading={i === 0 ? 'eager' : 'lazy'}
          fetchpriority={i === 0 ? 'high' : 'auto'}
          decoding="async"
        />
      </div>
    {/each}
  </div>

  <div class="dock">
  <div class="tabs" role="tablist" aria-label="what feega does" bind:this={track}>
    <span class="pill" aria-hidden="true" style="left: {pill.left}px; width: {pill.width}px"></span>
    {#each USE_CASES as shot, i (shot.id)}
      <button
        bind:this={tabs[i]}
        type="button"
        role="tab"
        id="use-case-tab-{shot.id}"
        aria-controls="use-case-{shot.id}"
        aria-selected={i === active}
        tabindex={i === active ? 0 : -1}
        onclick={() => (active = i)}
        onkeydown={onKey}
      >
        {shot.label}
      </button>
    {/each}
  </div>
  </div>
</div>

<style>
  .use-cases {
    width: 100%;
    max-width: var(--site-max);
  }

  .stage {
    position: relative;
    aspect-ratio: 1280 / 840;
    background: #0d0d0d;
    border-radius: 20px;
    overflow: hidden;
  }

  .panel {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
    opacity: 0;
    transition: opacity 200ms ease;
  }

  .panel.on {
    opacity: 1;
  }

  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .dock {
    display: flex;
    justify-content: center;
    margin-top: var(--sx-s5, 24px);
  }

  .tabs {
    position: relative;
    display: flex;
    gap: var(--sx-s1, 4px);
    max-width: 100%;
    padding: var(--sx-s1, 4px);
    border-radius: 9999px;
    background: rgb(0 0 0 / 0.6);
    backdrop-filter: blur(12px);
    overflow-x: auto;
    scrollbar-width: none;
  }

  .tabs::-webkit-scrollbar {
    display: none;
  }

  .pill {
    position: absolute;
    top: var(--sx-s1, 4px);
    bottom: var(--sx-s1, 4px);
    border-radius: 9999px;
    background: #fff;
    transition: left 280ms cubic-bezier(0.22, 1, 0.36, 1), width 280ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  button {
    position: relative;
    flex: none;
    min-height: 48px;
    padding: 0 var(--sx-s5, 24px);
    border: 0;
    border-radius: 9999px;
    background: transparent;
    color: var(--sx-ink-2, #b4b1ab);
    font: inherit;
    font-size: 17px;
    white-space: nowrap;
    cursor: pointer;
    transition: color 200ms;
  }

  button:hover {
    color: #fff;
  }

  button[aria-selected='true'],
  button[aria-selected='true']:hover {
    color: #000;
  }

  @media (prefers-reduced-motion: reduce) {
    .panel,
    .pill,
    button {
      transition: none;
    }
  }
</style>
