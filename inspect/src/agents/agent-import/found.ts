export enum App {
  ClaudeCode = 'claude-code',
  Codex = 'codex',
  Cursor = 'cursor',
  Copilot = 'copilot',
  OpenCode = 'opencode',
  Gemini = 'gemini',
  Goose = 'goose',
  Roo = 'roo',
  Kilo = 'kilo',
  Windsurf = 'windsurf',
  OpenHands = 'openhands',
  Agents = 'agents-md'
}

export enum Scope {
  Repo = 'repo',
  User = 'user'
}

export type Draft = { key?: string; name: string; description: string; prompt: string; model?: string; tools?: string[] };

export type Found = Draft & { ref: string; app: App; scope: Scope };

export type FoundView = { ref: string; app: App; appLabel: string; scope: Scope; name: string; description: string; prompt: string; model?: string; tools?: string[] };

export const APP_LABEL: Record<App, string> = {
  [App.ClaudeCode]: 'Claude Code',
  [App.Codex]: 'Codex',
  [App.Cursor]: 'Cursor',
  [App.Copilot]: 'Copilot',
  [App.OpenCode]: 'OpenCode',
  [App.Gemini]: 'Gemini CLI',
  [App.Goose]: 'Goose',
  [App.Roo]: 'Roo Code',
  [App.Kilo]: 'Kilo Code',
  [App.Windsurf]: 'Windsurf',
  [App.OpenHands]: 'OpenHands',
  [App.Agents]: 'AGENTS.md'
};

export const USER_REF_PREFIX = '~/';
export const KEY_SEPARATOR = '#';

export const viewOf = (found: Found): FoundView => ({ ref: found.ref, app: found.app, appLabel: APP_LABEL[found.app], scope: found.scope, name: found.name, description: found.description, prompt: found.prompt, ...(found.model && { model: found.model }), ...(found.tools?.length && { tools: found.tools }) });
