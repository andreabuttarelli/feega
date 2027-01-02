import { describe, expect, it } from 'vitest';
import { SeatRole } from '../../../inspect/src/webview/project-menu';
import { boxIn, Front, oneShell, roomFrom } from './one-shell';

const BOX = { x: 400, y: 48, w: 800, h: 700 };
const SIZE = { w: 1200, h: 760 };
const ROOM = { page: BOX, size: SIZE, over: false, chats: [] };

const opened = () => {
  const shell = oneShell();
  shell.show('a', Front.Talk);
  shell.settle();
  shell.room('a', ROOM);

  return shell;
};

const inFront = () => {
  const shell = opened();
  shell.show('b', Front.Page);
  shell.settle();

  return shell;
};

describe('one shell for every open project', () => {
  it('keeps the first project as the shell and puts another page in its box', () => {
    const shell = inFront();

    expect(shell.stack()).toEqual([{ id: 'a', box: null }, { id: 'b', box: BOX }]);
    expect(shell.seatOf('a')).toMatchObject({ role: SeatRole.Shell, page: 'b', covered: true });
    expect(shell.seatOf('b')).toMatchObject({ role: SeatRole.Guest, page: 'b', covered: false });
  });

  it('hides the next page under the shell until it has painted', () => {
    const shell = opened();
    shell.show('b', Front.Page);

    expect(shell.stack()).toEqual([{ id: 'b', box: BOX }, { id: 'a', box: null }]);
    expect(shell.seatOf('a')).toMatchObject({ role: SeatRole.Shell, page: 'b', covered: false });
  });

  it('draws the page of the shell again before the other one leaves', () => {
    const shell = inFront();
    shell.show('a', Front.Page);

    expect(shell.stack().at(-1)).toEqual({ id: 'b', box: BOX });
    expect(shell.seatOf('a')?.covered).toBe(false);

    shell.settle();
    expect(shell.stack()).toEqual([{ id: 'a', box: null }]);
  });

  it('raises the shell while it has something open over the page', () => {
    const shell = inFront();
    shell.room('a', { ...ROOM, over: true });

    expect(shell.stack()).toEqual([{ id: 'b', box: BOX }, { id: 'a', box: null }]);
  });

  it('cuts the floating chats out of the page, in the place they have on screen', () => {
    const shell = inFront();
    shell.room('a', { ...ROOM, chats: [{ x: 500, y: 148, w: 380, h: 500, r: 14 }] });

    expect(shell.seatOf('b')?.cut).toEqual({ chats: [{ x: 100, y: 100, w: 380, h: 500, r: 14 }], windowW: 1200 });
    expect(shell.seatOf('a')?.cut).toBeUndefined();
  });

  it('never puts a page that has just arrived above a floating chat', () => {
    const shell = opened();
    shell.room('a', { ...ROOM, chats: [{ x: 500, y: 148, w: 380, h: 500, r: 14 }] });
    shell.show('b', Front.Page);
    expect(shell.stack().at(-1)).toEqual({ id: 'a', box: null });

    shell.settle();
    expect(shell.stack().at(-1)).toEqual({ id: 'a', box: null });
    expect(shell.seatOf('a')?.reached).toBe(true);
  });

  it('does not put the leaving page above a floating chat either', () => {
    const shell = opened();
    shell.room('a', { ...ROOM, chats: [{ x: 500, y: 148, w: 380, h: 500, r: 14 }] });
    shell.show('b', Front.Page);
    shell.settle();
    shell.show('a', Front.Page);

    expect(shell.stack().at(-1)).toEqual({ id: 'a', box: null });
  });

  it('raises the shell when the pointer reaches a floating chat, until the shell answers', () => {
    const shell = inFront();

    expect(shell.reach('a')).toBe(false);
    expect(shell.reach('b')).toBe(true);
    expect(shell.stack().at(-1)).toEqual({ id: 'a', box: null });
    expect(shell.seatOf('a')?.reached).toBe(true);

    shell.room('a', { ...ROOM, over: false });
    expect(shell.stack().at(-1)).toEqual({ id: 'b', box: BOX });
    expect(shell.seatOf('a')?.reached).toBe(false);
  });

  it('only listens to the shell for the box', () => {
    const shell = inFront();

    expect(shell.room('b', { ...ROOM, page: { ...BOX, x: 0 }, over: true })).toBe(false);
    expect(shell.stack().at(-1)).toEqual({ id: 'b', box: BOX });
  });

  it('makes the project of an opened chat the shell, with the old one on top until it painted', () => {
    const shell = opened();
    shell.show('b', Front.Talk);

    expect(shell.stack()).toEqual([{ id: 'b', box: null }, { id: 'a', box: null }]);
    expect(shell.seatOf('a')?.role).toBe(SeatRole.Shell);
    expect(shell.seatOf('b')?.role).toBe(SeatRole.Shell);

    shell.settle();
    expect(shell.stack()).toEqual([{ id: 'b', box: null }]);
    expect(shell.seatOf('a')?.role).toBe(SeatRole.Guest);
  });

  it('keeps the old chrome above a page that is becoming the shell', () => {
    const shell = inFront();
    shell.show('b', Front.Talk);

    expect(shell.stack()).toEqual([{ id: 'b', box: null }, { id: 'a', box: null }]);
  });

  it('makes the front page the shell when the shell closes', () => {
    const shell = inFront();
    shell.drop('a');
    shell.settle();

    expect(shell.stack()).toEqual([{ id: 'b', box: null }]);
    expect(shell.seatOf('b')?.role).toBe(SeatRole.Shell);
  });

  it('shows a project full while no shell told its box', () => {
    const shell = oneShell();
    shell.show('a', Front.Talk);
    shell.settle();
    shell.show('b', Front.Page);
    shell.settle();

    expect(shell.stack()).toEqual([{ id: 'b', box: null }]);
    expect(shell.seatOf('b')?.role).toBe(SeatRole.Shell);
  });

  it('makes the project opened from home the shell', () => {
    const shell = opened();
    shell.home();
    expect(shell.stack()).toEqual([]);

    shell.show('b', Front.Page);
    expect(shell.stack()).toEqual([{ id: 'b', box: null }]);
  });

  it('stretches the box with the window before the shell measures again', () => {
    expect(boxIn({ id: 'b', box: BOX }, ROOM, { w: 1300, h: 800 })).toEqual({ x: 400, y: 48, w: 900, h: 740 });
  });

  it('refuses a box that is not a box', () => {
    expect(roomFrom(JSON.stringify({ ...ROOM, chats: [{ ...BOX, r: 14 }, { ...BOX, r: '0)' }] }))).toEqual({ ...ROOM, chats: [{ ...BOX, r: 14 }] });
    expect(roomFrom(JSON.stringify({ ...ROOM, page: { x: 0, y: 0, w: 0, h: 10 } }))).toBeNull();
    expect(roomFrom('no')).toBeNull();
  });
});
