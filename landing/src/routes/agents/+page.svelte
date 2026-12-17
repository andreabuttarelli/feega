<script lang="ts">
  import { AGENTS_CTA, AGENTS_FAQ, AGENTS_HERO, AGENTS_META, AGENTS_SHOT, AGENTS_STEPS, AGENT_POWERS, AGENT_SETUP, AGENT_TEAM, CHAT_AGENTS, CHAT_HEADING, CHAT_LEAD, CHAT_LOGOS, POWERS_HEADING, SETUP_HEADING, SETUP_LEAD, SKILL_COMMAND, TEAM_HEADING, TEAM_LEAD } from '$lib/site/agents';
  import { PixelIcon } from '$lib/site/alternatives/pixel';
  import { Scene } from '$lib/site/home/dither';
  import CommandField from '$lib/site/CommandField.svelte';
  import { LOGOS } from '$lib/site/surface/logos';
  import { docsHref } from '$lib/site/surface/surface';
  import LogoCard from '$lib/site/surface/LogoCard.svelte';
  import Section from '$lib/site/surface/Section.svelte';
  import Shot from '$lib/site/surface/Shot.svelte';
  import Steps from '$lib/site/surface/Steps.svelte';
  import SurfaceShell from '$lib/site/surface/SurfaceShell.svelte';

  const STEP_ICONS = [PixelIcon.Plugin, PixelIcon.Start, PixelIcon.Editing];
</script>

<SurfaceShell meta={AGENTS_META} hero={AGENTS_HERO} faq={AGENTS_FAQ} cta={AGENTS_CTA} command={SKILL_COMMAND} place="agents">
  {#snippet top()}
    <div class="command"><CommandField command={SKILL_COMMAND} /></div>
  {/snippet}

  <div class="shot"><Shot image={AGENTS_SHOT} /></div>

  <Section heading={CHAT_HEADING} lead={CHAT_LEAD}>
    <ul class="chips">
      {#each CHAT_AGENTS as name (name)}
        <li>
          {#if CHAT_LOGOS[name]}<span class="mark">{@html LOGOS[CHAT_LOGOS[name]]}</span>{/if}
          {name}
        </li>
      {/each}
    </ul>
  </Section>

  <Section heading={SETUP_HEADING} lead={SETUP_LEAD}>
    <ul class="grid three">
      {#each AGENT_SETUP as row (row.name)}
        <li><LogoCard name={row.name} line={row.how} logo={row.logo} scene={Scene.Terminal} href={docsHref(row.doc)} /></li>
      {/each}
    </ul>
  </Section>

  <Section heading={POWERS_HEADING}>
    <ul class="grid three">
      {#each AGENT_POWERS as power (power.id)}
        <li class="power">
          <h3>{power.title}</h3>
          <p>{power.body}</p>
          <span class="tools">
            {#each power.tools as tool (tool.name)}<code>{tool.name}</code>{/each}
          </span>
        </li>
      {/each}
    </ul>
  </Section>

  <Section heading={TEAM_HEADING} lead={TEAM_LEAD}>
    <ul class="grid four">
      {#each AGENT_TEAM as member (member.name)}
        <li class="power">
          <h3>{member.name}</h3>
          <p>{member.role}</p>
        </li>
      {/each}
    </ul>
  </Section>

  <Section heading="how it works">
    <Steps steps={AGENTS_STEPS} icons={STEP_ICONS} />
  </Section>
</SurfaceShell>

<style>
  .command {
    width: 100%;
    max-width: 420px;
    margin: 0 auto;
    font-size: 14px;
  }

  .shot {
    width: 100%;
    margin-top: 64px;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .chips li {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    height: 44px;
    padding: 0 18px;
    border-radius: 999px;
    background: #111;
    letter-spacing: -0.02em;
  }

  .mark {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: #fff;
    color: #111;
  }

  .mark :global(svg) {
    width: 14px;
    height: 14px;
  }

  .power {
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

  .power p {
    margin: 0;
    color: rgb(255 255 255 / 0.55);
    font-size: 15px;
    line-height: 1.45;
  }

  .tools {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 6px;
  }

  code {
    padding: 2px 8px;
    border-radius: 6px;
    background: #17181c;
    color: #8fb0ff;
    font: 12px 'Fragment Mono', monospace;
  }
</style>
