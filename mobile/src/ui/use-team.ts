import type { FeegoLook } from '../../../packages/faces/src';
import { useCallback, useEffect, useState } from 'react';
import { persisted } from '../persisted';
import { speakerOf, type Speaker, type Voice } from '../state/speaker';
import { useTransport } from '../transport/context';
import type { Roster, Thread } from '../transport/types';

const KEY = 'feega.team';

let team: Roster = { team: [], providers: [] };
let loading: Promise<void> | null = null;
const voices = new Map<string, Voice & { project: string }>();
const listeners = new Set<() => void>();
let recent = '';

const publish = (next: Roster): void => {
  team = next;
  listeners.forEach((listener) => listener());
};

const load = (): Promise<void> => {
  loading ??= persisted.get(KEY).then(
    (text) => void (text && team.team.length === 0 && publish(JSON.parse(text) as Roster)),
    () => undefined
  );

  return loading;
};

const slim = ({ team: members, providers }: Roster): Roster => ({ team: members.map(({ slug, name, provider, face, color }) => ({ slug, name, provider, face, color, role: '' })), providers: providers.map(({ id, label }) => ({ id, label, installed: true, install: '' })) });

const keep = (found: Roster): void => {
  if (found.team.length === 0) {
    return;
  }

  publish(found);
  void persisted.set(KEY, JSON.stringify(slim(found))).catch(() => undefined);
};

export const rememberVoices = (threads: Thread[]): void => {
  threads.forEach(({ id, agent, slug, project, persona, face, name }) => voices.set(id, { agent, slug, project, persona, face, name }));
  recent = [...threads].sort((a, b) => b.updatedAt - a.updatedAt)[0]?.project ?? recent;
};

export const rememberFace = (chat: string, face: FeegoLook): void => {
  const voice = voices.get(chat);
  voice && voices.set(chat, { ...voice, face });
};

export const recentProject = (): string => recent;

export const recallVoice = (chat: string) => voices.get(chat) ?? null;

export const chatVoice = (chat: string | null | undefined): Voice | null => {
  if (!chat) {
    return null;
  }
  const direct = voices.get(chat);
  if (direct) {
    return direct;
  }
  for (const [id, voice] of voices) {
    if (id.endsWith(`|${chat}`) || id.endsWith(`:${chat}`)) {
      return voice;
    }
  }

  return null;
};

export function useTeam(): { roster: Roster; speak: (voice: Voice) => Speaker } {
  const transport = useTransport();
  const [roster, setRoster] = useState(team);

  useEffect(() => {
    const again = () => setRoster(team);
    listeners.add(again);
    void load().then(again);
    transport.roster().then(keep, () => undefined);

    return () => void listeners.delete(again);
  }, [transport]);

  const speak = useCallback((voice: Voice) => speakerOf(voice, roster), [roster]);

  return { roster, speak };
}
