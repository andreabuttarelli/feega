export type ChatFact = { id: string; title: string; at: number; running: boolean; cwd: string };

export type Matched = { byTree: Map<string, ChatFact[]>; orphans: ChatFact[] };

const slash = (path: string) => path.replace(/\\/g, '/');

export const within = (dir: string, tree: string): boolean => {
  const here = slash(dir);
  const root = slash(tree);

  return here === root || here.startsWith(`${root}/`);
};

export function matchChats(trees: string[], chats: ChatFact[]): Matched {
  const byTree = new Map<string, ChatFact[]>(trees.map((tree) => [tree, []]));
  const deepestFirst = [...trees].sort((a, b) => b.length - a.length);
  const orphans: ChatFact[] = [];

  for (const chat of chats) {
    const home = deepestFirst.find((tree) => within(chat.cwd, tree));
    if (home === undefined) {
      orphans.push(chat);
      continue;
    }

    byTree.get(home)!.push(chat);
  }

  return { byTree, orphans };
}
