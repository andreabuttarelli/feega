import themeCss from '../../../../../../inspect/src/webview/theme.css?raw';

const SCOPE = '.rui';
const RULE = /([^{}]+)\{([^{}]*)\}/g;
const KEYFRAMES = /@keyframes\s+[\w-]+\s*\{(?:[^{}]*\{[^{}]*\})*\s*\}/g;
const PAGE_SELECTORS = new Set(['html,body', 'html, body', 'body']);
const THEME_ROOTS = new Set([':root', 'body.vscode-dark', 'body.vscode-high-contrast']);

const DARK_HOST = '--vscode-foreground:#cccccc;--vscode-sideBar-background:#181818;--vscode-editor-background:#1f1f1f;--vscode-panel-border:#2b2b2b;--vscode-font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;';

const flat = (selectors: string): string => selectors.replace(/\s+/g, ' ').trim();

const scopeSelector = (selector: string): string => {
  const trimmed = selector.trim();

  return THEME_ROOTS.has(trimmed) ? SCOPE : `${SCOPE} ${trimmed}`;
};

function scopeRules(css: string): string {
  return css.replace(RULE, (_all, selectors: string, body: string) => {
    if (PAGE_SELECTORS.has(flat(selectors))) {
      return '';
    }

    const scoped = selectors.split(',').map(scopeSelector);

    return `${[...new Set(scoped)].join(',')}{${body}}`;
  });
}

export function scopedTheme(): string {
  const keyframes: string[] = [];
  const rules = themeCss.replace(KEYFRAMES, (all) => (keyframes.push(all), ''));

  return `${SCOPE}{${DARK_HOST}}${scopeRules(rules)}${keyframes.join('')}${SCOPE}{color:var(--ui-text);font-family:var(--vscode-font-family);font-size:var(--ui-text-md);line-height:1.4;}`;
}
