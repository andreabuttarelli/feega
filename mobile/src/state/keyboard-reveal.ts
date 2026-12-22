export enum Reveal {
  None,
  Scroll,
  CloseKeyboardAndScroll
}

type Seen = { waiting: number; before: number; keyboard: boolean };

export const revealOf = ({ waiting, before, keyboard }: Seen): Reveal => {
  if (waiting === 0) {
    return Reveal.None;
  }

  return waiting > before && keyboard ? Reveal.CloseKeyboardAndScroll : Reveal.Scroll;
};
