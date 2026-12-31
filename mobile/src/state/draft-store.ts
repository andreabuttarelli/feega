import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { chunkedStorage } from '../auth/secure-chunks';
import { persisted } from '../persisted';
import { draftOf, parseDrafts, withDraft, type Drafts } from './draft';

const KEY = 'feega.drafts';
const SAVE_DELAY_MS = 400;

const chunked = chunkedStorage(persisted);

let drafts: Drafts = {};
let loading: Promise<void> | null = null;
let saving: ReturnType<typeof setTimeout> | null = null;

const load = (): Promise<void> => {
  loading ??= chunked.getItem(KEY).then((saved) => {
    drafts = { ...parseDrafts(saved), ...drafts };
  }, () => undefined);

  return loading;
};

const write = (): void => {
  saving = null;
  void chunked.setItem(KEY, JSON.stringify(drafts)).catch(() => undefined);
};

const save = (): void => {
  saving && clearTimeout(saving);
  saving = setTimeout(write, SAVE_DELAY_MS);
};

AppState.addEventListener('change', (next) => {
  if (next !== 'active' && saving) {
    clearTimeout(saving);
    write();
  }
});

export function carryDraft(from: string, to: string): void {
  const held = draftOf(drafts, from);
  if (!held || draftOf(drafts, to)) {
    return;
  }

  drafts = withDraft(withDraft(drafts, to, held), from, '');
  save();
}

export function useDraft(chat: string): [string, (text: string) => void] {
  const [text, setText] = useState(() => draftOf(drafts, chat));
  const current = useRef(chat);
  current.current = chat;

  useEffect(() => {
    setText(draftOf(drafts, chat));
    void load().then(() => current.current === chat && setText((now) => now || draftOf(drafts, chat)));
  }, [chat]);

  const change = useCallback(
    (next: string) => {
      setText(next);
      drafts = withDraft(drafts, chat, next);
      save();
    },
    [chat]
  );

  return [text, change];
}
