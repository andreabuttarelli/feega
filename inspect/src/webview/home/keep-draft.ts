const QUIET_MS = 300;

export type DraftPorts = { store: () => { typed: string; draft: string | null }; send: (text: string) => void };

export function keepDraft({ store, send }: DraftPorts) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let kept: string | null = null;

  const save = () => {
    clearTimeout(timer);
    timer = undefined;
    const { typed, draft } = store();
    if (kept === null || draft !== null || typed === kept) {
      return;
    }
    kept = typed;
    send(typed);
  };

  const changed = () => {
    clearTimeout(timer);
    timer = setTimeout(save, QUIET_MS);
  };

  const heard = (text: string) => {
    if (kept !== null) {
      return;
    }
    kept = text;
    if (text && !store().typed) {
      store().draft = text;
    }
    changed();
  };

  return { heard, changed, flush: save };
}
