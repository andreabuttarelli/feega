export const PRICING_PAGE = 'https://platform.claude.com/docs/en/about-claude/pricing';

export const PRICING_FETCHED_ON = '2026-12-22';

export type PublishedPrice = { models: string[]; input: number; write5m: number; write1h: number; read: number; output: number; longPrompt?: { input: number; write5m: number; write1h: number; read: number; output: number } };

export const PUBLISHED_PRICES: readonly PublishedPrice[] = [
  { models: ['claude-opus-5-6'], input: 4, write5m: 5, write1h: 8, read: 0.2, output: 20 },
  { models: ['claude-opus-5-5'], input: 4, write5m: 5, write1h: 8, read: 0.2, output: 20 },
  { models: ['claude-sonnet-5-6'], input: 2, write5m: 2.5, write1h: 4, read: 0.1, output: 10 },
  { models: ['claude-sonnet-5-5'], input: 2, write5m: 2.5, write1h: 4, read: 0.1, output: 10 },
  { models: ['claude-sonnet-5'], input: 2, write5m: 2.5, write1h: 4, read: 0.2, output: 10 },
  { models: ['claude-haiku-5-5'], input: 0.1, write5m: 0.125, write1h: 0.2, read: 0.01, output: 0.5, longPrompt: { input: 0.5, write5m: 0.625, write1h: 1, read: 0.05, output: 2.5 } },
  { models: ['claude-haiku-4-5'], input: 1, write5m: 1.25, write1h: 2, read: 0.1, output: 5 }
];
