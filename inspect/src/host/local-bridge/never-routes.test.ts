import { describe, expect, it, vi } from 'vitest';
import { NeverWhere } from '../../never-again/never-again';
import { neverRoutes } from './never-routes';

describe('the never-again bridge route', () => {
  it('passes the text to the host store as said in chat', async () => {
    const entry = { id: 'n1', text: 'Never suggest popups', at: 10, where: NeverWhere.Chat };
    const add = vi.fn(async () => entry);

    const out = await neverRoutes({ add })['/never-again/add'](new URLSearchParams(), { text: 'Never suggest popups' });

    expect(add).toHaveBeenCalledWith({ text: 'Never suggest popups', where: NeverWhere.Chat });
    expect(out).toEqual({ ok: true, entry });
  });

  it('refuses a call without text', async () => {
    const add = vi.fn();

    const out = (await neverRoutes({ add })['/never-again/add'](new URLSearchParams(), { text: '   ' })) as { ok: boolean };

    expect(out.ok).toBe(false);
    expect(add).not.toHaveBeenCalled();
  });
});
