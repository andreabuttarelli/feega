type Tapped = { id: string; app: string | undefined };

let tapped: Tapped | null = null;

export const tapProject = (id: string, app?: string): void => void (tapped = { id, app });

export function takeTap(id: string): { app: string | undefined } | null {
  const mine = id !== '' && tapped?.id === id ? { app: tapped.app } : null;
  tapped = null;

  return mine;
}
