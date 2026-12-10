import { describe, expect, it, vi } from 'vitest';

const ADA = { userId: 'ada', name: 'Ada', role: 'editor' as const };

describe('who is behind an editor socket', () => {
  it('a visitor enrolled in the process that holds the share is known to the editor running in another process', async () => {
    const shareProcess = await import('./visitor-registry');
    vi.resetModules();
    const editorProcess = await import('./visitor-registry');

    const { header } = shareProcess.enroll(ADA);

    expect(editorProcess.standingOf(header)).toEqual({ standing: editorProcess.Standing.Visitor, visitor: ADA });
  });

  it('in the process that holds the share, a role the host gives later is followed', async () => {
    const { enroll, standingOf } = await import('./visitor-registry');
    const visitor = { ...ADA, role: 'viewer' as const };
    const { header } = enroll(visitor);

    visitor.role = 'editor';

    expect(standingOf(header)).toMatchObject({ visitor: { role: 'editor' } });
  });

  it('a context nobody made is unknown, and a missing one is the host', async () => {
    const { Standing, standingOf } = await import('./visitor-registry');

    expect(standingOf('not-an-enrolled-context').standing).toBe(Standing.Unknown);
    expect(standingOf(['a', 'b']).standing).toBe(Standing.Unknown);
    expect(standingOf(undefined).standing).toBe(Standing.Host);
  });
});
