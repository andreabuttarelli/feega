import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { settingsStore } from '../../../desktop/src/main/store';
import type { CliEvents } from '../../../desktop/src/main/cli-process';
import { projectKey } from '../../../inspect/src/host/phone/elsewhere';
import { DeskAct } from '../../../inspect/src/webview/project-menu';
import { Agents, LeaveKind, Order, deskService, leavePrompt, type OrderOf, type Ports } from './desk';

type Host = { dir: string; events: CliEvents; stopped: boolean };

let data: string;
let shop: string;
let blog: string;
let hosts: Host[];
let orders: OrderOf[];

const settled = () => new Promise((done) => setTimeout(done, 5));
const confirms = () => orders.filter((order): order is Extract<OrderOf, { do: Order.Confirm }> => order.do === Order.Confirm);
const ofKind = (kind: Order) => orders.filter((order) => order.do === kind);

const service = (ports: Partial<Ports> = {}) =>
  deskService({
    store: settingsStore(data),
    platform: 'darwin',
    send: (order) => void orders.push(order),
    start: async (dir, _port, events) => {
      const host: Host = { dir: dir ?? '', events, stopped: false };
      hosts.push(host);

      return {
        pid: hosts.length,
        give: () => undefined,
        secret: `secret-${hosts.length}`,
        reached: () => undefined,
        stop: async () => {
          host.stopped = true;
          events.onExit('', { code: 0, signal: null });
        }
      };
    },
    ...ports
  });

const openProject = async (desk: ReturnType<typeof service>, dir: string) => {
  desk.hear({ say: 'open', dir });
  await settled();
  const host = hosts[hosts.length - 1];
  host.events.onUrl(`http://127.0.0.1:${4100 + hosts.length}/`);
  await settled();
  const label = desk.projects().at(-1)!.label;
  desk.hear({ say: 'loaded', label });

  return { label, host };
};

beforeEach(() => {
  data = mkdtempSync(join(tmpdir(), 'feega-leave-'));
  shop = join(data, 'shop');
  blog = join(data, 'blog');
  mkdirSync(shop);
  mkdirSync(blog);
  writeFileSync(join(shop, 'package.json'), '{"scripts":{"dev":"vite"},"devDependencies":{"vite":"1"}}');
  writeFileSync(join(blog, 'package.json'), '{"scripts":{"dev":"vite"},"devDependencies":{"vite":"1"}}');
  hosts = [];
  orders = [];
});

afterEach(() => rmSync(data, { recursive: true, force: true }));

describe('leavePrompt', () => {
  it('formats singular and plural project close copy', () => {
    expect(leavePrompt(LeaveKind.Project, 1, Agents.None, 'shop')).toEqual({
      title: 'Close shop?',
      message: '1 device is connected to this project. Closing it disconnects it.',
      confirm: 'Close and disconnect',
      cancel: 'Cancel'
    });
    expect(leavePrompt(LeaveKind.Project, 3, Agents.None, 'shop')).toEqual({
      title: 'Close shop?',
      message: '3 devices are connected to this project. Closing it disconnects them.',
      confirm: 'Close and disconnect',
      cancel: 'Cancel'
    });
  });

  it('formats singular and plural quit copy and mentions running agents', () => {
    expect(leavePrompt(LeaveKind.Quit, 1, Agents.None)).toEqual({
      title: 'Quit Feega?',
      message: '1 device is connected. Quitting disconnects it.',
      confirm: 'Quit and disconnect',
      cancel: 'Cancel'
    });
    expect(leavePrompt(LeaveKind.Quit, 3, Agents.Running)).toEqual({
      title: 'Quit Feega?',
      message: 'Other devices are connected. Quitting disconnects them. Agents are also running.',
      confirm: 'Quit and disconnect',
      cancel: 'Cancel'
    });
  });
});

describe('leave warning in deskService', () => {
  it('closes immediately when nobody is connected', async () => {
    const desk = service();
    const { label, host } = await openProject(desk, shop);

    desk.hear({ say: 'act', label, act: DeskAct.CloseProject, key: label });
    await settled();

    expect(confirms()).toEqual([]);
    expect(desk.projects()).toEqual([]);
    expect(host.stopped).toBe(true);
  });

  it('asks before closing a connected project and cancel changes nothing', async () => {
    const desk = service();
    const { label, host } = await openProject(desk, shop);
    host.events.onPeers(1);

    desk.hear({ say: 'act', label, act: DeskAct.CloseProject, key: label });
    await settled();

    expect(confirms()).toHaveLength(1);
    expect(confirms()[0]).toMatchObject({
      kind: LeaveKind.Project,
      title: 'Close shop?',
      message: '1 device is connected to this project. Closing it disconnects it.',
      confirm: 'Close and disconnect',
      cancel: 'Cancel'
    });
    expect(desk.projects()).toHaveLength(1);
    expect(host.stopped).toBe(false);

    desk.hear({ say: 'confirmed', id: confirms()[0].id, ok: false });
    await settled();

    expect(desk.projects()).toHaveLength(1);
    expect(host.stopped).toBe(false);
  });

  it('closes a connected project when confirmed and includes running agents', async () => {
    const desk = service();
    const { label, host } = await openProject(desk, shop);
    host.events.onPeers(3);
    desk.hear({ say: 'summary', label, working: true, waiting: 0 });

    desk.hear({ say: 'act', label, act: DeskAct.CloseProject, key: label });
    await settled();

    expect(confirms()[0].message).toBe('3 devices are connected to this project. Closing it disconnects them. Agents are also running in this project.');

    desk.hear({ say: 'confirmed', id: confirms()[0].id, ok: true });
    await settled();

    expect(desk.projects()).toEqual([]);
    expect(host.stopped).toBe(true);
  });

  it('asks once for quit across all projects and cancel prevents quitting', async () => {
    const store = settingsStore(data);
    store.visit(blog);
    const desk = service({ store });
    const first = await openProject(desk, shop);
    first.host.events.onPeers(2);
    first.host.events.onReach(projectKey(realpathSync(blog)));
    await settled();
    const second = hosts[1];
    second.events.onUrl('http://127.0.0.1:4200/');
    await settled();
    second.events.onPeers(1);

    desk.hear({ say: 'quit' });
    await settled();

    expect(confirms()).toHaveLength(1);
    expect(confirms()[0]).toMatchObject({
      kind: LeaveKind.Quit,
      title: 'Quit Feega?',
      message: 'Other devices are connected. Quitting disconnects them.',
      confirm: 'Quit and disconnect',
      cancel: 'Cancel'
    });
    expect(ofKind(Order.Quit)).toEqual([]);

    desk.hear({ say: 'confirmed', id: confirms()[0].id, ok: false });
    await settled();
    expect(ofKind(Order.Quit)).toEqual([]);

    desk.hear({ say: 'quit' });
    desk.hear({ say: 'confirmed', id: confirms()[1].id, ok: true });
    await settled();
    expect(ofKind(Order.Quit)).toHaveLength(1);
  });

  it('sends quit immediately when nobody is connected', async () => {
    const desk = service();
    await openProject(desk, shop);

    desk.hear({ say: 'quit' });
    await settled();

    expect(confirms()).toEqual([]);
    expect(ofKind(Order.Quit)).toHaveLength(1);
  });

  it('gates update and restart behind the same confirm when connected', async () => {
    const desk = service();
    const { label, host } = await openProject(desk, shop);

    desk.hear({ say: 'act', label, act: DeskAct.InstallUpdate, key: '' });
    expect(confirms()).toEqual([]);
    expect(ofKind(Order.Install)).toHaveLength(1);

    orders = [];
    host.events.onPeers(1);
    desk.hear({ say: 'act', label, act: DeskAct.InstallUpdate, key: '' });
    expect(confirms()).toHaveLength(1);
    expect(ofKind(Order.Install)).toEqual([]);

    desk.hear({ say: 'confirmed', id: confirms()[0].id, ok: false });
    expect(ofKind(Order.Install)).toEqual([]);

    desk.hear({ say: 'act', label, act: DeskAct.InstallUpdate, key: '' });
    desk.hear({ say: 'confirmed', id: confirms()[1].id, ok: true });
    expect(ofKind(Order.Install)).toHaveLength(1);
  });

  it('resets peers when a project engine exits so closing never blocks', async () => {
    const desk = service();
    const { label, host } = await openProject(desk, shop);
    host.events.onPeers(2);
    host.events.onExit('', { code: 1, signal: null });
    await settled();

    desk.hear({ say: 'act', label, act: DeskAct.CloseProject, key: label });
    await settled();

    expect(confirms()).toEqual([]);
  });
});
