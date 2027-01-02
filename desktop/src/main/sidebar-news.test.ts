import { describe, expect, it } from 'vitest';
import { ChatState, type DeskChat } from '../../../inspect/src/webview/project-menu';
import { sidebarNews } from './sidebar-news';

const row = (chat: string, state: ChatState): DeskChat => ({ project: 'p', projectName: 'p', icon: null, chat, title: chat, agent: 'claude', slug: null, face: null, updatedAt: 0, state });

describe('the sidebar news of the desktop', () => {
  const rail = { groups: [{ id: 'g1', name: 'work', chats: ['one', 'two'] }], pins: ['g1'] };

  it('carries working and waiting chats and leaves idle ones out', () => {
    const news = sidebarNews([row('one', ChatState.Working), row('two', ChatState.Waiting), row('three', ChatState.Idle)], rail);

    expect(news).toMatchObject({ rail, states: { one: 'working', two: 'waiting' }, empty: [] });
    expect(news.mark).toEqual(expect.any(String));
  });

  it('changes the line on a rename but not on a newer time alone', () => {
    const chats = [row('one', ChatState.Idle), row('two', ChatState.Idle)];
    const renamed = [{ ...chats[0]!, title: 'Renamed' }, chats[1]!];
    const touched = [{ ...chats[0]!, updatedAt: 99 }, chats[1]!];

    expect(sidebarNews(renamed, rail).mark).not.toBe(sidebarNews(chats, rail).mark);
    expect(sidebarNews(touched, rail).mark).toBe(sidebarNews(chats, rail).mark);
  });

  it('sends the empty open chats with their project key, agent and face', () => {
    const face = { shape: 'circle', color: '#fff', face: 'classic' };
    const empty = { ...row('new', ChatState.Idle), title: '', project: 'tab-1', projectKey: '0123456789abcdef', face };
    const news = sidebarNews([empty, row('one', ChatState.Working)], rail);

    expect(news.empty).toEqual([{ chat: 'new', project: '0123456789abcdef', agent: 'claude', face }]);
  });
});
