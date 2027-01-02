export type TeamMenuEntry = { id: string; name: string; current: boolean };

export function teamMenu(workspaces: { id: string; name: string }[], currentId: string): TeamMenuEntry[] {
  return workspaces.map((w) => ({ id: w.id, name: w.name, current: w.id === currentId }));
}
