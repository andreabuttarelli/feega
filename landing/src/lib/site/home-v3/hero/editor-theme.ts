import themeCss from '../../../../../../inspect/src/webview/theme.css?raw';

export const EDITOR_CLASS = 'feega-editor';

const DOCUMENT_RULE = /html,\s*body\s*\{[^}]*\}/;
const KEYFRAMES = /@keyframes[^{]+\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g;
const ROOT = /:root\s*\{/;
const DARK_BODY = /body\.vscode-dark,\s*body\.vscode-high-contrast\s*\{/;
const BODY_RULE = /(^|\n)body\s*\{/g;

const VSCODE_DARK = `
  --vscode-foreground: #cccccc;
  --vscode-editor-background: #1f1f1f;
  --vscode-sideBar-background: #181818;
  --vscode-panel-border: #2b2b2b;
  --vscode-font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif;
  --ui-hover: color-mix(in srgb, var(--ui-text) 8%, transparent);
  --ui-thumb: #5a5a5e;
  --ui-thumb-ink: #ffffff;
`;

const hoisted = themeCss.match(KEYFRAMES)?.join('\n') ?? '';

const nested = themeCss
  .replace(KEYFRAMES, '')
  .replace(DOCUMENT_RULE, '')
  .replace(ROOT, '& {')
  .replace(DARK_BODY, '& {')
  .replace(BODY_RULE, '$1& {');

const PINNED_COMPOSER = `.${EDITOR_CLASS} [data-testid='ai-panel'] .dock { position: static; margin-top: auto; }`;

export const EDITOR_CSS = `:where(.${EDITOR_CLASS}) {${VSCODE_DARK}}\n:where(.${EDITOR_CLASS}) {\n${nested}\n}\n${hoisted}\n${PINNED_COMPOSER}`;
