import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TRACE_CATEGORIES, diagnosticsLog, layerBordersWanted, traceFileName } from './trace-log';

describe('diagnostics', () => {
  it('asks for the compositor, viz, gpu and memory categories', () => {
    expect(TRACE_CATEGORIES).toEqual(['cc', 'viz', 'gpu', 'disabled-by-default-cc.debug', 'disabled-by-default-memory-infra']);
  });

  it('shows layer borders only when FEEGA_LAYER_BORDERS is 1', () => {
    expect(layerBordersWanted({ FEEGA_LAYER_BORDERS: '1' })).toBe(true);
    expect(layerBordersWanted({ FEEGA_LAYER_BORDERS: '0' })).toBe(false);
    expect(layerBordersWanted({})).toBe(false);
  });

  it('names a trace file after its start time without characters a path dislikes', () => {
    expect(traceFileName(new Date('2026-12-21T10:20:30.456Z'))).toBe('feega-trace-2026-12-21T10-20-30.json');
  });

  it('appends one timestamped line per entry to the log', () => {
    const dir = mkdtempSync(join(tmpdir(), 'feega-diag-'));
    const log = diagnosticsLog(dir, () => new Date('2026-12-21T10:20:30.000Z'));
    log('child-process-gone', { type: 'GPU', reason: 'oom' });
    log('gpu', { vendor: 'apple' });
    const lines = readFileSync(join(dir, 'diagnostics.log'), 'utf8').trim().split('\n');
    expect(lines).toEqual(['2026-12-21T10:20:30.000Z child-process-gone {"type":"GPU","reason":"oom"}', '2026-12-21T10:20:30.000Z gpu {"vendor":"apple"}']);
  });
});
