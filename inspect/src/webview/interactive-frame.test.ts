import { describe, expect, it } from 'vitest';
import { ASK_MAX, FrameCall, STATE_MAX, frameDoc, parseFrameCall } from './interactive-frame';

const base = { html: '<b id="t">hi</b>', css: 'b{color:red}', js: 'feega.ready(function(){})', data: { plans: [{ name: 'Pro' }] }, state: { seats: 3 }, tokens: { bg: '#141414', text: '#eee' }, id: 'f1' };

describe('the document of an interactive card', () => {
  it('allows no network, no frames and no forms, only its own script and style', () => {
    const csp = frameDoc(base).match(/Content-Security-Policy" content="([^"]+)"/)![1];

    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("script-src 'unsafe-inline'");
    expect(csp).not.toMatch(/connect-src (?!'none')/);
    expect(csp).toContain("form-action 'none'");
    expect(csp).toContain("frame-src 'none'");
  });

  it('gives the card its data and its state, and only those', () => {
    const doc = frameDoc(base);

    expect(doc).toContain('"plans":[{"name":"Pro"}]');
    expect(doc).toContain('"seats":3');
  });

  it('cannot be broken out of by data that looks like a closing script tag', () => {
    const doc = frameDoc({ ...base, data: { x: [{ a: '</script><img src=x onerror=alert(1)>' }] } });

    expect(doc.match(/<\/script>/g)).toHaveLength(2);
    expect(doc).not.toContain('</script><img');
  });

  it('hands over Feega light or dark tokens as css variables', () => {
    expect(frameDoc(base)).toContain('--feega-bg:#141414');
    expect(frameDoc(base)).toContain('--feega-text:#eee');
  });

  it('keeps the script of the card in a script of its own, apart from the bridge', () => {
    expect(frameDoc(base).match(/<script>/g)).toHaveLength(2);
  });
});

describe('what a card may ask of Feega', () => {
  const call = (value: Record<string, unknown>) => parseFrameCall({ feega: 'f1', ...value }, 'f1');

  it('keeps a small state of its own', () => {
    expect(call({ call: FrameCall.State, value: { seats: 5 } })).toEqual({ call: FrameCall.State, value: { seats: 5 } });
    expect(call({ call: FrameCall.State, value: 'x'.repeat(STATE_MAX + 1) })).toBeNull();
  });

  it('asks Feego by putting words in the chat input', () => {
    expect(call({ call: FrameCall.Ask, text: 'Raise the Pro price to 25' })).toEqual({ call: FrameCall.Ask, text: 'Raise the Pro price to 25' });
    expect(call({ call: FrameCall.Ask, text: 'x'.repeat(ASK_MAX + 1) })).toBeNull();
    expect(call({ call: FrameCall.Ask, text: '   ' })).toBeNull();
  });

  it('opens a page or a tab of the project, and nothing else', () => {
    expect(call({ call: FrameCall.Open, kind: 'page', id: 'pricing' })).toEqual({ call: FrameCall.Open, kind: 'page', id: 'pricing' });
    expect(call({ call: FrameCall.Open, kind: 'view', id: 'leads' })).toEqual({ call: FrameCall.Open, kind: 'view', id: 'leads' });
    expect(call({ call: FrameCall.Open, kind: 'url', id: 'https://evil.test' })).toBeNull();
    expect(call({ call: FrameCall.Open, kind: 'page', id: '../../etc/passwd' })).toBeNull();
  });

  it('reports the height it needs', () => {
    expect(call({ call: FrameCall.Resize, height: 300 })).toEqual({ call: FrameCall.Resize, height: 300 });
    expect(call({ call: FrameCall.Resize, height: 99999 })).toEqual({ call: FrameCall.Resize, height: 800 });
  });

  it('ignores a message that is not for this frame, or that makes no sense', () => {
    expect(parseFrameCall({ feega: 'other', call: FrameCall.Ask, text: 'hi' }, 'f1')).toBeNull();
    expect(parseFrameCall('hello', 'f1')).toBeNull();
    expect(parseFrameCall(null, 'f1')).toBeNull();
    expect(call({ call: 'delete-everything' })).toBeNull();
  });

  it('runs under a page policy that only allows scripts with its nonce', () => {
    const doc = frameDoc({ ...base, nonce: 'abc123' });

    expect(doc.match(/<script nonce="abc123">/g)).toHaveLength(2);
    expect(doc.match(/Content-Security-Policy" content="([^"]+)"/)![1]).toContain("script-src 'nonce-abc123'");
  });
});
