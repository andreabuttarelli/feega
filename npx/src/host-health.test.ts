import { EventEmitter } from 'node:events';
import { expect, it } from 'vitest';
import { HEALTH_HOST_ENV, HealthEvent, healthOf } from '../../inspect/src/host/health-line';
import { hostHealth } from './host-health';

const PRIVATE = 'cannot read /Users/ana/site.ts';

function setup() {
  const lines: string[] = [];
  const complaints: string[] = [];
  const events = new EventEmitter();
  const watch = hostHealth({ env: { [HEALTH_HOST_ENV]: '1' }, print: (line) => void lines.push(line), complain: (line) => void complaints.push(line), events: events as never });

  return { watch, events, complaints, told: () => lines.map(healthOf), lines };
}

it('tells the app which message failed, without the words of the error', () => {
  const { watch, told, lines } = setup();

  watch.failed('board-ask', new Error(PRIVATE));

  expect(told()[0]).toMatchObject({ event: HealthEvent.HandlerFailed, data: { message: 'board-ask', name: 'Error' } });
  expect(lines.join('')).not.toContain('/Users');
});

it('takes a rejection nobody waited for, so it does not end the host', () => {
  const { events, told, complaints } = setup();

  expect(events.emit('unhandledRejection', new Error(PRIVATE))).toBe(true);

  expect(told()[0]).toMatchObject({ event: HealthEvent.Rejected });
  expect(complaints[0]).toContain(PRIVATE);
});
