let tapped = '';

export const tapProject = (id: string): void => void (tapped = id);

export function takeTap(id: string): boolean {
  const mine = id !== '' && tapped === id;
  tapped = '';

  return mine;
}
