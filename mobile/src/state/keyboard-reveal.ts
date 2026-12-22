export enum Reveal {
  None,
  Scroll,
  CloseKeyboardAndScroll
}

type Seen = { waiting: number; keyboard: boolean };

export const revealOf = ({ waiting, keyboard }: Seen): Reveal => {
  if (waiting === 0) {
    return Reveal.None;
  }

  return keyboard ? Reveal.CloseKeyboardAndScroll : Reveal.Scroll;
};
