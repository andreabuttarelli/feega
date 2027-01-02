import { describe, expect, it } from 'vitest';
import { Computer } from '../transport/auto-connect';
import { CloudHome, HomeShows, LOADING_LIMIT_MS, NoChatsAction, PAUSE_BEFORE_MS, homeShows, isLoading, missingLine, noChats } from './no-chats';

const NOBODY = { state: Computer.None, name: '', why: '' };

describe('noChats', () => {
  it('connected: a button that starts a chat', () => {
    expect(noChats({ connected: true, online: true, cloud: CloudHome.Off, computer: NOBODY })).toEqual({ title: 'No chats yet', note: 'Start one and your agent answers here.', action: NoChatsAction.StartChat });
  });

  it('nothing connected: a button that opens the start', () => {
    expect(noChats({ connected: false, online: false, cloud: CloudHome.Off, computer: NOBODY })).toEqual({ title: 'No chats yet', note: 'Choose where Feega runs and your chats show up here.', action: NoChatsAction.ConnectComputer });
  });

  it('paired but not reachable: says so and offers to try again, not to start a chat', () => {
    expect(noChats({ connected: true, online: false, cloud: CloudHome.Off, computer: NOBODY })).toEqual({ title: "Can't reach your computer", note: 'Turn it on and keep Feega open. Your chats show here when it is back.', action: NoChatsAction.TryAgain });
  });

  it('Cloud paid, no computer: starts a chat, or picks a project when there is none', () => {
    expect(noChats({ connected: false, online: false, cloud: CloudHome.Ready, computer: NOBODY }).action).toBe(NoChatsAction.StartChat);
    expect(noChats({ connected: false, online: false, cloud: CloudHome.Empty, computer: NOBODY }).action).toBe(NoChatsAction.OpenProject);
  });

  const seeking = (state: Computer, name = 'MacBook') => ({ state, name, why: '' });

  it.each([
    [Computer.Looking, 'Looking for your computer.'],
    [Computer.Off, 'MacBook is off. Turn it on and keep Feega open.'],
    [Computer.Silent, 'MacBook is on but did not answer. Update Feega on it, then try again.'],
    [Computer.Unlisted, 'Could not check for your computer. Check your connection.']
  ])('a computer that is %s is said, even with Cloud ready', (state, note) => {
    expect(noChats({ connected: false, online: false, cloud: CloudHome.Ready, computer: seeking(state) })).toMatchObject({ note, action: NoChatsAction.TryAgain });
  });

  it('keeps the reason the computer gave', () => {
    const computer = { state: Computer.Silent, name: 'MacBook', why: 'Scan its code once.' };

    expect(noChats({ connected: false, online: false, cloud: CloudHome.Off, computer }).note).toContain('Scan its code once.');
  });

  it('gives one short line while chats show without the computer, none otherwise', () => {
    expect(missingLine(seeking(Computer.Off), false)).toBe('MacBook is off');
    expect(missingLine(seeking(Computer.Silent), false)).toBe('MacBook did not answer. Update Feega on it');
    expect(missingLine(seeking(Computer.Off), true)).toBe('');
    expect(missingLine(seeking(Computer.None), false)).toBe('');
  });
});

describe('what the empty home shows', () => {
  const nobody = { state: Computer.None, name: '', why: '' };
  const looking = { state: Computer.Looking, name: '', why: '' };
  const off = { state: Computer.Off, name: 'MacBook', why: '' };
  const signedIn = { signedIn: true, settled: true, listed: true, online: false, computer: nobody };

  it('is loading while the computer is looked for, or its list has not come', () => {
    expect(isLoading({ ...signedIn, computer: looking })).toBe(true);
    expect(isLoading({ ...signedIn, settled: false })).toBe(true);
    expect(isLoading({ ...signedIn, online: true, listed: false })).toBe(true);
  });

  it('is not loading once the answer is known', () => {
    expect(isLoading({ ...signedIn, online: true })).toBe(false);
    expect(isLoading({ ...signedIn, computer: off })).toBe(false);
    expect(isLoading(signedIn)).toBe(false);
    expect(isLoading({ ...signedIn, signedIn: false, settled: false, computer: looking })).toBe(false);
  });

  it('draws nothing for a quick load, the wave for a slow one, and words after the limit', () => {
    expect(homeShows(true, 0)).toBe(HomeShows.Nothing);
    expect(homeShows(true, PAUSE_BEFORE_MS)).toBe(HomeShows.Loading);
    expect(homeShows(true, LOADING_LIMIT_MS)).toBe(HomeShows.Told);
    expect(homeShows(false, 0)).toBe(HomeShows.Told);
  });

  it('after the limit says the computer did not answer, never to start a chat', () => {
    const late = noChats({ connected: true, online: true, cloud: CloudHome.Ready, computer: looking, late: true });

    expect(late.action).toBe(NoChatsAction.TryAgain);
    expect(noChats({ connected: false, online: false, cloud: CloudHome.Off, computer: looking, late: true }).action).toBe(NoChatsAction.TryAgain);
  });
});
