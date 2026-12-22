import { homedir } from 'node:os';
import { describe, expect, it } from 'vitest';
import { feegaHome } from './feega-home';

describe('feegaHome', () => {
  it('is the user home when FEEGA_HOME is not set', () => {
    expect(feegaHome({})).toBe(homedir());
  });

  it('is FEEGA_HOME when it is set', () => {
    expect(feegaHome({ FEEGA_HOME: '/tmp/feega-test-home' })).toBe('/tmp/feega-test-home');
  });

  it('is the user home when FEEGA_HOME is empty', () => {
    expect(feegaHome({ FEEGA_HOME: '' })).toBe(homedir());
  });
});
