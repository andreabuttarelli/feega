export enum Entry {
  Open = 'open',
  Closed = 'closed'
}

export type Door = (userId: string) => Entry;

export const openDoor: Door = () => Entry.Open;

export const ownDoor = (owner: string): Door => (userId) => (owner && userId === owner ? Entry.Open : Entry.Closed);
