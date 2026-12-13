<script lang="ts">
  import type { Component } from 'svelte';
  import CentredMock from './mock/CentredMock.svelte';
  import ColumnsMock from './mock/ColumnsMock.svelte';
  import CopyMock from './mock/CopyMock.svelte';
  import GradientMock from './mock/GradientMock.svelte';
  import NestedMock from './mock/NestedMock.svelte';
  import SprawlMock from './mock/SprawlMock.svelte';
  import { SLOP_FAMILIES, type FamilyId } from './index';

  const MOCKS: Readonly<Record<FamilyId, Component>> = {
    copy: CopyMock,
    gradient: GradientMock,
    columns: ColumnsMock,
    centred: CentredMock,
    nested: NestedMock,
    sprawl: SprawlMock
  };
</script>

<ul class="cards">
  {#each SLOP_FAMILIES as family (family.id)}
    {@const Mock = MOCKS[family.id]}
    <li class="card" data-family={family.id}>
      <h3>{family.title}</h3>
      <figure class="visual">
        <div class="box" aria-hidden="true"><Mock /></div>
        <figcaption class="sr">{family.alt}</figcaption>
      </figure>
      <p class="text">{family.text}</p>
    </li>
  {/each}
</ul>

<style>
  .cards {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-auto-rows: 1fr;
    gap: 16px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .card {
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: 24px;
    box-sizing: border-box;
    border: 1px solid var(--site-line);
    border-radius: 16px;
    background: #0b0b0b;
  }

  h3 {
    margin: 0;
    overflow: hidden;
    font-size: 18px;
    line-height: 22px;
    letter-spacing: -0.03em;
    font-weight: 400;
    text-align: center;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .visual {
    margin: 20px 0;
  }

  .box {
    display: grid;
    place-items: center;
    height: 220px;
    border-radius: 12px;
    background: radial-gradient(circle at 50% 45%, #1c1c1c 0%, #0d0d0d 70%);
    overflow: hidden;
  }

  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    padding: 0;
    overflow: hidden;
    white-space: nowrap;
    clip-path: inset(50%);
  }

  .text {
    margin: 0;
    text-align: center;
    opacity: 0.7;
  }

  @media (min-width: 700px) {
    .cards {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (min-width: 1100px) {
    .cards {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
</style>
