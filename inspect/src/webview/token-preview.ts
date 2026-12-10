export type TokenPreviewPorts = {
  show: (name: string, value: string) => void;
  release: (name: string) => void;
  settle: (name: string, value: string) => void;
};

export function tokenPreview(ports: TokenPreviewPorts) {
  const shown = new Map<string, string>();
  const saved = new Set<string>();

  return {
    show(name: string, value: string) {
      shown.set(name, value);
      saved.delete(name);
      ports.show(name, value);
    },
    save(name: string) {
      saved.add(name);
    },
    close(name: string) {
      if (shown.has(name) && !saved.has(name)) {
        shown.delete(name);
        ports.release(name);
      }
    },
    caughtUp() {
      for (const [name, value] of [...shown].filter(([name]) => saved.has(name))) {
        shown.delete(name);
        saved.delete(name);
        ports.settle(name, value);
      }
    }
  };
}
