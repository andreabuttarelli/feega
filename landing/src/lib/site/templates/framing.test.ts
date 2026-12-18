import { describe, expect, it } from 'vitest';
import vercel from '../../../../vercel.json';
import { previewPath } from './paths';

const FRAME_POLICY = /frame-ancestors ([^;]+)/;
const STUDIO_ORIGIN = 'https://oh.feega.app';
const SELF = "'self'";

type HeaderRule = { source: string; headers: { key: string; value: string }[] };

function framingSources(path: string): string[] {
  const rules = vercel.headers as HeaderRule[];

  return rules
    .filter((rule) => new RegExp(`^${rule.source}$`).test(path))
    .flatMap((rule) => rule.headers)
    .filter((header) => header.key === 'Content-Security-Policy')
    .flatMap((header) => (FRAME_POLICY.exec(header.value)?.[1] ?? '').split(' '));
}

describe('who may frame the landing', () => {
  it('a template preview can be framed by the template page on the same origin', () => {
    expect(framingSources(previewPath('landing'))).toContain(SELF);
  });

  it('the editor can still frame the landing', () => {
    expect(framingSources(previewPath('landing'))).toContain(STUDIO_ORIGIN);
  });
});
