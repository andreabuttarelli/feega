import { describe, expect, it } from 'vitest';
import { Phase } from '../host/ai/model-upgrade';
import { LineAction, dismissKey, lineOf } from './upgrade-line';

const TO = { id: 'opus', name: 'Opus 5.6' };
const NONE = new Set<string>();

describe('the upgrade line', () => {
  it('offers the switch', () => {
    expect(lineOf({ phase: Phase.Offered, to: TO }, 'claude', NONE)).toMatchObject({ text: 'Opus 5.6 is available ·', action: LineAction.Switch, dismissible: true });
  });

  it('says the switch happens when the reply ends, with nothing to click', () => {
    expect(lineOf({ phase: Phase.Waiting, to: TO }, 'claude', NONE)).toMatchObject({ text: 'Switching when this reply ends', action: null, dismissible: false });
  });

  it('gives the reason and a retry when it failed', () => {
    expect(lineOf({ phase: Phase.Failed, to: TO, reason: 'offline' }, 'claude', NONE)).toMatchObject({ text: 'Could not switch to Opus 5.6: offline ·', action: LineAction.Retry });
  });

  it('shows nothing once done or when there is nothing to offer', () => {
    expect(lineOf({ phase: Phase.Done, to: TO }, 'claude', NONE)).toBeNull();
    expect(lineOf({ phase: Phase.None }, 'claude', NONE)).toBeNull();
  });

  it('stays quiet for a dismissed model, and offers the next one', () => {
    const dismissed = new Set([dismissKey('claude', 'opus')]);

    expect(lineOf({ phase: Phase.Offered, to: TO }, 'claude', dismissed)).toBeNull();
    expect(lineOf({ phase: Phase.Offered, to: { id: 'opus-6', name: 'Opus 6' } }, 'claude', dismissed)).not.toBeNull();
  });
});
