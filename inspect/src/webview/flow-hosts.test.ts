import { describe, expect, it } from 'vitest';
import { StepKind, type Flow } from '../host/flow-record';
import { hostedOrigins } from './flow-hosts';

const step = (url: string) => ({ url, kind: StepKind.Click, label: 'x', src: null, rect: null, image: '' });
const flow = (start: string, ...urls: string[]): Flow => ({ name: 'F', slug: 'f', start, viewport: { w: 1, h: 1 }, steps: urls.map(step) });
const HOSTS = ['app.example', 'www.example'];

describe('the origins a flow needs served', () => {
  it('lists the mapped hosts its steps visit, once', () => {
    const flows = [flow('/pricing', '/pricing', 'https://app.example/login', 'https://app.example/dashboard'), flow('/', 'https://www.example/pricing')];

    expect(hostedOrigins(flows, HOSTS)).toEqual(['https://app.example', 'https://www.example']);
  });

  it('counts the start of a flow', () => {
    expect(hostedOrigins([flow('https://app.example/login', '/x')], HOSTS)).toEqual(['https://app.example']);
  });

  it('skips pages of the project itself and sites no project stands for', () => {
    expect(hostedOrigins([flow('/', '/pricing', 'https://stripe.com/pay')], HOSTS)).toEqual([]);
  });

  it('is empty when the workspace maps no host', () => {
    expect(hostedOrigins([flow('/', 'https://app.example/login')], [])).toEqual([]);
  });
});
