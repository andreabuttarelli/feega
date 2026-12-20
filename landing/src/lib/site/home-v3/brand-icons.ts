import { LOGOS } from '../surface/logos';
import { EDITORS, FRAMEWORKS } from '../home/works-with';

const tint = (svg: string, color: string): string => svg.replace(/fill="currentColor"/g, `fill="${color}"`).replace(/stroke="currentColor"/g, `stroke="${color}"`);

const find = (list: readonly { name: string; icon: string }[], name: string): string => list.find((item) => item.name === name)?.icon ?? '';

export const COLOR_ICONS = {
  Claude: tint(LOGOS.Claude, '#D97757'),
  Codex: tint(LOGOS.Codex, '#10A37F'),
  OpenCode: tint(LOGOS.OpenCode, '#F0EEE9'),
  Antigravity:
    '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">' +
    '<defs><linearGradient id="ag-grad" x1="2" y1="22" x2="22" y2="2" gradientUnits="userSpaceOnUse">' +
    '<stop offset="0" stop-color="#4285F4"/>' +
    '<stop offset="0.38" stop-color="#34A853"/>' +
    '<stop offset="0.7" stop-color="#FBBC05"/>' +
    '<stop offset="1" stop-color="#EA4335"/>' +
    '</linearGradient></defs>' +
    '<path fill="url(#ag-grad)" fill-rule="evenodd" d="M21.751 22.607c1.34 1.005 3.35.335 1.508-1.508C17.73 15.74 18.904 1 12.037 1 5.17 1 6.342 15.74.815 21.1c-2.01 2.009.167 2.511 1.507 1.506 5.192-3.517 4.857-9.714 9.715-9.714 4.857 0 4.522 6.197 9.714 9.715z"/>' +
    '</svg>',
  Pi:
    '<svg viewBox="1 1 22 22" width="20" height="20" aria-hidden="true">' +
    '<path fill="#38BDF8" fill-rule="evenodd" d="M1 1h16.5v11H12v5.5H6.5V23H1V1zm5.5 5.5V12H12V6.5H6.5z M17.5 12H23v11h-5.5V12z"/>' +
    '</svg>',
  Kiro: tint(LOGOS.Kiro, '#9046FF'),

  Figma:
    '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">' +
    '<path fill="#0ACF83" d="M8.5 22a3.5 3.5 0 0 0 3.5-3.5V15H8.5a3.5 3.5 0 1 0 0 7Z"/>' +
    '<path fill="#A259FF" d="M5 11.5A3.5 3.5 0 0 1 8.5 8H12v7H8.5A3.5 3.5 0 0 1 5 11.5Z"/>' +
    '<path fill="#F24E1E" d="M5 4.5A3.5 3.5 0 0 1 8.5 1H12v7H8.5A3.5 3.5 0 0 1 5 4.5Z"/>' +
    '<path fill="#FF7262" d="M12 1h3.5a3.5 3.5 0 1 1 0 7H12V1Z"/>' +
    '<path fill="#1ABCFE" d="M19 11.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z"/>' +
    '</svg>',

  Slack:
    '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">' +
    '<path fill="#E01E5A" d="M6.2 15.1a2.1 2.1 0 1 1-2.1-2.1h2.1v2.1Zm1.1 0a2.1 2.1 0 0 1 4.2 0v5.3a2.1 2.1 0 1 1-4.2 0v-5.3Z"/>' +
    '<path fill="#36C5F0" d="M8.9 6.2a2.1 2.1 0 1 1 2.1-2.1v2.1H8.9Zm0 1.1a2.1 2.1 0 0 1 0 4.2H3.6a2.1 2.1 0 1 1 0-4.2h5.3Z"/>' +
    '<path fill="#2EB67D" d="M17.8 8.9a2.1 2.1 0 1 1 2.1 2.1h-2.1V8.9Zm-1.1 0a2.1 2.1 0 0 1-4.2 0V3.6a2.1 2.1 0 1 1 4.2 0v5.3Z"/>' +
    '<path fill="#ECB22E" d="M15.1 17.8a2.1 2.1 0 1 1-2.1 2.1v-2.1h2.1Zm0-1.1a2.1 2.1 0 0 1 0-4.2h5.3a2.1 2.1 0 1 1 0 4.2h-5.3Z"/>' +
    '</svg>',

  PostHog:
    '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">' +
    '<path fill="#1D4AFF" d="M2 15.5h4.2V21H2z"/>' +
    '<path fill="#F54E00" d="M7.6 10.5h4.2V21H7.6z"/>' +
    '<path fill="#F9BD2B" d="M13.2 6h4.2V21h-4.2z"/>' +
    '<path fill="#1D4AFF" d="M18.8 3H22v18h-3.2z"/>' +
    '</svg>',

  Linear: tint(LOGOS.Linear, '#5E6AD2'),
  GitHub: tint(LOGOS.GitHub, '#FFFFFF'),
  Notion: tint(LOGOS.Notion, '#FFFFFF'),
  GoogleAnalytics:
    '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">' +
    '<rect x="15.5" y="2.5" width="5" height="19" rx="2.5" fill="#F9AB00"/>' +
    '<rect x="9.5" y="9.5" width="5" height="12" rx="2.5" fill="#E37400"/>' +
    '<circle cx="6" cy="19" r="2.5" fill="#E37400"/>' +
    '</svg>',

  VSCode: tint(find(EDITORS, 'vs code'), '#007ACC'),
  Cursor: tint(find(EDITORS, 'cursor'), '#FFFFFF'),
  Windsurf: tint(find(EDITORS, 'windsurf'), '#09B6A2'),
  VSCodium: tint(find(EDITORS, 'vscodium'), '#2F80ED'),
  Terminal: tint(find(EDITORS, 'npx feega'), '#FF5100'),

  SvelteKit: tint(find(FRAMEWORKS, 'sveltekit'), '#FF3E00'),
  React: tint(find(FRAMEWORKS, 'react'), '#61DAFB'),
  NextJs: tint(find(FRAMEWORKS, 'next.js'), '#FFFFFF'),
  Vue: tint(find(FRAMEWORKS, 'vue'), '#42B883'),
  Nuxt: tint(find(FRAMEWORKS, 'nuxt'), '#00DC82'),
  Astro: tint(find(FRAMEWORKS, 'astro'), '#FF5D01'),
  Vite: tint(find(FRAMEWORKS, 'vite'), '#BD34FE'),
  Tailwind: tint(find(FRAMEWORKS, 'tailwind'), '#38BDF8')
} as const;
