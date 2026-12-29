export enum Entry {
  Open = 'open',
  Proof = 'proof',
  Closed = 'closed'
}

export type Door = (userId: string) => Entry;

export const openDoor: Door = () => Entry.Open;

export const ownDoor = (owner: string, byHand: () => boolean): Door => (userId) => {
  if (!owner || userId !== owner) {
    return Entry.Closed;
  }

  return byHand() ? Entry.Open : Entry.Proof;
};
