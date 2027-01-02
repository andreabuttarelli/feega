export enum ChatPlace {
  Here = 'here',
  Computer = 'computer',
  Cloud = 'cloud'
}

export type ChatAddress = { project: string; chat: string } & ({ place: ChatPlace.Here } | { place: ChatPlace.Computer; computer: string } | { place: ChatPlace.Cloud });

const SCHEME = 'chat:';
const SEPARATOR = '/';
const PART = /^[A-Za-z0-9_-]+$/;

export const writeAddress = (address: ChatAddress): string => {
  const where = address.place === ChatPlace.Computer ? [address.place, address.computer] : [address.place];

  return `${SCHEME}${[...where, address.project, address.chat].join(SEPARATOR)}`;
};

export const readAddress = (text: string): ChatAddress | null => {
  if (!text.startsWith(SCHEME)) {
    return null;
  }
  const [place, ...parts] = text.slice(SCHEME.length).split(SEPARATOR);
  const wanted = place === ChatPlace.Computer ? 3 : 2;
  if (parts.length !== wanted || !parts.every((part) => PART.test(part))) {
    return null;
  }
  const [project, chat] = parts.slice(-2) as [string, string];
  if (place === ChatPlace.Computer) {
    return { place, computer: parts[0]!, project, chat };
  }

  return place === ChatPlace.Here || place === ChatPlace.Cloud ? { place, project, chat } : null;
};
