<script lang="ts">
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import { SkillDecision } from '../messages';
  import type { ProposedSkill } from '../host/ai/skills/skill-proposals';

  type Props = { skills: ProposedSkill[]; ondecide: (name: string, decision: SkillDecision) => void };

  let { skills, ondecide }: Props = $props();
</script>

{#each skills as skill (skill.name)}
  <div class="card" data-testid="skill-proposal">
    <span class="glyph"><Sparkles size={14} /></span>
    <div class="body">
      <b>Agent proposes a skill</b>
      <span class="name">{skill.name}</span>
      {#if skill.description}<span class="text">{skill.description}</span>{/if}
    </div>
    <button type="button" class="plain" data-testid="skill-dismiss" onclick={() => ondecide(skill.name, SkillDecision.Dismiss)}>Dismiss</button>
    <button type="button" class="accept" data-testid="skill-accept" onclick={() => ondecide(skill.name, SkillDecision.Accept)}>Accept</button>
  </div>
{/each}

<style>
  .card {
    display: flex;
    align-items: center;
    gap: 8px;
    box-sizing: border-box;
    width: calc(100% - 16px);
    margin: 8px;
    padding: 8px 10px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-lg);
    background: var(--ui-input);
    color: var(--ui-text-2);
  }

  .glyph {
    display: grid;
    flex: none;
    color: var(--ui-accent);
  }

  .body {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  .body b {
    color: var(--ui-text);
    font-weight: 500;
  }

  .name {
    color: var(--ui-text);
  }

  .text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  button {
    flex: none;
    padding: 4px 10px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-lg);
    background: transparent;
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }

  .accept {
    border-color: var(--ui-accent);
    background: var(--ui-accent);
    color: #fff;
  }
</style>
