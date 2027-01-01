import { expect, it, vi } from 'vitest';

const saved = new Map<string, string>([['feega.last-models', '{"codex":"GPT 6"}']]);

vi.mock('../persisted', () => ({ persisted: { get: async (key: string) => saved.get(key) ?? null, set: async (key: string, value: string) => void saved.set(key, value) } }));

const { lastModels, rememberModel } = await import('./last-models');

it('remembers the last model of each provider and keeps the others', async () => {
  await rememberModel('claude', 'Opus 5.6');

  expect(lastModels()).toEqual({ codex: 'GPT 6', claude: 'Opus 5.6' });
  expect(JSON.parse(saved.get('feega.last-models')!)).toEqual({ codex: 'GPT 6', claude: 'Opus 5.6' });
});
