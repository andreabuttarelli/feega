<script lang="ts">
  import { APPS_HEADING, APPS_LEAD, BRING_HEADING, BRING_IN, BRING_LEAD, CONNECTORS, CONNECTORS_CTA, CONNECTORS_FAQ, CONNECTORS_HERO, CONNECTORS_META, CONNECTORS_FLOAT_LABEL, CONNECTOR_FLOATERS, CONNECTOR_TOOLS, SETUP_HEADING, SETUP_STEPS, WHERE, WHERE_HEADING } from '$lib/site/connectors';
  import { PixelIcon } from '$lib/site/alternatives/pixel';
  import { Scene } from '$lib/site/home/dither';
  import { docsHref } from '$lib/site/surface/surface';
  import LogoCard from '$lib/site/surface/LogoCard.svelte';
  import Section from '$lib/site/surface/Section.svelte';
  import FloatField from '$lib/site/surface/FloatField.svelte';
  import Steps from '$lib/site/surface/Steps.svelte';
  import SurfaceShell from '$lib/site/surface/SurfaceShell.svelte';

  const STEP_ICONS = [PixelIcon.Grid, PixelIcon.Plugin, PixelIcon.Star, PixelIcon.Editing];
  const APP_SCENES = [Scene.Windows, Scene.Dusk, Scene.Tiles, Scene.Rain, Scene.Skyline, Scene.Forge, Scene.Rings];
  const INSTALL = 'npx feega';
</script>

<SurfaceShell meta={CONNECTORS_META} hero={CONNECTORS_HERO} faq={CONNECTORS_FAQ} cta={CONNECTORS_CTA} command={INSTALL} place="connectors">
  {#snippet top()}
    <FloatField items={CONNECTOR_FLOATERS} scene={Scene.Rings} label={CONNECTORS_FLOAT_LABEL} />
  {/snippet}

  <Section heading={WHERE_HEADING}>
    <ul class="grid">
      {#each WHERE as item (item.title)}
        <li class="where">
          <h3>{item.title}</h3>
          <p>{item.body}</p>
        </li>
      {/each}
      <li class="tools">
        {#each CONNECTOR_TOOLS as tool (tool)}<code>{tool}</code>{/each}
      </li>
    </ul>
  </Section>

  <Section heading={APPS_HEADING} lead={APPS_LEAD}>
    <ul class="grid four">
      {#each CONNECTORS as app, i (app.slug)}
        <li><LogoCard name={app.name} line={app.line} logo={app.logo} scene={APP_SCENES[i]} /></li>
      {/each}
    </ul>
  </Section>

  <Section heading={SETUP_HEADING}>
    <Steps steps={SETUP_STEPS} icons={STEP_ICONS} />
  </Section>

  <Section heading={BRING_HEADING} lead={BRING_LEAD}>
    <ul class="grid four">
      {#each BRING_IN as item, i (item.name)}
        <li><LogoCard name={item.name} line={item.how} logo={item.logo} scene={APP_SCENES[i]} href={docsHref(item.doc)} /></li>
      {/each}
    </ul>
  </Section>
</SurfaceShell>

<style>
  .where {
    display: grid;
    align-content: start;
    gap: 8px;
    padding: 22px 20px;
    border-radius: 16px;
    background: #111;
  }

  h3 {
    margin: 0;
    font-size: 18px;
    font-weight: 500;
    letter-spacing: -0.02em;
  }

  .where p {
    margin: 0;
    color: rgb(255 255 255 / 0.55);
    font-size: 15px;
    line-height: 1.45;
  }

  .tools {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    grid-column: 1 / -1;
  }

  code {
    padding: 2px 8px;
    border-radius: 6px;
    background: #17181c;
    color: #8fb0ff;
    font: 12px 'Fragment Mono', monospace;
  }
</style>
