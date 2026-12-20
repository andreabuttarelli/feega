<script lang="ts">
  import { LOGOS } from '../surface/logos';
  import { GITHUB_URL } from '../links';
  import { starCta } from '../install';
  import { eventAttrs } from '../analytics/attrs';
  import Icon from './Icon.svelte';
</script>

<div class="repo">
  <div class="top">
    <span class="gh">{@html LOGOS.GitHub}</span>
    <div class="name">
      <span class="owner">andreabuttarelli /</span>
      <a href={GITHUB_URL} {...eventAttrs('github_click', { place: 'bento_open_source' })}>feega</a>
      <span class="public">public</span>
    </div>
  </div>

  <p>design in your codebase.</p>

  <div class="foot">
    <span class="license">Apache-2.0 license</span>
    <a class="star" href={starCta.href} {...eventAttrs('github_click', { place: 'bento_open_source_star' })}><Icon name="star" size={14} />star</a>
  </div>
</div>

<style>
  .repo {
    display: grid;
    gap: 10px;
    padding: 14px;
    border: 1px solid rgba(255, 255, 255, 0.14);
    border-radius: 10px;
    background: #0d0d0d;
    color: #e6edf3;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif;
  }

  .top {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .gh {
    display: inline-flex;
    width: 22px;
    height: 22px;
    color: rgba(255, 255, 255, 0.6);
  }

  .gh :global(svg) {
    width: 22px;
    height: 22px;
  }

  .name {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 16px;
  }

  .owner {
    color: rgba(255, 255, 255, 0.6);
  }

  .name a {
    color: #4493f8;
    font-weight: 600;
  }

  .public {
    padding: 0 7px;
    border: 1px solid rgba(255, 255, 255, 0.2);
    border-radius: 999px;
    color: rgba(255, 255, 255, 0.6);
    font-size: 12px;
  }

  p {
    margin: 0;
    color: rgba(255, 255, 255, 0.75);
    font-size: 15px;
  }

  .foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .license {
    color: rgba(255, 255, 255, 0.6);
    font-size: 13px;
  }

  .star {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 12px;
    border: 1px solid rgba(255, 255, 255, 0.2);
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.06);
    color: #fff;
    font-size: 13px;
    font-weight: 500;
  }

  .star:hover {
    border-color: #2f6bff;
  }
</style>
