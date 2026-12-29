import { PassThrough } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { deskLink } from './desk';
import { peersIn, peersLine, reachedLine, reachIn, secretLine } from './desk-lines';

const KEY = '0123456789abcdef';

describe('the lines between a project and the desktop app', () => {
  it('has no way out until the desktop app gives a secret', async () => {
    const printed: string[] = [];
    const desk = deskLink((line) => void printed.push(line));
    desk.listen(new PassThrough());

    expect(desk.present()).toBe(false);
    expect(await desk.reach(KEY)).toBeNull();
    expect(printed).toEqual([]);
  });

  it('asks once for a project and hands the answer to everyone waiting', async () => {
    const input = new PassThrough();
    const printed: string[] = [];
    const desk = deskLink((line) => void printed.push(line));
    desk.listen(input);
    input.write(secretLine('s'));
    await new Promise((resolve) => setImmediate(resolve));

    const both = Promise.all([desk.reach(KEY), desk.reach(KEY)]);
    input.write(reachedLine({ key: KEY, url: 'http://127.0.0.1:1/', secret: 'b' }));

    expect((await both).map((at) => at?.secret)).toEqual(['b', 'b']);
    expect(printed.map(reachIn)).toEqual([KEY]);
    expect(desk.secret()).toBe('s');
  });

  it('gives up when the desktop app cannot open it, or never answers', async () => {
    const input = new PassThrough();
    const desk = deskLink(() => undefined, 20);
    desk.listen(input);
    input.write(secretLine('s'));
    await new Promise((resolve) => setImmediate(resolve));

    const refused = desk.reach(KEY);
    input.write(reachedLine({ key: KEY, url: null, secret: '' }));
    expect(await refused).toBeNull();
    expect(await desk.reach(KEY)).toBeNull();
  });

  it('reads the number of connections', () => {
    expect(peersIn(peersLine(2).trim())).toBe(2);
    expect(peersIn('feega: started')).toBeNull();
  });
});
