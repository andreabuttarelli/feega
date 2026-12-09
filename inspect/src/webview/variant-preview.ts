type Effects = { current: () => string | null; show: (option: string | null) => void; write: (option: string) => void };

export function previewer(effects: Effects) {
  let showing = false;

  return {
    hover(option: string) {
      if (option === effects.current()) {
        return;
      }
      showing = true;
      effects.show(option);
    },
    leave() {
      if (!showing) {
        return;
      }
      showing = false;
      effects.show(null);
    },
    commit(option: string) {
      showing = false;
      effects.write(option);
    }
  };
}
