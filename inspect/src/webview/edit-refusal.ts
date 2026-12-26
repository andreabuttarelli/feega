export enum Restore {
  Text = 'text',
  Page = 'page'
}

export const restoreFor = (unsavedText: string | null) => (unsavedText ? Restore.Text : Restore.Page);

const NOTE: Record<Restore, string> = {
  [Restore.Text]: 'This text could not be saved, so it went back',
  [Restore.Page]: 'This change could not be saved, so the page went back'
};

export const refusalNote = (restore: Restore) => NOTE[restore];

export const refusalText = (restore: Restore, reason: string | undefined) => (reason ? `${refusalNote(restore)}. ${reason}` : refusalNote(restore));

export const NO_ANSWER_NOTE = 'This text got no answer, so it went back';
