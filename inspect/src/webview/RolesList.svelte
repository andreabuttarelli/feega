<script lang="ts">
  import { ROLES, type Rule } from './design-roles';

  type Props = { rules: Rule[]; exceptions: string[]; onforget: (key: string) => void; onwrite: () => void };

  let { rules, exceptions, onforget, onwrite }: Props = $props();

  const EXCEPTION_SEPARATOR = '|';
  const nameOf = (key: string) => ROLES[key.split(EXCEPTION_SEPARATOR)[0] as keyof typeof ROLES] ?? null;
</script>

{#if rules.length || exceptions.length}
<section class="roles" data-testid="roles-list" aria-label="Your rules">
  <h2>your rules</h2>
  {#if rules.length}
    <ul>
      {#each rules as rule (rule.role)}
        <li data-testid="role-row">
          <b>{ROLES[rule.role].label}</b>
          <span>{rule.value}</span>
          <small>{rule.pages} pages</small>
        </li>
      {/each}
    </ul>
    <button type="button" class="write" data-testid="roles-write" onclick={onwrite}>write these rules in DESIGN.md</button>
  {/if}
  {#if exceptions.length}
    <h3>exceptions</h3>
    <ul>
      {#each exceptions as key (key)}
        <li data-testid="role-exception">
          <b>{nameOf(key)?.label ?? key}</b>
          <span>{key.split(EXCEPTION_SEPARATOR)[1]}</span>
          <button type="button" onclick={() => onforget(key)}>remove</button>
        </li>
      {/each}
    </ul>
  {/if}
</section>
{/if}

<style>
  .roles {
    order: 2;
    padding: 8px 24px 48px;
    color: var(--ui-text);
  }

  h2 {
    margin: 0 0 12px;
    font-size: var(--sh-t20);
    font-weight: 500;
    letter-spacing: -0.03em;
  }

  h3 {
    margin: 18px 0 8px;
    font-size: var(--sh-t15);
    font-weight: 500;
    color: var(--ui-text-3);
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    gap: 14px;
    align-items: baseline;
    padding: 10px 14px;
    border-radius: 14px;
    background: var(--sh-card);
  }

  b {
    min-width: 120px;
    font-weight: 500;
  }

  span {
    flex: 1;
    color: var(--ui-text-2);
  }

  small,
  .write {
    margin-top: 12px;
    padding: 10px 16px;
    border-radius: 20px;
    background: var(--sh-hover);
    color: var(--ui-text);
  }

  .none {
    color: var(--ui-text-3);
  }

  button {
    border: 0;
    background: none;
    color: var(--ui-text-3);
    font: inherit;
    cursor: pointer;
  }
</style>
