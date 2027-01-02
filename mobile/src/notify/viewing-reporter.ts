import { ownChatOf } from '../cloud/chat-id';
import { keptUuidOf } from '../cloud/kept-chats';
import { isAway } from '../transport/away';
import { legOf, OneChatMode } from '../transport/trail-leg';
import { isTrail, type Trails } from '../transport/trails';

export const VIEWING_REPEAT_MS = 30_000;

const NEW_CHAT = 'new';
const AWAY_SEP = ':';

export enum AppFocus {
  Active = 'active',
  Background = 'background'
}

export enum DeviceReady {
  Registered = 'registered',
  Unregistered = 'unregistered'
}

export type ViewingPort = {
  report: (chat: string | null) => void;
  every: (ms: number, run: () => void) => () => void;
};

export function hostChatId(trails: Trails, id: string | null, mode: OneChatMode = OneChatMode.On): string | null {
  if (!id || id === NEW_CHAT) {
    return null;
  }

  const { chat } = legOf(trails, id, mode);
  if (isTrail(chat) || keptUuidOf(chat) !== null) {
    return null;
  }

  const local = ownChatOf(chat);
  const bare = isAway(chat) ? local.slice(local.lastIndexOf(AWAY_SEP) + 1) : local;

  return bare && bare !== NEW_CHAT ? bare : null;
}

export class ViewingReporter {
  private chat: string | null = null;
  private focus = AppFocus.Active;
  private ready = DeviceReady.Unregistered;
  private reported: string | null = null;
  private stopTimer: (() => void) | null = null;

  constructor(private readonly port: ViewingPort) {}

  open(chat: string | null): void {
    this.chat = chat;
    this.sync();
  }

  close(chat: string): void {
    if (this.chat !== chat) {
      return;
    }

    this.chat = null;
    this.sync();
  }

  setFocus(focus: AppFocus): void {
    this.focus = focus;
    this.sync();
  }

  setReady(ready: DeviceReady): void {
    this.ready = ready;
    this.sync();
  }

  stop(): void {
    this.chat = null;
    this.sync();
  }

  private target(): string | null {
    if (this.ready !== DeviceReady.Registered || this.focus !== AppFocus.Active) {
      return null;
    }

    return this.chat;
  }

  private sync(): void {
    const next = this.target();
    if (next !== null) {
      if (next === this.reported) {
        return;
      }

      this.clearTimer();
      this.reported = next;
      this.port.report(next);
      this.stopTimer = this.port.every(VIEWING_REPEAT_MS, () => this.port.report(next));

      return;
    }

    this.clearTimer();
    if (this.reported === null) {
      return;
    }

    this.reported = null;
    if (this.ready === DeviceReady.Registered) {
      this.port.report(null);
    }
  }

  private clearTimer(): void {
    if (!this.stopTimer) {
      return;
    }

    this.stopTimer();
    this.stopTimer = null;
  }
}
