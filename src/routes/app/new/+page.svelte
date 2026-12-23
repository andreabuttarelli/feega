<script lang="ts">
  import { _ } from 'svelte-i18n';
  import AppHead from '$lib/components/app/AppHead.svelte';
  import { Stack, STACKS } from '../../../../cli/lib/scaffold/stacks';
  import { Template, TEMPLATES, TEMPLATE_LABELS } from '../../../../cli/lib/scaffold/templates';
  import { frameworkIconPath } from '../../../../packages/desktop-ui/src/framework-logo';
  import { draftPathOf } from '$lib/projects/paths';
  import { MAX_DRAFT_NAME, STACK_FRAMEWORK, STACK_ORDER } from '$lib/projects/draft';

  let stack = $state(Stack.Next);
  let template = $state(Template.Landing);
  let name = $state('');

  const templates = Object.values(Template);
  const ready = $derived(name.trim().length > 0);
  const href = $derived(ready ? draftPathOf({ stack, template, name: name.trim() }) : null);
  const sections = (value: Template) => TEMPLATES[value].length;

  function start() {
    if (href) {
      window.open(href, '_blank');
    }
  }
</script>

<svelte:head><title>New project · Feega</title></svelte:head>

<div data-testid="new-project">
  <AppHead title={$_('app.newProject.title')} />

  <form class="panel" onsubmit={(event) => (event.preventDefault(), start())}>
    <fieldset>
      <legend>{$_('app.newProject.template')}</legend>
      <div class="choices">
        {#each templates as option (option)}
          <label class="choice" class:on={template === option}>
            <input type="radio" name="template" value={option} bind:group={template} />
            <span>{TEMPLATE_LABELS[option]}</span>
            <small>{sections(option) ? `${sections(option)} sections` : 'empty page'}</small>
          </label>
        {/each}
      </div>
    </fieldset>

    <label class="field">
      <span>{$_('app.newProject.name')}</span>
      <input type="text" bind:value={name} maxlength={MAX_DRAFT_NAME} placeholder={$_('app.newProject.namePlaceholder')} autocomplete="off" data-testid="project-name" />
    </label>

    <details class="advanced">
      <summary>{$_('app.newProject.advanced')}</summary>
    <fieldset>
      <legend>{$_('app.newProject.framework')}</legend>
      <div class="choices">
        {#each STACK_ORDER as option (option)}
          {@const icon = frameworkIconPath(STACK_FRAMEWORK[option])}
          <label class="choice" class:on={stack === option}>
            <input type="radio" name="stack" value={option} bind:group={stack} />
            {#if icon}<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={icon} /></svg>{/if}
            <span>{STACKS[option].label}</span>
          </label>
        {/each}
      </div>
    </fieldset>
    </details>

    <div class="actions">
      <button class="fd-pill primary" type="submit" disabled={!ready} data-testid="start-project">{$_('app.newProject.start')}</button>
      <p class="note">{$_('app.newProject.note')}</p>
    </div>
  </form>
</div>

<style>
  .panel {
    display: flex;
    flex-direction: column;
    gap: 28px;
    max-width: 760px;
  }

  fieldset {
    margin: 0;
    padding: 0;
    border: 0;
  }

  summary {
    margin-bottom: 14px;
    font-size: 13px;
    color: var(--sx-ink-3);
    cursor: pointer;
  }

  legend,
  .field > span {
    margin-bottom: 10px;
    font-size: 13px;
    color: var(--sx-ink-2);
  }

  .choices {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }

  .choice {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 16px;
    border: 1px solid var(--sx-line, rgb(128 128 128 / 0.3));
    border-radius: var(--sx-radius-xl);
    cursor: pointer;
  }

  .choice.on {
    border-color: var(--sx-ink);
  }

  .choice input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  .choice svg {
    width: 18px;
    height: 18px;
  }

  .choice small {
    color: var(--sx-ink-2);
  }

  .field {
    display: flex;
    flex-direction: column;
  }

  .field input {
    padding: 12px 14px;
    border: 1px solid var(--sx-line, rgb(128 128 128 / 0.3));
    border-radius: var(--sx-radius-xl);
    background: transparent;
    color: inherit;
    font: inherit;
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 16px;
    flex-wrap: wrap;
  }

  .note {
    margin: 0;
    font-size: 13px;
    color: var(--sx-ink-2);
  }
</style>
