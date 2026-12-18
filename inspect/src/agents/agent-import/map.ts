import { uniqueSlug, type AgentDef } from '../agent-def';
import { App, APP_LABEL, type Found } from './found';

export type Providers = { installed: string[]; fallback: string };

const INHERIT = 'inherit';

const PROVIDER_OF: Record<App, string | null> = {
  [App.ClaudeCode]: 'claude',
  [App.Codex]: 'codex',
  [App.Cursor]: 'cursor',
  [App.Copilot]: 'copilot',
  [App.OpenCode]: 'opencode',
  [App.Gemini]: 'gemini',
  [App.Goose]: 'goose',
  [App.Roo]: null,
  [App.Kilo]: null,
  [App.Windsurf]: null,
  [App.OpenHands]: null,
  [App.Agents]: null
};

const oneLine = (text: string): string => text.replace(/\s+/g, ' ').trim();

function providerFor(found: Found, providers: Providers): { provider: string; note?: string } {
  const wanted = PROVIDER_OF[found.app];
  if (wanted === null || providers.installed.includes(wanted)) {
    return { provider: wanted ?? providers.fallback };
  }

  return { provider: providers.fallback, note: `${APP_LABEL[found.app]} is not installed here: runs on ${providers.fallback}.` };
}

export function sourceHash(found: Found): string {
  const text = JSON.stringify([found.name, found.description, found.prompt, found.model, found.tools]);
  let hash = 5381;
  for (let at = 0; at < text.length; at++) {
    hash = ((hash << 5) + hash + text.charCodeAt(at)) | 0;
  }

  return (hash >>> 0).toString(36);
}

export function toAgentDef(found: Found, taken: string[], providers: Providers): AgentDef {
  const { provider, note: where } = providerFor(found, providers);
  const model = found.model && found.model !== INHERIT ? `Model ${found.model} is not used.` : undefined;
  const tools = found.tools?.length ? `Tools ${found.tools.join(', ')} are not enforced.` : undefined;
  const note = oneLine([where, model, tools].filter(Boolean).join(' '));
  const name = oneLine(found.name);

  return {
    slug: uniqueSlug(name, taken),
    name,
    role: oneLine(found.description) || name,
    provider,
    instructions: found.prompt,
    source: found.ref,
    synced: sourceHash(found),
    ...(note && { note })
  };
}
