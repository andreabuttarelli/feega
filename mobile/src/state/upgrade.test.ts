import { describe, expect, it } from 'vitest';
import { UpgradePhase, type Upgrade } from '../transport/types';
import { lineOf } from './upgrade';

const NEW = { id: 'opus', name: 'Opus 5.6' };

describe('the model upgrade line', () => {
  it('offers the newer model', () => {
    expect(lineOf({ phase: UpgradePhase.Offered, to: NEW }, 'claude', new Set())).toEqual({ text: 'Opus 5.6 is available', action: 'Switch', dismissible: true, key: 'claude:opus' });
  });

  it('says it waits for the reply to end', () => {
    expect(lineOf({ phase: UpgradePhase.Waiting, to: NEW }, 'claude', new Set())).toMatchObject({ text: 'Switching when this reply ends', action: null });
  });

  it('says it is switching', () => {
    expect(lineOf({ phase: UpgradePhase.Switching, to: NEW }, 'claude', new Set())).toMatchObject({ text: 'Switching to Opus 5.6', action: null });
  });

  it('offers a retry with the reason after a failure', () => {
    expect(lineOf({ phase: UpgradePhase.Failed, to: NEW, reason: 'no access' }, 'claude', new Set())).toMatchObject({ text: 'Could not switch to Opus 5.6: no access', action: 'Retry' });
  });

  it('shows nothing when there is no offer, no target, or it was dismissed', () => {
    expect(lineOf({ phase: UpgradePhase.None }, 'claude', new Set())).toBeNull();
    expect(lineOf({ phase: UpgradePhase.Offered } as Upgrade, 'claude', new Set())).toBeNull();
    expect(lineOf({ phase: UpgradePhase.Offered, to: NEW }, 'claude', new Set(['claude:opus']))).toBeNull();
  });
});
