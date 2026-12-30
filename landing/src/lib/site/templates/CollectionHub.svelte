<script lang="ts">
  import { COLLECTIONS } from '../../../../../packages/library/src/collections';
  import { proPreviewUrl } from '../../../../../packages/library/src/live-preview';
  import { lower } from '../lower';
  import { AUTHOR } from '../alternatives';
  import CtaBlock from '../alternatives/CtaBlock.svelte';
  import { DOWNLOAD_PATH } from '../links';
  import TemplatesHero from './TemplatesHero.svelte';
  import TemplatesLayout from './TemplatesLayout.svelte';
  import { CATEGORY_COPY, COLLECTION_COPY } from './copy';
  import { collectionJsonLd } from './jsonld';
  import { TEMPLATES } from './library';
  import { collectionMeta } from './meta';
  import { TEMPLATES_HEADING } from '.';
  import { COLLECTION_HUBS, TEMPLATES_PATH, collectionPath, shotPath, templateHref, type HubCollection } from './paths';
  import { Category, Theme } from './template';

  const CATEGORY_ORDER: readonly Category[] = [Category.Page, Category.Section, Category.Component, Category.App];

  let { collection }: { collection: HubCollection } = $props();

  const copy = $derived(COLLECTION_COPY[collection]);
  const meta = $derived(collectionMeta(collection));
  const items = $derived(TEMPLATES.filter((t) => t.collection === collection));
  const groups = $derived(CATEGORY_ORDER.map((category) => ({ category, items: items.filter((t) => t.category === category) })).filter((g) => g.items.length > 0));
  const others = $derived(COLLECTION_HUBS.filter((c) => c !== collection));
  const nameOf = (id: string) => TEMPLATES.find((t) => t.id === id)?.name ?? id;
</script>

<svelte:head>
  <title>{meta.title}</title>
  <meta name="description" content={meta.description} />
  <meta property="og:title" content={meta.title} />
  <meta property="og:description" content={meta.description} />
  {@html collectionJsonLd(
    { name: copy.heading, description: meta.description, path: collectionPath(collection) },
    items.map((t) => ({ name: t.name, path: templateHref(t) }))
  )}
</svelte:head>

<TemplatesLayout>
  <TemplatesHero>
    <p class="crumbs"><a href={TEMPLATES_PATH}>{lower(TEMPLATES_HEADING)}</a> <span>/</span> <span>{lower(copy.label)}</span></p>
    <h1>{lower(copy.heading)}</h1>
    <p class="fine">By {AUTHOR.name}, {AUTHOR.role} · Included in Feega Cloud</p>
    <p class="intro lede">{copy.lead}</p>
  </TemplatesHero>

  <div class="body">
    {#each copy.paragraphs as paragraph (paragraph)}<p>{paragraph}</p>{/each}
  </div>

  {#each groups as group (group.category)}
    <section>
      <h2>{lower(CATEGORY_COPY[group.category].label)}</h2>
      <ul class="items">
        {#each group.items as t (t.id)}
          <li id={t.id}>
            <a class="shot" href={proPreviewUrl(t.id)} target="_blank" rel="noopener">
              <img src={shotPath(t.id, Theme.Dark)} alt="{t.name} preview, dark theme" width="640" height="400" loading="lazy" decoding="async" />
            </a>
            <div class="text">
              <h3>{lower(t.name)}</h3>
              <p>{t.description}</p>
              {#if t.parts.length > 0}
                <p class="fine">
                  Made of:
                  {#each t.parts as part, i (part)}{#if i > 0}{', '}{/if}<a href="#{part}">{nameOf(part)}</a>{/each}.
                </p>
              {/if}
              <p class="meta-row">
                {#each t.tags as tag (tag)}<span class="tag">{tag}</span>{/each}
              </p>
              <p class="fine"><a href={proPreviewUrl(t.id)} target="_blank" rel="noopener">open the live preview</a></p>
            </div>
          </li>
        {/each}
      </ul>
    </section>
  {/each}

  <section>
    <h2>{lower('More templates')}</h2>
    <p class="hubs">
      {#each others as c (c)}<a href={collectionPath(c)}>{lower(COLLECTIONS[c].label)} →</a>{/each}
      <a href={TEMPLATES_PATH}>{lower('All templates')} →</a>
    </p>
  </section>

  <CtaBlock item={{ text: 'Feega Cloud includes the Cloud templates. Insert one from the editor and it becomes code in your project, ready to edit.', label: 'get Feega, it is free', href: DOWNLOAD_PATH }} />
</TemplatesLayout>

<style>
  .items {
    display: grid;
    gap: 40px;
    margin: 24px 0 0;
    padding: 0;
    list-style: none;
  }

  .items li {
    display: grid;
    gap: 16px;
    scroll-margin-top: 96px;
  }

  .shot img {
    display: block;
    width: 100%;
    height: auto;
    border-radius: 10px;
  }

  h3 {
    margin: 0 0 8px;
    font-size: 28px;
    letter-spacing: -0.04em;
    font-weight: 400;
  }

  .text p {
    margin: 8px 0 0;
  }

  @media (min-width: 810px) {
    .items li {
      grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
      align-items: start;
      gap: 32px;
    }
  }
</style>
