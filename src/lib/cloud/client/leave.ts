import { Pending } from './unsaved';

export enum Leaving {
  Projects = 'projects',
  Reboot = 'reboot'
}

export enum Ask {
  Always = 'always',
  WhenPending = 'when-pending'
}

type Words = { go: string; pending: string; clean: string };

const WORDS: Record<Leaving, Words> = {
  [Leaving.Projects]: { go: 'Leave anyway', pending: 'Your changes in this session are not saved. If you leave, they are lost.', clean: 'Back to your projects.' },
  [Leaving.Reboot]: {
    go: 'Reboot anyway',
    pending: 'Rebooting restarts the VM from the repository. What you saved stays, your changes that are not saved are lost.',
    clean: 'Rebooting restarts the VM from the repository. Nothing is waiting to be saved.'
  }
};

export const leaveDialogOf = (kind: Leaving, pending: Pending) => ({ go: WORDS[kind].go, text: pending === Pending.Yes ? WORDS[kind].pending : WORDS[kind].clean });
