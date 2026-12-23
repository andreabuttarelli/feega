const SEPARATOR = ' · ';

export const splitPresence = (line: string) => {
  const at = line.indexOf(SEPARATOR);
  if (at < 0) {
    return { lead: line, tail: '' };
  }

  return { lead: line.slice(0, at), tail: line.slice(at) };
};
