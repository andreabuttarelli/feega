import { PassThrough } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { deskLink } from './desk';
import { peersIn, peersLine, reachedLine, reachIn, secretLine, sidebarIn, sidebarLine, type Sidebar } from './desk-lines';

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

  it('reads a letter cut in two by the pipe', async () => {
    const input = new PassThrough();
    const desk = deskLink(() => undefined);
    desk.listen(input);
    const line = Buffer.from(`${secretLine('perché')}\n`);
    const cut = line.indexOf(Buffer.from('é')) + 1;
    input.write(line.subarray(0, cut));
    await new Promise((resolve) => setImmediate(resolve));
    input.write(line.subarray(cut));
    await new Promise((resolve) => setImmediate(resolve));

    expect(desk.secret()).toBe('perché');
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

  it('rounds a sidebar line and refuses a broken one', () => {
    const face = { shape: 'circle', color: '#fff', face: 'classic' };
    const sidebar: Sidebar = { rail: { groups: [{ id: 'g1', name: 'work', chats: ['a', 'b'] }], pins: ['g1'] }, states: { a: 'working', b: 'waiting' }, empty: [{ chat: 'new', project: 'tab-1', agent: 'claude', face }], mark: 'abc123' };

    expect(sidebarIn(sidebarLine(sidebar))).toEqual(sidebar);
    expect(sidebarIn(sidebarLine({ rail: { groups: 'no', pins: 3 } as never, states: {}, empty: [], mark: 'abc123' }))).toEqual({ rail: { groups: [], pins: [] }, states: {}, empty: [], mark: 'abc123' });
    expect(sidebarIn('feega-sidebar')).toBeNull();
    expect(sidebarIn('feega-sidebar nope')).toBeNull();
    expect(sidebarIn('feega-sidebar {"rail":{},"states":{"a":"sleeping"},"empty":[],"mark":"m"}')).toBeNull();
    expect(sidebarIn('feega-sidebar {"rail":[],"states":{},"empty":[],"mark":"m"}')).toBeNull();
    expect(sidebarIn('feega-sidebar {"states":{},"empty":[],"mark":"m"}')).toBeNull();
    expect(sidebarIn('feega-sidebar {"rail":{},"states":[],"empty":[],"mark":"m"}')).toBeNull();
    expect(sidebarIn('feega-sidebar {"rail":{},"states":{},"empty":[],"mark":""}')).toBeNull();
    expect(sidebarIn('feega-sidebar {"rail":{},"states":{},"empty":[]}')).toBeNull();
    expect(sidebarIn('feega-sidebar {"rail":{},"states":{},"empty":[{"chat":"","project":"p","agent":"claude","face":null}],"mark":"m"}')).toBeNull();
    expect(sidebarIn('feega-sidebar {"rail":{},"states":{},"empty":[],"mark":"m"}')).toEqual({ rail: { groups: [], pins: [] }, states: {}, empty: [], mark: 'm' });
    expect(sidebarIn('feega: started')).toBeNull();
  });

  it('keeps the latest sidebar and tells the listeners until they stop', async () => {
    const input = new PassThrough();
    const desk = deskLink(() => undefined);
    desk.listen(input);
    let calls = 0;
    const off = desk.onSidebar(() => (calls += 1));
    const first: Sidebar = { rail: { groups: [], pins: ['a'] }, states: { a: 'working' }, empty: [], mark: 'one' };
    const second: Sidebar = { rail: { groups: [], pins: [] }, states: {}, empty: [], mark: 'two' };

    expect(desk.sidebar()).toBeNull();
    input.write(sidebarLine(first));
    await new Promise((resolve) => setImmediate(resolve));
    expect(desk.sidebar()).toEqual(first);
    expect(calls).toBe(1);

    off();
    input.write(sidebarLine(second));
    await new Promise((resolve) => setImmediate(resolve));
    expect(desk.sidebar()).toEqual(second);
    expect(calls).toBe(1);
  });
});
