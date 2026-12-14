import { describe, expect, it } from 'vitest';
import { visitorPolicy } from './visitor-policy';

describe('visitorPolicy', () => {
  it('keeps the policy of the app, lets the bridge run, and lets the editor frame the page', () => {
    expect(visitorPolicy("default-src 'none'; script-src 'nonce-abc'; frame-ancestors 'none'; img-src https:")).toBe("default-src 'none'; script-src 'nonce-abc' 'self'; img-src https:");
  });

  it('adds the bridge to the default when the app names no script source', () => {
    expect(visitorPolicy("default-src https://cdn.example")).toBe("default-src https://cdn.example 'self'");
  });

  it('leaves a policy that already allows the page origin as it is', () => {
    expect(visitorPolicy("script-src 'self' https://cdn.example")).toBe("script-src 'self' https://cdn.example");
  });

  it('keeps a policy that never limits scripts', () => {
    expect(visitorPolicy('img-src https:; frame-ancestors https://a.example')).toBe('img-src https:');
  });
});
