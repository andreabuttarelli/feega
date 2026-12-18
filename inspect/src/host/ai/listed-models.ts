import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { ConfigCategory, type ConfigView } from './agent-session';
import type { ModelSwitch } from './model-fallback';

const CHATGPT_LOGIN = 'chatgpt';
const LISTED_VISIBILITY = 'list';

type Json = { auth_mode?: string; models?: { slug: string; visibility: string }[] };

const readJson = (path: string): Json | null => {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as Json;
  } catch {
    return null;
  }
};

export const codexHome = (): string => process.env.CODEX_HOME ?? join(homedir(), '.codex');

export function codexListed(home: string = codexHome()): string[] | null {
  if (readJson(join(home, 'auth.json'))?.auth_mode !== CHATGPT_LOGIN) {
    return null;
  }
  const slugs = readJson(join(home, 'models_cache.json'))?.models?.filter((m) => m.visibility === LISTED_VISIBILITY).map((m) => m.slug);

  return slugs?.length ? slugs : null;
}

export function onlyListed(configs: ConfigView[], listed: string[] | null): ConfigView[] {
  if (!listed) {
    return configs;
  }

  return configs.map((config) => {
    const shown = config.values.filter((value) => listed.includes(value.id));

    return config.category === ConfigCategory.Model && shown.length ? { ...config, values: shown } : config;
  });
}

export function listedSwitch(configs: ConfigView[], listed: string[] | null): ModelSwitch | null {
  const models = configs.find((config) => config.category === ConfigCategory.Model);
  if (!listed || !models || listed.includes(models.current)) {
    return null;
  }
  const next = models.values.find((value) => listed.includes(value.id));

  return next ? { id: models.id, value: next.id, name: next.name } : null;
}
