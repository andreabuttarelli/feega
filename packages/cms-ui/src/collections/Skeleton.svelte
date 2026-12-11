<script lang="ts">
  import { SkeletonShape } from './skeleton';

  type Props = { shape: SkeletonShape };

  let { shape }: Props = $props();

  const FIELDS = [0, 1, 2, 3];
  const LINES = [100, 94, 97, 62];
  const ROWS = [0, 1, 2, 3, 4, 5, 6, 7];
</script>

{#if shape === SkeletonShape.Editor}
  <div class="page" data-testid="entry-skeleton" role="status" aria-label="Opening the entry">
    <span class="bar title"></span>
    <div class="fields">
      {#each FIELDS as at (at)}
        <div class="field"><span class="bar label"></span><span class="bar input"></span></div>
      {/each}
    </div>
    <div class="body">
      {#each LINES as width, at (at)}<span class="bar line" style:width="{width}%"></span>{/each}
    </div>
  </div>
{:else}
  <ul class="rows" data-testid="rows-skeleton" role="status" aria-label="Loading entries">
    {#each ROWS as at (at)}
      <li><span class="bar name"></span><span class="bar slug"></span><span class="bar date"></span></li>
    {/each}
  </ul>
{/if}

<style>
  .page {
    box-sizing: border-box;
    width: 100%;
    max-width: 760px;
    margin: 0 auto;
    padding: 32px 28px 80px 48px;
  }

  .fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px 16px;
    margin: 18px 0 28px;
    padding-bottom: 24px;
    border-bottom: 1px solid var(--ui-divider);
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .rows {
    box-sizing: border-box;
    width: 100%;
    margin: 0;
    padding: 4px 16px 40px;
    list-style: none;
  }

  .rows li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 180px) 84px;
    align-items: center;
    gap: 12px;
    padding: 14px 8px;
    border-bottom: 1px solid var(--ui-divider);
  }

  .bar {
    display: block;
    height: 12px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input-hover);
    animation: pulse 1.4s ease-in-out infinite;
  }

  .title {
    width: 46%;
    height: 28px;
  }

  .label {
    width: 30%;
    height: 10px;
  }

  .input {
    height: 28px;
    border-radius: var(--ui-radius-md);
  }

  .line {
    height: 12px;
  }

  .name {
    width: 70%;
  }

  .slug {
    width: 60%;
  }

  .date {
    width: 100%;
  }

  @keyframes pulse {
    50% {
      opacity: 0.45;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .bar {
      animation: none;
    }
  }
</style>
