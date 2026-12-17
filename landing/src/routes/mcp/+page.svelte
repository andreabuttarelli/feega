<script lang="ts">
  import { AGENT_PROMPT } from '../../../../packages/connect/src/connect';
  import { AGENT_PROMPT_HEADING, AGENT_PROMPT_TEXT, CLIENTS, CONTROLS, CONTROL_HEADING, LOCAL_HEADING, LOCAL_LEAD, LOCAL_TOOLS, MCP_CTA, MCP_FAQ, MCP_FLOATERS, MCP_FLOAT_LABEL, MCP_HERO, MCP_META, MCP_STEPS, MCP_URL, REMOTE_HEADING, REMOTE_TOOLS, SERVER_LABELS, ServerKind } from '$lib/site/mcp';
  import { PixelIcon } from '$lib/site/alternatives/pixel';
  import { Scene } from '$lib/site/home/dither';
  import FloatField from '$lib/site/surface/FloatField.svelte';
  import ConfigBlock from '$lib/site/surface/ConfigBlock.svelte';
  import { LOGOS } from '$lib/site/surface/logos';
  import Section from '$lib/site/surface/Section.svelte';
  import Steps from '$lib/site/surface/Steps.svelte';
  import SurfaceShell from '$lib/site/surface/SurfaceShell.svelte';

  const STEP_ICONS = [PixelIcon.Cursor, PixelIcon.SignIn, PixelIcon.Editing];
  const KINDS = [ServerKind.Remote, ServerKind.Local];

  let clientId = $state(CLIENTS[0].id);
  let kind = $state(ServerKind.Remote);

  const client = $derived(CLIENTS.find((c) => c.id === clientId) ?? CLIENTS[0]);
  const config = $derived(client.configs[kind] ?? client.configs.remote);
  const shownKind = $derived(client.configs[kind] ? kind : ServerKind.Remote);

  function pick(id: string) {
    clientId = id;
  }
</script>

<SurfaceShell meta={MCP_META} hero={MCP_HERO} faq={MCP_FAQ} cta={MCP_CTA} command="npx feega mcp" place="mcp">
  {#snippet top()}
    <FloatField items={MCP_FLOATERS} scene={Scene.Dusk} label={MCP_FLOAT_LABEL} />

    <div class="picker">
      <ul class="clients" role="tablist" aria-label="client">
        {#each CLIENTS as item (item.id)}
          <li>
            <button type="button" role="tab" aria-selected={item.id === clientId} class:on={item.id === clientId} onclick={() => pick(item.id)}>
              {#if item.logo}<span class="disc">{@html LOGOS[item.logo]}</span>{/if}
              {item.name}
            </button>
          </li>
        {/each}
      </ul>

      <div class="kinds" role="group" aria-label="server">
        {#each KINDS as option (option)}
          <button type="button" class:on={shownKind === option} disabled={!client.configs[option]} onclick={() => (kind = option)}>
            {SERVER_LABELS[option]}
          </button>
        {/each}
      </div>

      <ConfigBlock code={config.code} file={config.file} />

      {#if client.action}
        <a class="primary" href={client.action.href}>{client.action.label}</a>
      {/if}
    </div>
  {/snippet}

  <Section heading={AGENT_PROMPT_HEADING} lead={AGENT_PROMPT_TEXT}>
    <div class="command"><ConfigBlock code={AGENT_PROMPT} file="prompt" /></div>
    <p class="fine">server address</p>
    <div class="command"><ConfigBlock code={MCP_URL} file="remote server" /></div>
  </Section>

  <Section heading={REMOTE_HEADING} lead="It signs you in, lists your projects and edits their repos. It works from the Claude apps too.">
    <ul class="grid three">
      {#each REMOTE_TOOLS as tool (tool.name)}
        <li class="tool"><code>{tool.name}</code><p>{tool.what}</p></li>
      {/each}
    </ul>
  </Section>

  <Section heading={LOCAL_HEADING} lead={LOCAL_LEAD}>
    <ul class="grid three">
      {#each LOCAL_TOOLS as tool (tool.name)}
        <li class="tool"><code>{tool.name}</code><p>{tool.what}</p></li>
      {/each}
    </ul>
  </Section>

  <Section heading={CONTROL_HEADING}>
    <ul class="grid three">
      {#each CONTROLS as control (control.title)}
        <li class="tool">
          <h3>{control.title}</h3>
          <p>{control.body}</p>
        </li>
      {/each}
    </ul>
  </Section>

  <Section heading="how it works">
    <Steps steps={MCP_STEPS} icons={STEP_ICONS} />
  </Section>
</SurfaceShell>

<style>
  .picker {
    display: grid;
    gap: 16px;
    width: 100%;
    max-width: 640px;
    margin: 40px auto 0;
    text-align: left;
  }

  .clients {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .clients button,
  .kinds button {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    height: 44px;
    padding: 0 16px 0 8px;
    border: 0;
    border-radius: 999px;
    background: #111;
    color: rgb(255 255 255 / 0.7);
    font: inherit;
    letter-spacing: -0.02em;
    cursor: pointer;
  }

  .clients button.on,
  .kinds button.on {
    background: #fff;
    color: #000;
  }

  .clients button:hover:not(.on),
  .kinds button:hover:not(.on):not(:disabled) {
    background: #1c1c1c;
  }

  .disc {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: #fff;
    color: #111;
    font-size: 13px;
    font-weight: 600;
  }

  .disc :global(svg) {
    width: 16px;
    height: 16px;
  }

  .kinds {
    display: flex;
    justify-content: center;
    gap: 8px;
  }

  .kinds button {
    height: 36px;
    padding: 0 16px;
    font-size: 14px;
  }

  .kinds button:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }

  .picker .primary {
    justify-self: center;
  }

  .command {
    max-width: 640px;
    font-size: 14px;
  }

  .tool {
    display: grid;
    align-content: start;
    gap: 8px;
    padding: 18px 20px;
    border-radius: 16px;
    background: #111;
  }

  .tool p {
    margin: 0;
    color: rgb(255 255 255 / 0.55);
    font-size: 15px;
    line-height: 1.45;
  }

  h3 {
    margin: 0;
    font-size: 18px;
    font-weight: 500;
    letter-spacing: -0.02em;
  }

  code {
    justify-self: start;
    padding: 2px 8px;
    border-radius: 6px;
    background: #17181c;
    color: #8fb0ff;
    font: 13px 'Fragment Mono', monospace;
  }
</style>
