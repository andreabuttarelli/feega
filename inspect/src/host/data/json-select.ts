type Step = { key: string } | { index: number } | { all: true };

const SEGMENT = /^(?:\.([A-Za-z_$][\w$-]*)|\.\*|\[(\d+)\]|\[\*\]|\[(?:'([^']*)'|"([^"]*)")\])/;

function stepsOf(path: string): Step[] {
  let rest = path.startsWith('$') ? path.slice(1) : `.${path}`;
  const steps: Step[] = [];
  while (rest) {
    const match = SEGMENT.exec(rest);
    if (!match) {
      throw new Error(`Unsupported path "${path}". Use keys, [0] and [*], for example $.data.items[*]`);
    }
    const [text, key, index, single, double] = match;
    steps.push(index !== undefined ? { index: Number(index) } : (key ?? single ?? double) !== undefined ? { key: (key ?? single ?? double)! } : { all: true });
    rest = rest.slice(text.length);
  }

  return steps;
}

const record = (node: unknown): node is Record<string, unknown> => node !== null && typeof node === 'object';

export function select(value: unknown, path: string | undefined): unknown {
  if (!path || path === '$') {
    return value;
  }
  const missing = () => new Error(`Nothing at "${path}" in the data`);
  let nodes: unknown[] = [value];
  let spread = false;
  for (const step of stepsOf(path)) {
    if ('all' in step) {
      spread = true;
      nodes = nodes.flatMap((node) => {
        if (Array.isArray(node)) {
          return node;
        }
        if (record(node)) {
          return Object.values(node);
        }

        throw missing();
      });
      continue;
    }
    nodes = nodes.map((node) => {
      const next = 'index' in step ? (Array.isArray(node) ? node[step.index] : undefined) : record(node) ? (node as Record<string, unknown>)[step.key] : undefined;
      if (next === undefined) {
        throw missing();
      }

      return next;
    });
  }

  return spread ? nodes : nodes[0];
}
