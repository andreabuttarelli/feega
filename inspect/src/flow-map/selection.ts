export type Link = { id: string; from: string; to: string };

export enum Pick {
  None = 'none',
  Page = 'page',
  Line = 'line',
  Entry = 'entry'
}

export type Selection = { kind: Pick; id?: string };
export type Lit = { lines: Set<string>; pages: Set<string> };

const reach = (start: string, links: Link[]): Lit => {
  const pages = new Set([start]);
  const lines = new Set<string>();
  let layer = [start];
  while (layer.length > 0) {
    const next: string[] = [];
    for (const link of links.filter((one) => layer.includes(one.from))) {
      lines.add(link.id);
      if (!pages.has(link.to)) {
        pages.add(link.to);
        next.push(link.to);
      }
    }
    layer = next;
  }

  return { lines, pages };
};

export function litBy(selection: Selection, links: Link[]): Lit | null {
  const id = selection.id ?? '';
  if (selection.kind === Pick.Entry) {
    return reach(id, links);
  }
  if (selection.kind === Pick.Page) {
    const touching = links.filter((link) => link.from === id || link.to === id);

    return { lines: new Set(touching.map((link) => link.id)), pages: new Set([id, ...touching.flatMap((link) => [link.from, link.to])]) };
  }
  if (selection.kind === Pick.Line) {
    const link = links.find((one) => one.id === id);

    return link ? { lines: new Set([link.id]), pages: new Set([link.from, link.to]) } : null;
  }

  return null;
}
