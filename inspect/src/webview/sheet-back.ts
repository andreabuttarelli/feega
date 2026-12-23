export type HistoryPort = { push: () => void; go: (steps: number) => void };

export function sheetBack(port: HistoryPort) {
  let entries = 0;
  let ownPops = 0;

  return {
    sync(depth: number) {
      if (depth > entries) {
        while (entries < depth) {
          port.push();
          entries += 1;
        }
        return;
      }
      if (depth < entries) {
        port.go(depth - entries);
        ownPops += 1;
        entries = depth;
      }
    },
    popped() {
      if (ownPops > 0) {
        ownPops -= 1;
        return false;
      }
      if (entries === 0) {
        return false;
      }
      entries -= 1;

      return true;
    }
  };
}
