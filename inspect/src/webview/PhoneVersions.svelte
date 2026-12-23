<script lang="ts">
  import { chosenLabel, choiceLine, type Version } from './phone-versions';

  export type Shown = Version & { png: string | null };

  type Props = { versions: Shown[]; seen: number | null; onsee: (at: number) => void; onkeep: () => void; onuse: (at: number) => void };

  let { versions, seen, onsee, onkeep, onuse }: Props = $props();

  const label = $derived(chosenLabel({ count: versions.length, seen }));
  const chosen = $derived(seen ?? 0);
</script>

<section class="versions" data-testid="phone-versions">
  <p class="line">{choiceLine(versions.length)}</p>
  <div class="cards">
    {#each versions as version, at (version.id)}
      <button type="button" class="card" class:seen={seen === at} data-testid="phone-version" aria-label={`See ${version.name}`} onclick={() => onsee(at)}>
        {#if version.png}<img src="data:image/png;base64,{version.png}" alt="" />{/if}
        <span class="name">{version.name}</span>
      </button>
    {/each}
  </div>
  <div class="choose">
    <button type="button" class="keep" data-testid="phone-version-keep" onclick={onkeep}>keep mine</button>
    <button type="button" class="use" data-testid="phone-version-use" onclick={() => onuse(chosen)}>{label}</button>
  </div>
</section>

<style>
  .versions {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .line {
    margin: 0;
    color: var(--ui-text);
    font-size: 16px;
    line-height: 1.4;
  }

  .cards {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 20px;
  }

  .card {
    position: relative;
    display: flex;
    align-items: flex-end;
    min-height: 148px;
    padding: 0;
    overflow: hidden;
    border: 2px solid transparent;
    border-radius: 20px;
    background: #faf7f1;
    font: inherit;
  }

  .card.seen {
    border-color: #2f5bff;
  }

  .card img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top;
  }

  .name {
    position: relative;
    margin: 10px;
    padding: 6px 12px;
    border-radius: 14px;
    background: #3a3a3c;
    color: #fff;
    font-size: 14px;
  }

  .choose {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 20px;
  }

  .keep,
  .use {
    min-height: 48px;
    border: 0;
    border-radius: 24px;
    font: inherit;
    font-size: 17px;
    font-weight: 500;
  }

  .keep {
    background: color-mix(in srgb, var(--ui-text) 14%, var(--ui-bg));
    color: var(--ui-text);
  }

  .use {
    background: #ff5100;
    color: #fff;
  }
</style>
