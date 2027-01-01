export function newest<T>(use: (answer: T) => void) {
  let turn = 0;
  let waiting = 0;

  async function take(ask: () => Promise<T>): Promise<void> {
    turn += 1;
    waiting += 1;
    const mine = turn;

    try {
      const answer = await ask();
      if (mine === turn) {
        use(answer);
      }
    } finally {
      waiting -= 1;
    }
  }

  return {
    take,
    outdate: () => void (turn += 1),
    tick: async (ask: () => Promise<T>): Promise<void> => {
      if (waiting === 0) {
        await take(ask);
      }
    }
  };
}
