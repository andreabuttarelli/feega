import { expect, it } from 'vitest';
import { ToHost, type HostMessage } from '../../messages';
import { homeDictation } from './home-dictation';

it('dictates at home, and a recording begun there also stops there', () => {
  const said: string[] = [];
  let atHome = true;
  const heard = homeDictation({ voice: (ask) => void said.push(ask) }, () => atHome);
  const send = (kind: ToHost) => heard({ kind } as HostMessage);

  expect(send(ToHost.AiList)).toBe(false);
  expect(send(ToHost.VoiceAccept)).toBe(true);
  expect(send(ToHost.VoiceDecline)).toBe(true);
  expect(send(ToHost.DictateStart)).toBe(true);
  atHome = false;
  expect(send(ToHost.DictateStop)).toBe(true);
  expect(send(ToHost.DictateStart)).toBe(false);
  expect(send(ToHost.DictateStop)).toBe(false);
  expect(said).toEqual([ToHost.VoiceAccept, ToHost.VoiceDecline, ToHost.DictateStart, ToHost.DictateStop]);
});
