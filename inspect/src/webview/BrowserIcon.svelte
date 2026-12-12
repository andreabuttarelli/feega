<script lang="ts">
  import { Browser } from '../messages';

  const LETTERS: Partial<Record<Browser, string>> = { [Browser.Brave]: 'B', [Browser.Edge]: 'E', [Browser.Arc]: 'A', [Browser.Opera]: 'O', [Browser.Vivaldi]: 'V', [Browser.Chromium]: 'C' };

  let { browser, size = 14 }: { browser: Browser; size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" data-browser={browser}>
  {#if browser === Browser.Safari}
    <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" stroke-width="1.2" />
    <path d="M11.5 4.5 9.2 9.2 4.5 11.5 6.8 6.8z" fill="#ff453a" />
    <path d="M4.5 11.5 6.8 6.8 9.2 9.2z" fill="currentColor" opacity="0.7" />
  {:else if browser === Browser.Chrome}
    <circle cx="8" cy="8" r="7" fill="#fbbc04" />
    <path d="M8 1a7 7 0 0 1 6.06 3.5H8a3.5 3.5 0 0 0-3.03 1.75L1.94 4.5A7 7 0 0 1 8 1z" fill="#ea4335" />
    <path d="M14.06 4.5A7 7 0 0 1 8 15l3.03-5.25A3.5 3.5 0 0 0 8 4.5z" fill="#34a853" />
    <path d="M1.94 4.5 4.97 9.75A3.5 3.5 0 0 0 11.03 9.75L8 15A7 7 0 0 1 1.94 4.5z" fill="#fbbc04" />
    <circle cx="8" cy="8" r="2.6" fill="#4285f4" stroke="#fff" stroke-width="1" />
  {:else if browser === Browser.Firefox}
    <circle cx="8" cy="8" r="7" fill="#ff7139" />
    <path d="M8 3.2a4.8 4.8 0 1 0 4.8 4.8c0-1.6-.9-2.6-1.7-3.2.1 1-.3 1.7-.9 2.1-.1-1.8-1.2-3.2-2.2-3.7z" fill="#7542e5" opacity="0.9" />
  {:else}
    <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" stroke-width="1.2" />
    <text x="8" y="11.2" text-anchor="middle" font-size="8.5" font-weight="600" fill="currentColor" font-family="system-ui, sans-serif">{LETTERS[browser]}</text>
  {/if}
</svg>
