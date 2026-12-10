import { describe, expect, it } from 'vitest';
import { activityReceiver } from './activity-receiver';

const FRAME = {};
const ORIGIN = 'https://abc.feega.link';

function setup() {
  const posted: string[] = [];
  const handle = activityReceiver({ origin: ORIGIN, frame: () => FRAME, report: () => void posted.push('activity') });

  return { posted, handle };
}

const event = (over: Record<string, unknown> = {}) => ({ origin: ORIGIN, source: FRAME, data: { feega: 'feega:activity' }, ...over }) as never;

describe('the activity receiver', () => {
  it('reports activity from the editor frame at the relay origin', () => {
    const { posted, handle } = setup();

    handle(event());

    expect(posted).toEqual(['activity']);
  });

  it('ignores another origin, another window, and any other message', () => {
    const { posted, handle } = setup();

    handle(event({ origin: 'https://evil.example' }));
    handle(event({ source: {} }));
    handle(event({ data: { feega: 'other' } }));
    handle(event({ data: 'feega:activity' }));
    handle(event({ data: null }));

    expect(posted).toEqual([]);
  });
});
