import { ASSISTANTS } from '../ask-ai/assistants';
import { LOGO_PATHS } from '../codebase/logos';
import { EDITOR_ICONS } from '../editor-icons';
import { BRAND_PATHS } from './brand-paths';
import { EVEN_ODD_PATHS } from './even-odd-paths';

const OPEN = '<svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor" aria-hidden="true">';

const glyph = (path: string): string => `${OPEN}<path d="${path}"/></svg>`;

const wordmark = (name: string): string => `<svg viewBox="0 0 56 24" width="56" height="28" fill="currentColor" aria-hidden="true"><text x="0" y="17" font-size="15" font-weight="600">${name}</text></svg>`;

const evenOdd = (path: string): string => `${OPEN.replace('fill="currentColor"', 'fill="currentColor" fill-rule="evenodd"')}<path d="${path}"/></svg>`;

const openAiPath = ASSISTANTS.find((assistant) => assistant.name === 'ChatGPT')?.logo ?? '';

export const LOGOS = {
  Claude: glyph(LOGO_PATHS.Claude),
  Codex: glyph(openAiPath),
  Cursor: EDITOR_ICONS['Cursor'],
  VSCode: EDITOR_ICONS['VS Code'],
  Windsurf: EDITOR_ICONS['Windsurf'],
  Figma: wordmark('Figma'),
  Copilot: glyph(BRAND_PATHS.Copilot),
  Zed: glyph(BRAND_PATHS.Zed),
  Warp: glyph(BRAND_PATHS.Warp),
  Notion: glyph(BRAND_PATHS.Notion),
  Slack: glyph(BRAND_PATHS.Slack),
  Linear: glyph(BRAND_PATHS.Linear),
  PostHog: glyph(BRAND_PATHS.PostHog),
  GoogleAnalytics: glyph(BRAND_PATHS.GoogleAnalytics),
  GitHub: glyph(BRAND_PATHS.GitHub),
  Antigravity: evenOdd(EVEN_ODD_PATHS.Antigravity),
  Kiro: evenOdd(EVEN_ODD_PATHS.Kiro),
  Goose: evenOdd(EVEN_ODD_PATHS.Goose),
  Lovable: evenOdd(EVEN_ODD_PATHS.Lovable),
  OpenCode: evenOdd(EVEN_ODD_PATHS.OpenCode),
  Grok: evenOdd(EVEN_ODD_PATHS.Grok)
} as const;

export type LogoId = keyof typeof LOGOS;
