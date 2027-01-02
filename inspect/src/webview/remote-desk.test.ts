import { describe, expect, it } from 'vitest';
import { ChatState, DeskAct, ProjectKind, ProjectStatus, type DeskState } from './project-menu';
import { packDesk } from '../desk-wire';
import type { HostMessage, ViewMessage } from '../messages';
import { remoteDeskOf } from './remote-desk';

const HERE = '1111111111111111';
const THERE = '2222222222222222';

const chat = (id: string, project: string, projectKey: string) => ({ project, projectKey, projectName: project, icon: null, chat: id, title: id, agent: 'claude', slug: null, face: null, updatedAt: 1, state: ChatState.Working });

const project = (key: string) => ({ key, kind: ProjectKind.Open, name: key, status: ProjectStatus.Ready, working: false, waiting: 0, current: false, at: 0, icon: null });

const desk: DeskState = {
  projects: [project('tab1'), project('tab2')],
  cloud: [],
  chats: [chat('mine', 'tab1', HERE), chat('other', 'tab2', THERE)],
  railOpen: false,
  railWidth: 272,
  signedIn: true,
  fullScreen: false,
  platform: 'darwin',
  updateReady: false,
  chatRail: { pins: ['other', 'g'], groups: [{ id: 'g', name: null, chats: ['mine', 'other'] }] }
};

const rig = (kept: string | null = null) => {
  const native: any[] = [];
  const socket: HostMessage[] = [];
  let fromNative: (text: string) => void = () => undefined;
  let fromSocket: (message: ViewMessage) => void = () => undefined;
  let stored = kept;
  const remote = remoteDeskOf({ say: (text) => void native.push(JSON.parse(text)), on: (handle) => (fromNative = handle) }, { read: () => stored, write: (text) => void (stored = text) });
  const link = remote.link({ send: (message) => void socket.push(message), listen: (handle) => (fromSocket = handle) });
  const heard: any[] = [];
  const states: DeskState[] = [];
  link.listen((message) => heard.push(message));
  remote.watch((state) => states.push(state));
  const arrive = (message: object) => fromNative(JSON.stringify(message));

  return { remote, link, native, socket, heard, states, arrive, local: (message: object) => fromSocket(message as ViewMessage), stored: () => stored };
};

const state = () => ({ kind: 'desk-state', here: HERE, ...packDesk(desk) });

describe('the panel of an owner device', () => {
  it('sends chat messages over the owner link and the rest to the editor', () => {
    const { link, native, socket } = rig();
    native.length = 0;

    link.send({ kind: 'ai-cancel', chat: 'x' } as HostMessage);
    link.send({ kind: 'ready' } as HostMessage);

    expect(native).toEqual([{ kind: 'ai-cancel', chat: 'x' }]);
    expect(socket).toEqual([{ kind: 'ready' }]);
  });

  it('hears chats only from the owner link', () => {
    const { heard, local, arrive } = rig();

    local({ kind: 'ai-chats', chats: [] });
    local({ kind: 'status' });
    arrive({ kind: 'ai-chats', chats: [{ id: 'mine' }] });
    arrive({ kind: 'reload' });

    expect(heard).toEqual([{ kind: 'status' }, { kind: 'ai-chats', chats: [{ id: 'mine' }] }]);
  });

  it('asks for the sidebar and draws it with the ids the editor opens', () => {
    const { native, states, arrive } = rig();
    expect(native).toEqual([{ kind: 'desk-watch' }, { kind: 'ai-list' }]);

    arrive(state());

    const drawn = states.at(-1)!;
    expect(drawn.chats.map((row) => row.chat)).toEqual(['mine', `away:${THERE}:other`]);
    expect(drawn.chatRail).toEqual({ pins: [`away:${THERE}:other`, 'g'], groups: [{ id: 'g', name: null, chats: ['mine', `away:${THERE}:other`] }] });
    expect(drawn.projects.map((row) => row.current)).toEqual([true, false]);
  });

  it('gives the computer back its own chat ids', () => {
    const { remote, native } = rig();
    native.length = 0;

    remote.act(DeskAct.ChatRail, JSON.stringify({ op: 'pin', id: `away:${THERE}:other` }));

    expect(native).toEqual([{ kind: 'desk-act', act: 'chat-rail', key: '{"op":"pin","id":"other"}' }]);
  });

  it('shows the last sidebar while it connects, without calling anything live', () => {
    const first = rig();
    first.arrive(state());

    const again = rig(first.stored());

    expect(again.states[0].chats.map((row) => row.state)).toEqual([ChatState.Idle, ChatState.Idle]);
  });

  it('asks again after the owner link comes back', () => {
    const { remote, native, arrive } = rig();
    let relinked = 0;
    remote.onLink(() => (relinked += 1));
    native.length = 0;

    arrive({ kind: 'desk-linked' });

    expect(native).toEqual([{ kind: 'desk-watch' }, { kind: 'ai-list' }]);
    expect(relinked).toBe(1);
  });
});
