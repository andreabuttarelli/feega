<script lang="ts">
  import { COLOR_ICONS } from './brand-icons';

  type StackItem = {
    name: string;
    icon: string;
    href?: string;
  };

  const EDITORS: readonly StackItem[] = [
    { name: 'VS Code', icon: COLOR_ICONS.VSCode, href: '/integrations/vscode' },
    { name: 'Cursor', icon: COLOR_ICONS.Cursor, href: '/integrations/cursor' },
    { name: 'Windsurf', icon: COLOR_ICONS.Windsurf, href: '/integrations/windsurf' },
    { name: 'VSCodium', icon: COLOR_ICONS.VSCodium, href: '/integrations/vscodium' },
    { name: 'npx feega', icon: COLOR_ICONS.Terminal }
  ];

  const FRAMEWORKS: readonly StackItem[] = [
    { name: 'SvelteKit', icon: COLOR_ICONS.SvelteKit, href: '/for/sveltekit' },
    { name: 'React', icon: COLOR_ICONS.React, href: '/for/react' },
    { name: 'Next.js', icon: COLOR_ICONS.NextJs, href: '/for/nextjs' },
    { name: 'Vue', icon: COLOR_ICONS.Vue, href: '/for/vue' },
    { name: 'Nuxt', icon: COLOR_ICONS.Nuxt },
    { name: 'Astro', icon: COLOR_ICONS.Astro },
    { name: 'Vite', icon: COLOR_ICONS.Vite },
    { name: 'Tailwind', icon: COLOR_ICONS.Tailwind, href: '/for/tailwind' }
  ];

  const ROWS = [EDITORS, FRAMEWORKS];
</script>

<div class="stack" aria-label="Supported editors and frameworks">
  {#each ROWS as row, i (i)}
    <ul>
      {#each row as item (item.name)}
        <li>
          {#if item.href}
            <a href={item.href} title={item.name} aria-label={item.name}>
              <span class="ico">{@html item.icon}</span>
            </a>
          {:else}
            <span class="ico" title={item.name} aria-label={item.name}>{@html item.icon}</span>
          {/if}
        </li>
      {/each}
    </ul>
  {/each}
</div>

<style>
  .stack {
    display: grid;
    align-content: end;
    justify-items: start;
    gap: 16px;
    padding: 16px 22px 24px;
  }

  ul {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 14px 18px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: inline-flex;
  }

  a {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    text-decoration: none;
    transition: transform 0.15s ease, opacity 0.15s ease;
  }

  a:hover {
    transform: translateY(-2px);
    opacity: 0.88;
  }

  .ico {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
  }

  .ico :global(svg) {
    width: 26px;
    height: 26px;
  }

  @media (min-width: 900px) {
    .stack {
      gap: 18px;
      padding: 18px 26px 28px;
    }

    ul {
      gap: 16px 20px;
    }

    .ico {
      width: 30px;
      height: 30px;
    }

    .ico :global(svg) {
      width: 28px;
      height: 28px;
    }
  }
</style>
