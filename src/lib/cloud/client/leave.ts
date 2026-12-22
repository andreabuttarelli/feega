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
  [Leaving.Projects]: { go: 'Leave anyway', pending: 'Changes made since the last save are not on GitHub yet. If you leave now, they can be lost.', clean: 'Back to your projects.' },
  [Leaving.Reboot]: {
    go: 'Reboot anyway',
    pending: 'Rebooting restarts the VM from what was last saved. Changes made since then can be lost.',
    clean: 'Rebooting restarts the VM from the repository. Nothing is waiting to be saved.'
  }
};

export const leaveDialogOf = (kind: Leaving, pending: Pending) => ({ go: WORDS[kind].go, text: pending === Pending.Yes ? WORDS[kind].pending : WORDS[kind].clean });
