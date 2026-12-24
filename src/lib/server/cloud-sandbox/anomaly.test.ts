import { describe, expect, it } from 'vitest';
import { Metric, anomaliesOf } from './anomaly';
import { HOUR_MS } from './limits';
import { ProviderKind } from './provider';

const NOW = Date.parse('2026-12-24T09:00:00Z');

const use = (over: Partial<Parameters<typeof anomaliesOf>[0][number]>) => ({ provider: ProviderKind.Agent37, userId: 'ada', orgId: 'org', startedAtMs: NOW - 20 * HOUR_MS, stoppedAtMs: NOW - HOUR_MS, costMicros: 10_000, ...over });

describe('the hours anomaly', () => {
  it('does not flag a reused machine that ran an hour inside a span of nineteen', () => {
    const found = anomaliesOf([use({ durationMs: HOUR_MS })], NOW, {});

    expect(found.filter((one) => one.metric === Metric.Hours)).toEqual([]);
  });

  it('flags a person whose machine really ran more than the threshold', () => {
    const found = anomaliesOf([use({ durationMs: 18 * HOUR_MS })], NOW, {});

    expect(found.filter((one) => one.metric === Metric.Hours)).toHaveLength(1);
  });
});
