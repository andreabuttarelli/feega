export enum Restore {
  Text = 'text',
  Page = 'page'
}

export const restoreFor = (unsavedText: string | null) => (unsavedText ? Restore.Text : Restore.Page);
