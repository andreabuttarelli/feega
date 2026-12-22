import themeCss from '../../../../../../inspect/src/webview/theme.css?raw';

export const EDITOR_CLASS = 'feega-editor';

const VARIABLES_END = 'html,\nbody {';

const DARK_HOST = `.${EDITOR_CLASS}{--vscode-editor-background:#1f1f1f;--vscode-foreground:#cccccc;--vscode-sideBar-background:#181818;--vscode-panel-border:#2b2b2b;--vscode-focusBorder:#0078d4;--vscode-font-family:-apple-system,system-ui,sans-serif;font-family:var(--vscode-font-family);font-size:var(--ui-text-md);color:var(--ui-text)}`;

const scoped = themeCss
  .slice(0, themeCss.indexOf(VARIABLES_END))
  .replace(':root {', `.${EDITOR_CLASS} {`)
  .replace('body.vscode-dark,\nbody.vscode-high-contrast {', `.${EDITOR_CLASS} {`);

export const EDITOR_THEME_CSS = `${DARK_HOST}${scoped}`;
