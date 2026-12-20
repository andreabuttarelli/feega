<script lang="ts">
  import { PLATFORM_PATHS } from './platform-paths';

  let { vscode }: { vscode: string } = $props();
</script>

<ul aria-label="available on macOS, Windows, Linux and VS Code">
  <li title="macOS"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d={PLATFORM_PATHS.apple} /></svg></li>
  <li title="Windows"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M3 3h8.5v8.5H3zM12.5 3H21v8.5h-8.5zM3 12.5h8.5V21H3zM12.5 12.5H21V21h-8.5z" /></svg></li>
  <li title="Linux"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d={PLATFORM_PATHS.linux} /></svg></li>
  <li title="VS Code">{@html vscode}</li>
</ul>

<style>
  ul {
    display: flex;
    align-items: center;
    gap: 18px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    place-items: center;
    opacity: 0.9;
    transition: opacity 0.15s ease, color 0.15s ease;
  }

  li:hover {
    opacity: 1;
    color: #fff;
  }

  li :global(svg) {
    width: 19px;
    height: 19px;
  }
</style>
