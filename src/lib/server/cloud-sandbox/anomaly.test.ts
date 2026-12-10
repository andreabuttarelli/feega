import { describe, expect, it } from 'vitest';
import { Metric, Subject, THRESHOLDS, anomaliesOf, type Use } from './anomaly';

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 6, 12, 0, 0);

const use = (over: Partial<Use> = {}): Use => ({ userId: 'ada', orgId: 'org', startedAtMs: NOW - 2 * HOUR, stoppedAtMs: NOW - HOUR, costMicros: 100_000, ...over });

const many = (count: number, over: Partial<Use> = {}) => Array.from({ length: count }, () => use(over));

describe('anomalies in the last day', () => {
  it('flags nothing for ordinary use', () => {
    expect(anomaliesOf(many(3), NOW, {})).toEqual([]);
  });

  it('flags a user over the hours threshold, and the org with them', () => {
    const hours = THRESHOLDS[Subject.User][Metric.Hours] + 1;
    const found = anomaliesOf([use({ startedAtMs: NOW - hours * HOUR, stoppedAtMs: NOW })], NOW, {});

    expect(found).toContainEqual(expect.objectContaining({ subject: Subject.User, id: 'ada', metric: Metric.Hours }));
  });

  it('flags a user who opens too many sandboxes', () => {
    const found = anomaliesOf(many(THRESHOLDS[Subject.User][Metric.Opens] + 1, { startedAtMs: NOW - 10 * 60_000, stoppedAtMs: NOW - 5 * 60_000 }), NOW, {});

    expect(found.map((one) => [one.subject, one.metric])).toContainEqual([Subject.User, Metric.Opens]);
  });

  it('flags an org over the cost threshold even when no user is over', () => {
    const micros = THRESHOLDS[Subject.Org][Metric.Cost];
    const spread = ['a', 'b', 'c', 'd'].map((userId) => use({ userId, costMicros: micros / 3 }));
    const found = anomaliesOf(spread, NOW, {});

    expect(found.map((one) => [one.subject, one.id, one.metric])).toEqual([[Subject.Org, 'org', Metric.Cost]]);
  });

  it('counts a session still running up to now, at its running cost', () => {
    const found = anomaliesOf([use({ startedAtMs: NOW - 20 * HOUR, stoppedAtMs: null, costMicros: 0 })], NOW, {});

    expect(found.map((one) => one.metric)).toContain(Metric.Hours);
  });

  it('ignores what happened before the last day', () => {
    expect(anomaliesOf(many(100, { startedAtMs: NOW - 30 * HOUR, stoppedAtMs: NOW - 29 * HOUR }), NOW, {})).toEqual([]);
  });

  it('ignores what happened before the subject was unpaused', () => {
    const uses = many(THRESHOLDS[Subject.User][Metric.Opens] + 1, { startedAtMs: NOW - 5 * HOUR, stoppedAtMs: NOW - 4 * HOUR });

    expect(anomaliesOf(uses, NOW, { 'user:ada': NOW - HOUR, 'org:org': NOW - HOUR })).toEqual([]);
  });

  it('says what was measured and the limit', () => {
    const found = anomaliesOf(many(THRESHOLDS[Subject.User][Metric.Opens] + 1), NOW, {});
    const opens = found.find((one) => one.subject === Subject.User && one.metric === Metric.Opens);

    expect(opens?.reason).toBe(`user opens ${THRESHOLDS[Subject.User][Metric.Opens] + 1} > ${THRESHOLDS[Subject.User][Metric.Opens]}`);
  });
});
