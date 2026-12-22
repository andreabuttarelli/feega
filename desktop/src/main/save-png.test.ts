import { describe, expect, it, vi } from 'vitest';
import { savePng, saveAskOf } from './save-png';

const PNG = Buffer.from('png').toString('base64');

const deps = (chosen: string | null) => ({ downloads: () => '/home/me/Downloads', choose: vi.fn().mockResolvedValue(chosen), write: vi.fn().mockResolvedValue(undefined) });

describe('saving a picture', () => {
  it('offers the Downloads folder and writes where the person chose', async () => {
    const d = deps('/home/me/Desktop/frame.png');

    expect(await savePng({ name: 'frame@2x.png', png: PNG }, d)).toBe('/home/me/Desktop/frame.png');
    expect(d.choose).toHaveBeenCalledWith('/home/me/Downloads/frame@2x.png');
    expect(d.write).toHaveBeenCalledWith('/home/me/Desktop/frame.png', Buffer.from('png'));
  });

  it('writes nothing when the person cancels', async () => {
    const d = deps(null);

    expect(await savePng({ name: 'frame@1x.png', png: PNG }, d)).toBeNull();
    expect(d.write).not.toHaveBeenCalled();
  });

  it('takes only a plain png name', () => {
    expect(saveAskOf({ name: '../../etc/passwd', png: PNG })).toBeNull();
    expect(saveAskOf({ name: 'a.exe', png: PNG })).toBeNull();
    expect(saveAskOf({ name: 'a.png', png: '' })).toBeNull();
    expect(saveAskOf(null)).toBeNull();
  });
});
