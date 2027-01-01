import { describe, expect, it } from 'vitest';
import type { VisitorInfo } from '../../../../packages/share-protocol/src/frame';
import { ToHost, ToView } from '../../messages';
import { editGate } from './gate';
import { ownerMayHear, ownerMaySay, Standing } from './standing';
import { viewForVisitor } from './view-filter';

const ORIGIN = 'https://abcdefghij.sessions.test';
const WEB = 'https://web.test';
const owner = { userId: 'ada', name: 'Ada', role: 'editor' as const };
const viewer = { userId: 'v', name: 'Vera', role: 'viewer' as const };
const plans = {
  kind: ToView.Plans,
  plans: [{ agent: 'opencode', label: 'OpenCode', way: 'key', state: 'waiting', url: 'https://opencode.ai/auth', code: null, problem: null }]
};

describe('OpenCode key through the share gates', () => {
  it('lets only the owner send plan-code and plans rows', () => {
    expect(ownerMaySay(ToHost.PlanCode)).toBe(true);
    expect(ownerMayHear(ToView.Plans)).toBe(true);
    expect(editGate().check(owner, { kind: ToHost.PlanCode, agent: 'opencode', code: 'sk-person-key-123456' }, Standing.Owner)).toEqual({ ok: true });
    expect(editGate().check(viewer, { kind: ToHost.PlanCode, agent: 'opencode', code: 'sk-person-key-123456' }, Standing.Viewer).ok).toBe(false);
  });

  it('shows plans with way key to the owner and never to a visitor', () => {
    const text = JSON.stringify(plans);

    expect(viewForVisitor(text, ORIGIN, owner as VisitorInfo, WEB, undefined, Standing.Owner).text).toBe(text);
    expect(viewForVisitor(text, ORIGIN, viewer as VisitorInfo, WEB, undefined, Standing.Viewer).text).toBeNull();
  });
});
