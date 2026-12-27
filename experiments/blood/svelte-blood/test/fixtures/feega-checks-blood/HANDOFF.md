# Handoff

5 gaps: 3 high, 2 low. High ones change behaviour.

## SB-003 [high] expr: `Object` is not defined in converted code (import, store or unsupported declaration)

- Source: `ChecksPanel.svelte:12`
- Where: `src/checks_panel.blood:d_groups` (search for `SB-003`)
- Suggested shape: Write a small `fn` in the same namespace that takes `s`/`p` and returns the value, and use it where the default is.

```svelte
const groups = $derived(Object.values(Severity).map((severity) => ({ severity, items: findings.filter((finding) => finding.severity === severity) })).filter((group) => group.items.length));
```

## SB-004 [high] expr: {#each} over something that is not a known array

- Source: `ChecksPanel.svelte:20`
- Where: `src/checks_panel.blood:draw` (search for `SB-004`)
- Suggested shape: Write a small `fn` in the same namespace that takes `s`/`p` and returns the value, and use it where the default is.

```svelte
groups
```

## SB-005 [high] expr: list could not be converted

- Source: `ChecksPanel.svelte:20`
- Where: `src/checks_panel.blood:draw` (search for `SB-005`)
- Suggested shape: Write a small `fn` in the same namespace that takes `s`/`p` and returns the value, and use it where the default is.

```svelte
{#each groups as group (group.severity)}
    <div class="group" data-testid="checks-group" data-severity={group.severity}>
      <h3 class={group.severity}>{HEADING[group.severity]}</h3>
      <ul>
        {#each group.items as finding (finding.check)}
          <li>
            <span class="dot {finding.severity}"></span>
            <span class="label">{finding.label}</span>
            {#if finding.fix !== Fix.None}<button type="button" class="fix" data-testid="checks-fix" onclick={() => onfix(finding.fix)}>Fix</button>{/if}
          </li>
        {/each}
      </ul>
    </div>
  {/each}
```

## SB-001 [low] style: selector `.group + .group` is ignored

- Source: `ChecksPanel.svelte:48`
- Where: `src/theme.blood:theme` (search for `SB-001`)
- Suggested shape: Adjust the `kit.Style` fields; if kit cannot express it, leave the design difference.

```svelte
selector `.group + .group`
```

## SB-002 [low] style: not representable in kit: color: var(--ui-text), font-size: var(--ui-text-sm)

- Source: `ChecksPanel.svelte:17`
- Where: `src/checks_panel.blood:draw` (search for `SB-002`)
- Suggested shape: Adjust the `kit.Style` fields; if kit cannot express it, leave the design difference.

```svelte
<section class="checks" data-testid="checks-panel">
  <p class="summary" data-testid="checks-summary">{summary}</p>

  {#each groups as group (group.severity)}
    <div class="group" data-testid="checks-group" data-severity={group.severity}>
      <h3 class={group.severity}>{HEADING[group.severity]}</h3>
      <ul>
        {#each group.items as finding (finding.check)}
          <li>
            <span class="dot {finding.severity}"></span>
            <span class="label">{finding.label}</span>
            {#if finding.fix !== Fix.None}<button type="button" class="fix" data-testid="checks-fix" 
```
