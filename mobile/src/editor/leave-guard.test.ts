import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const editor = readFileSync(new URL('../../app/editor.tsx', import.meta.url), 'utf8');

describe('the editor screen guards leaving', () => {
  it('uses the hook that native stacks honour, not a beforeRemove listener', () => {
    expect(editor).toContain('usePreventRemove(phase === Phase.Ready');
    expect(editor).not.toContain('beforeRemove');
  });

  it('lets the person go only through the asked path', () => {
    expect(editor).toContain('stopPrevent.current();');
  });
});
