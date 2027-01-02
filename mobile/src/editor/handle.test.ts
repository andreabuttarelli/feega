import { describe, expect, it } from 'vitest';
import { Haptic, StatusBar } from '../../../packages/app-bridge/src/bridge';
import { handleWeb, type Ports } from './handle';

const ALLOWED = ['https://oh.feega.app', 'https://abcdefghij.feega.cloud'];
const FROM_EDITOR = 'https://abcdefghij.feega.cloud/';

function ports() {
  const seen: string[] = [];
  const port: Ports = {
    ready: () => seen.push('ready'),
    back: () => seen.push('back'),
    haptic: (style) => seen.push(`haptic:${style}`),
    share: (url) => seen.push(`share:${url}`),
    outside: (url) => seen.push(`outside:${url}`),
    statusBar: (style) => seen.push(`bar:${style}`),
    purchase: () => seen.push('purchase'),
    sessionEnded: (back) => seen.push(`ended:${back}`),
    leaveAsked: () => seen.push('asked'), deskSay: () => 0
  };

  return { seen, port };
}

const say = (message: object, from = FROM_EDITOR) => {
  const { seen, port } = ports();
  handleWeb({ raw: JSON.stringify(message), from, allowed: ALLOWED }, port);

  return seen;
};

describe('the editor talks to the app', () => {
  it('runs each message on the matching native action', () => {
    expect(say({ type: 'feega:ready' })).toEqual(['ready']);
    expect(say({ type: 'feega:leave-project' })).toEqual(['back']);
    expect(say({ type: 'feega:haptic', style: Haptic.Save })).toEqual(['haptic:save']);
    expect(say({ type: 'feega:share', url: 'https://oh.feega.app/s/a' })).toEqual(['share:https://oh.feega.app/s/a']);
    expect(say({ type: 'feega:open-external', url: 'https://docs.feega.app' })).toEqual(['outside:https://docs.feega.app']);
    expect(say({ type: 'feega:status-bar', style: StatusBar.Dark })).toEqual(['bar:dark']);
    expect(say({ type: 'feega:purchase' })).toEqual(['purchase']);
    expect(say({ type: 'feega:session-ended', back: 'p=home' })).toEqual(['ended:p=home']);
    expect(say({ type: 'feega:leave-asked' })).toEqual(['asked']);
  });

  it('ignores a page that is not ours', () => {
    expect(say({ type: 'feega:leave-project' }, 'https://evil.example/')).toEqual([]);
    expect(say({ type: 'feega:purchase' }, 'https://evil.example/')).toEqual([]);
  });

  it('ignores what it cannot read', () => {
    const { seen, port } = ports();
    handleWeb({ raw: 'garbage', from: FROM_EDITOR, allowed: ALLOWED }, port);

    expect(seen).toEqual([]);
  });
});
