export enum RailEntry {
  Rename = 'rename',
  Archive = 'archive',
  Delete = 'delete'
}

export const isMenuKey = (event: KeyboardEvent): boolean => event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10');
