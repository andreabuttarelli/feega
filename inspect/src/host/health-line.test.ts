import { expect, it } from 'vitest';
import { HealthEvent, healthLine, healthOf, traceOf } from './health-line';

it('carries an event from the host to the app', () => {
  const health = { event: HealthEvent.Stalled, data: { ms: 4200 } };

  expect(healthOf(healthLine(health))).toEqual(health);
  expect(healthOf('feega: editor ready on http://127.0.0.1:4100/')).toBeNull();
  expect(healthOf('feega-health {"event":"other"}')).toBeNull();
});

it('says where an error was thrown without its message, a folder or a user name', () => {
  const error = Object.assign(new Error('cannot read /Users/ana/secret/site.ts'), { code: 'ENOENT', stack: 'Error: cannot read /Users/ana/secret/site.ts\n    at readPage (/Users/ana/secret/npx/cli.cjs:12:4)\n    at /Users/ana/secret/npx/cli.cjs:90:1' });

  expect(traceOf(error)).toEqual({ name: 'Error', code: 'ENOENT', at: ['readPage cli.cjs:12:4', 'anonymous cli.cjs:90:1'] });
});
