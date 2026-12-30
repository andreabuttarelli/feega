import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToHost, ToView, TurnHow, VoiceTalkAction, VoiceTalkState, type HostMessage } from '../messages';
import { Pending, VoiceIntent } from '../talk/voice-commands';
import { PillWord, pillWordOf, voiceTalk, type ChatView, type VoiceTalkPort } from './voice-talk.svelte';

const HOLD_MS = 250;

function setup(chat: Partial<ChatView> = {}, intro?: VoiceTalkPort['intro'], menuShown = false) {
  const sent: HostMessage[] = [];
  const said: string[] = [];
  const log: string[] = [];
  let menu = false;
  const view: ChatView = { working: false, answering: false, pending: null, draft: '', ...chat };
  const port: VoiceTalkPort = {
    tohost: (message) => void sent.push(message),
    send: (text) => void said.push(text),
    chat: () => view,
    stop: () => void log.push('stop'),
    undo: () => void log.push('undo'),
    answer: (intent) => void log.push(`answer ${intent}`),
    openMenu: () => ((menu = true), void log.push('open-menu')),
    closeMenu: () => ((menu = false), void log.push('close-menu')),
    menuOpen: () => menuShown && menu,
    intro
  };
  voiceTalk.bind(port);

  return { sent, said, log, view };
}

const everyAction = (sent: HostMessage[]) => sent.filter((message) => message.kind === ToHost.VoiceTalk).map((message) => (message as { action: VoiceTalkAction }).action);

const actions = (sent: HostMessage[]) => everyAction(sent).filter((action) => action !== VoiceTalkAction.Warm);

const letGo = () => (voiceTalk.release(), voiceTalk.tap());

const hold = () => {
  voiceTalk.press(300);
  vi.advanceTimersByTime(HOLD_MS);
};

beforeEach(() => vi.useFakeTimers());

afterEach(() => {
  voiceTalk.unbind();
  vi.useRealTimers();
});

describe('the menu', () => {
  it('opens on the click and not when the finger lifts, so the click cannot land on what just opened', () => {
    const { log } = setup();
    voiceTalk.press(300);
    voiceTalk.release();
    expect(log).toEqual([]);

    voiceTalk.tap();
    expect(log).toEqual(['open-menu']);
  });

  it('stays shut after a long press', () => {
    const { log } = setup();
    hold();
    letGo();
    expect(log).toEqual([]);
  });
});

describe('a second short press', () => {
  it('closes the menu the first one opened and starts nothing', () => {
    const { sent, log } = setup({}, undefined, true);
    const tap = () => (voiceTalk.press(300), letGo());
    tap();
    vi.advanceTimersByTime(100);
    tap();

    expect(log).toEqual(['open-menu', 'close-menu']);
    expect(actions(sent)).toEqual([]);
  });
});

describe('the face as a button', () => {
  it('holding 250 ms starts listening, and releasing sends', () => {
    const { sent } = setup();
    hold();
    letGo();

    expect(actions(sent)).toEqual([VoiceTalkAction.StartHold, VoiceTalkAction.Finish]);
  });

  it('a press shorter than that opens the menu and starts nothing', () => {
    const { sent, log } = setup();
    voiceTalk.press(300);
    vi.advanceTimersByTime(HOLD_MS - 50);
    letGo();
    vi.advanceTimersByTime(HOLD_MS);

    expect(actions(sent)).toEqual([]);
    expect(log).toEqual(['open-menu']);
  });

  it('sliding up while holding locks hands free', () => {
    const { sent } = setup();
    hold();
    voiceTalk.move(300 - 80);
    letGo();

    expect(actions(sent)).toEqual([VoiceTalkAction.StartHold, VoiceTalkAction.Lock]);
  });

  it('a double press locks, closing the menu the first press opened', () => {
    const { sent, log } = setup();
    voiceTalk.press(300);
    letGo();
    voiceTalk.press(300);
    letGo();

    expect(log).toEqual(['open-menu', 'close-menu']);
    expect(actions(sent)).toEqual([VoiceTalkAction.StartLocked]);
  });

  it('Esc ends hands free', () => {
    const { sent } = setup();
    voiceTalk.press(300);
    letGo();
    voiceTalk.press(300);
    letGo();
    voiceTalk.escape();

    expect(actions(sent)).toEqual([VoiceTalkAction.StartLocked, VoiceTalkAction.Cancel]);
  });

  it('the window hiding ends it', () => {
    const { sent } = setup();
    hold();
    voiceTalk.hidden();

    expect(actions(sent)).toEqual([VoiceTalkAction.StartHold, VoiceTalkAction.Cancel]);
  });
});

function lock() {
  voiceTalk.press(300);
  letGo();
  voiceTalk.press(300);
  letGo();
}

describe('hands free', () => {
  it('60 s of silence ends it', () => {
    const { sent } = setup();
    lock();
    vi.advanceTimersByTime(59_000);
    expect(actions(sent)).toEqual([VoiceTalkAction.StartLocked]);

    vi.advanceTimersByTime(1_500);

    expect(actions(sent)).toEqual([VoiceTalkAction.StartLocked, VoiceTalkAction.Cancel]);
  });

  it('does not count the time Feego is working as silence', () => {
    const { sent, view } = setup({ working: true });
    lock();
    vi.advanceTimersByTime(180_000);
    expect(actions(sent)).toEqual([VoiceTalkAction.StartLocked]);

    view.working = false;
    vi.advanceTimersByTime(61_000);

    expect(actions(sent)).toEqual([VoiceTalkAction.StartLocked, VoiceTalkAction.Cancel]);
  });

  it('typing pauses listening and goes back when the typing stops', () => {
    const { sent } = setup();
    lock();
    voiceTalk.typed();
    vi.advanceTimersByTime(5_000);

    expect(actions(sent)).toEqual([VoiceTalkAction.StartLocked, VoiceTalkAction.Pause, VoiceTalkAction.Resume]);
  });

  it('keeps paused while a typed draft is still in the box', () => {
    const { sent, view } = setup({ draft: 'make the' });
    lock();
    voiceTalk.typed();
    vi.advanceTimersByTime(20_000);
    expect(actions(sent)).toEqual([VoiceTalkAction.StartLocked, VoiceTalkAction.Pause]);

    view.draft = '';
    vi.advanceTimersByTime(5_000);

    expect(actions(sent).at(-1)).toBe(VoiceTalkAction.Resume);
  });

  it('a tap on the face ends it', () => {
    const { sent } = setup();
    lock();
    voiceTalk.press(300);
    letGo();

    expect(actions(sent).at(-1)).toBe(VoiceTalkAction.Cancel);
  });
});

describe('what the host says', () => {
  it('shows the level and the words as they come', () => {
    setup();
    lock();
    voiceTalk.heard({ kind: ToView.VoiceTalk, state: VoiceTalkState.Listening, level: 0.4 });
    voiceTalk.heard({ kind: ToView.VoiceTalk, state: VoiceTalkState.Listening, text: 'make this' });

    expect(voiceTalk.view.level).toBe(0.4);
    expect(voiceTalk.view.words).toBe('make this');
  });

  it('a spoken turn goes out as a message, by the same path as a written one', () => {
    const { said } = setup();
    lock();
    voiceTalk.heard({ kind: ToView.VoiceTurn, text: 'make this bigger', how: TurnHow.New });

    expect(said).toEqual(['make this bigger']);
    expect(voiceTalk.view.words).toBe('');
  });

  it('"stop" while Feego works stops it and sends nothing', () => {
    const { said, log } = setup({ working: true });
    lock();
    voiceTalk.heard({ kind: ToView.VoiceTurn, text: 'stop', how: TurnHow.New });

    expect(log.at(-1)).toBe('stop');
    expect(said).toEqual([]);
  });

  it('"undo" undoes', () => {
    const { log } = setup();
    lock();
    voiceTalk.heard({ kind: ToView.VoiceTurn, text: 'undo', how: TurnHow.New });

    expect(log).toContain('undo');
  });

  it('"yes" answers the pending question', () => {
    const { log, said } = setup({ working: true, pending: Pending.Question });
    lock();
    voiceTalk.heard({ kind: ToView.VoiceTurn, text: 'sì, vai', how: TurnHow.New });

    expect(log).toContain(`answer ${VoiceIntent.Yes}`);
    expect(said).toEqual([]);
  });

  it('"yes" to a publish asks for a tap and answers nothing', () => {
    const { log, said } = setup({ working: true, pending: Pending.Publish });
    lock();
    voiceTalk.heard({ kind: ToView.VoiceTurn, text: 'yes', how: TurnHow.New });

    expect(log.some((line) => line.startsWith('answer'))).toBe(false);
    expect(said).toEqual([]);
    expect(voiceTalk.view.notice).toBe('That one needs a tap');
  });

  it('a correction while working is sent, to be queued by the chat', () => {
    const { said } = setup({ working: true });
    lock();
    voiceTalk.heard({ kind: ToView.VoiceTurn, text: 'no, more to the left', how: TurnHow.New });

    expect(said).toEqual(['no, more to the left']);
  });

  it('the host stopping the listening ends the mode', () => {
    const { sent } = setup();
    lock();
    voiceTalk.heard({ kind: ToView.VoiceTalk, state: VoiceTalkState.Denied });
    voiceTalk.escape();

    expect(actions(sent)).toEqual([VoiceTalkAction.StartLocked]);
    expect(voiceTalk.view.notice).toContain('System Settings');
  });
});

describe('the first time', () => {
  const unseen = () => {
    const marks: string[] = [];

    return { ...setup({}, { seen: () => marks.length > 0, mark: () => void marks.push('seen') }), marks };
  };

  it('says why before opening the microphone, and waits for the person', () => {
    const { sent } = unseen();
    voiceTalk.press(300);
    letGo();
    voiceTalk.press(300);
    letGo();

    expect(voiceTalk.view.intro).toBe(true);
    expect(actions(sent)).toEqual([]);
  });

  it('starts hands free once the person goes on, and never asks again', () => {
    const { sent, marks } = unseen();
    hold();
    letGo();
    voiceTalk.continueIntro();

    expect(actions(sent)).toEqual([VoiceTalkAction.StartLocked]);
    expect(marks).toEqual(['seen']);
    expect(voiceTalk.view.intro).toBe(false);
  });
});

describe('the one word on the pill', () => {
  const idle: ChatView = { working: false, answering: false, pending: null, draft: '' };

  it.each([
    { name: 'nothing when off', off: true, chat: idle, words: '', expected: PillWord.None },
    { name: 'listening while quiet', off: false, chat: idle, words: '', expected: PillWord.Listening },
    { name: 'listening while words come in', off: false, chat: { ...idle, working: true }, words: 'make', expected: PillWord.Listening },
    { name: 'thinking while Feego works', off: false, chat: { ...idle, working: true }, words: '', expected: PillWord.Thinking },
    { name: 'answering while the answer streams', off: false, chat: { ...idle, working: true, answering: true }, words: '', expected: PillWord.Answering }
  ])('$name', ({ off, chat, words, expected }) => {
    expect(pillWordOf({ listening: !off, chat, words })).toBe(expected);
  });
});

describe('preparing the engine on the first touch', () => {
  it('a press asks the host to warm up, before the hold is over', () => {
    const { sent } = setup();
    voiceTalk.press(300);

    expect(everyAction(sent)).toEqual([VoiceTalkAction.Warm]);
  });

  it('a press during a conversation does not warm again', () => {
    const { sent } = setup();
    hold();
    voiceTalk.move(300 - 80);
    letGo();
    voiceTalk.press(300);

    expect(everyAction(sent).filter((action) => action === VoiceTalkAction.Warm)).toHaveLength(1);
  });
});

describe('going on right after a send', () => {
  const turn = (text: string, how: TurnHow) => voiceTalk.heard({ kind: ToView.VoiceTurn, text, how });

  it('cancels the turn that wrote nothing and sends both parts as one message', () => {
    const { said, log, view } = setup();
    turn('make the header smaller', TurnHow.New);
    Object.assign(view, { working: true, answering: false });
    turn('and bolder', TurnHow.Joins);

    expect(log).toEqual(['stop']);
    expect(said).toEqual(['make the header smaller', 'make the header smaller and bolder']);
  });

  it('sends the addition alone when the chat has already started to answer', () => {
    const { said, log, view } = setup();
    turn('make the header smaller', TurnHow.New);
    Object.assign(view, { working: true, answering: true });
    turn('and bolder', TurnHow.Joins);

    expect(log).toEqual([]);
    expect(said).toEqual(['make the header smaller', 'and bolder']);
  });

  it('sends a plain turn alone when it does not join', () => {
    const { said, log, view } = setup();
    turn('make the header smaller', TurnHow.New);
    Object.assign(view, { working: true });
    turn('now the footer', TurnHow.New);

    expect(log).toEqual([]);
    expect(said).toEqual(['make the header smaller', 'now the footer']);
  });

  it('a spoken command that joins is still a command', () => {
    const { said, log, view } = setup();
    turn('make the header smaller', TurnHow.New);
    Object.assign(view, { working: true });
    turn('stop', TurnHow.Joins);

    expect(log).toEqual(['stop']);
    expect(said).toEqual(['make the header smaller']);
  });

  it('joins only to the turn it follows, not to an older one', () => {
    const { said, view } = setup();
    turn('first', TurnHow.New);
    Object.assign(view, { working: true });
    turn('second', TurnHow.Joins);
    Object.assign(view, { working: true });
    turn('third', TurnHow.Joins);

    expect(said.at(-1)).toBe('first second third');
  });
});

describe('a corrected turn', () => {
  const turn = (text: string, how: TurnHow) => voiceTalk.heard({ kind: ToView.VoiceTurn, text, how });

  it('replaces the turn that wrote nothing yet', () => {
    const { said, log, view } = setup();
    turn('round the ango', TurnHow.New);
    Object.assign(view, { working: true, answering: false });
    turn('round the angoli.', TurnHow.Replaces);

    expect(log).toEqual(['stop']);
    expect(said).toEqual(['round the ango', 'round the angoli.']);
  });

  it('is dropped once the chat has started to answer', () => {
    const { said, log, view } = setup();
    turn('round the ango', TurnHow.New);
    Object.assign(view, { working: true, answering: true });
    turn('round the angoli.', TurnHow.Replaces);

    expect(log).toEqual([]);
    expect(said).toEqual(['round the ango']);
  });

  it('replaces the whole joined message, not only its last part', () => {
    const { said, view } = setup();
    turn('make the header smaller', TurnHow.New);
    Object.assign(view, { working: true });
    turn('and bolde', TurnHow.Joins);
    Object.assign(view, { working: true });
    turn('and bolder.', TurnHow.Replaces);

    expect(said.at(-1)).toBe('make the header smaller and bolder.');
  });
});

describe('a speech model missing on this Mac', () => {
  it('shows the host question with its size, and downloads only after a tap', () => {
    const { sent } = setup();
    voiceTalk.heard({ kind: ToView.VoiceTalk, state: VoiceTalkState.NeedsModel, notice: "Italian needs Apple's speech model on this Mac (340 MB). Download it?" });

    expect(voiceTalk.view.notice).toContain('340 MB');
    expect(actions(sent)).toEqual([]);

    voiceTalk.installModel();

    expect(actions(sent)).toEqual([VoiceTalkAction.InstallModel]);
  });
});
