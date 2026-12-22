export enum ChatStatus {
  Idle = 'idle',
  Working = 'working',
  NeedsYou = 'needs you'
}

export const LABEL: Record<ChatStatus, string> = {
  [ChatStatus.Idle]: 'idle',
  [ChatStatus.Working]: 'working',
  [ChatStatus.NeedsYou]: 'needs you'
};

type Seen = { running: boolean; waiting: boolean };

export const statusOf = ({ running, waiting }: Seen): ChatStatus => {
  if (waiting) {
    return ChatStatus.NeedsYou;
  }

  return running ? ChatStatus.Working : ChatStatus.Idle;
};
