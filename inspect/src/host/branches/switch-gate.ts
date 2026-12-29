export type SwitchGate = ReturnType<typeof switchGate>;

export function switchGate() {
  let tail: Promise<unknown> = Promise.resolve();

  const hold = <T>(work: () => Promise<T> | T): Promise<T> => {
    const next = tail.then(work, work);
    tail = next.catch(() => undefined);

    return next;
  };

  return { hold };
}
