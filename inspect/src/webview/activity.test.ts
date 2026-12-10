import { describe, expect, it } from 'vitest';
import { ToHost, type HostMessage } from '../messages';
import { ACTIVITY_SIGNAL, ACTIVITY_THROTTLE_MS, activityAnnouncer } from './activity';

function setup() {
  const posted: unknown[] = [];
  const clock = { now: 1_000_000 };
  const announce = activityAnnouncer({ post: (signal) => void posted.push(signal), now: () => clock.now });

  return { posted, clock, announce };
}

const edit = { kind: ToHost.Edit } as HostMessage;
const selected = { kind: ToHost.Selected, at: null } as HostMessage;
const cursor = { kind: ToHost.Cursor, at: null } as HostMessage;
const ready = { kind: ToHost.Ready } as HostMessage;

describe('the activity signal to the page that frames the editor', () => {
  it('goes out for an edit and for a selection, the input that keeps a sandbox awake', () => {
    const { posted, clock, announce } = setup();

    announce(edit);
    clock.now += ACTIVITY_THROTTLE_MS;
    announce(selected);

    expect(posted).toEqual([ACTIVITY_SIGNAL, ACTIVITY_SIGNAL]);
  });

  it('stays quiet for a pointer move or a plain ready message, which are not work', () => {
    const { posted, announce } = setup();

    announce(cursor);
    announce(ready);

    expect(posted).toEqual([]);
  });

  it('goes out once for a burst of edits', () => {
    const { posted, clock, announce } = setup();

    announce(edit);
    clock.now += ACTIVITY_THROTTLE_MS - 1;
    announce(edit);
    announce(edit);

    expect(posted).toHaveLength(1);
  });

  it('goes out again after the throttle', () => {
    const { posted, clock, announce } = setup();

    announce(edit);
    clock.now += ACTIVITY_THROTTLE_MS;
    announce(edit);

    expect(posted).toHaveLength(2);
  });
});
