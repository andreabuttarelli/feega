<script lang="ts">
  import { USE_CASES, tabAfterKey } from './use-cases';

  let active = $state(0);
  let tabs: HTMLButtonElement[] = [];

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

  <div class="tabs" role="tablist" aria-label="what feega does">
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

<style>
  .use-cases {
    width: 100%;
    max-width: var(--site-max);
    margin: 36px auto 0;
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

  .tabs {
    display: flex;
    gap: var(--sx-s2, 8px);
    justify-content: center;
    margin-top: 20px;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .tabs::-webkit-scrollbar {
    display: none;
  }

  button {
    flex: none;
    min-height: 40px;
    padding: 0 var(--sx-s4, 16px);
    border: 1px solid var(--sx-line, #2a2a2a);
    border-radius: 20px;
    background: transparent;
    color: var(--sx-ink-2, #b4b1ab);
    font: inherit;
    font-size: var(--sx-fs-small, 15px);
    white-space: nowrap;
    cursor: pointer;
    transition: background 120ms, color 120ms, border-color 120ms;
  }

  button:hover {
    background: var(--sx-hover, rgb(255 255 255 / 0.07));
    color: #fff;
  }

  button[aria-selected='true'] {
    border-color: transparent;
    background: var(--sx-pill, rgb(255 255 255 / 0.1));
    color: #fff;
  }

  @media (max-width: 809.98px) {
    .tabs {
      justify-content: flex-start;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .panel,
    button {
      transition: none;
    }
  }
</style>
