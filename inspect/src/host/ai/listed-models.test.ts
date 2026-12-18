import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ConfigCategory } from './agent-session';
import { codexListed, listedSwitch, onlyListed } from './listed-models';

const models = { id: 'model', name: 'Model', category: ConfigCategory.Model, current: 'gpt-5.6-sol', values: [{ id: 'gpt-5.6-sol', name: '5.6 Sol' }, { id: 'gpt-6-luna', name: '6 Luna' }, { id: 'gpt-5.6-luna', name: '5.6 Luna' }] } as never;
const LISTED = ['gpt-6-luna', 'gpt-5.6-luna'];

const home = (auth: object, cache: object | null) => {
  const dir = mkdtempSync(join(tmpdir(), 'codex-home-'));
  writeFileSync(join(dir, 'auth.json'), JSON.stringify(auth));
  if (cache) {
    writeFileSync(join(dir, 'models_cache.json'), JSON.stringify(cache));
  }

  return dir;
};

const CACHE = { models: [{ slug: 'gpt-reserve', visibility: 'hide' }, { slug: 'gpt-6-luna', visibility: 'list' }, { slug: 'gpt-5.6-luna', visibility: 'list' }] };

describe('listed models', () => {
  it('switches off a model the account does not list', () => {
    expect(listedSwitch([models], LISTED)).toEqual({ id: 'model', value: 'gpt-6-luna', name: '6 Luna' });
  });

  it('keeps a model the account lists', () => {
    expect(listedSwitch([{ ...(models as object), current: 'gpt-6-luna' } as never], LISTED)).toBeNull();
  });

  it('shows only listed models', () => {
    const [shown] = onlyListed([models], LISTED);

    expect(shown.values.map((v) => v.id)).toEqual(LISTED);
  });

  it('leaves everything alone without a list', () => {
    expect(onlyListed([models], null)).toEqual([models]);
    expect(listedSwitch([models], null)).toBeNull();
  });

  it('lists the models for a ChatGPT login', () => {
    expect(codexListed(home({ auth_mode: 'chatgpt' }, CACHE))).toEqual(LISTED);
  });

  it('lists nothing for an API key login', () => {
    expect(codexListed(home({ auth_mode: 'apikey' }, CACHE))).toBeNull();
  });

  it('lists nothing without a model cache', () => {
    expect(codexListed(home({ auth_mode: 'chatgpt' }, null))).toBeNull();
  });
});
