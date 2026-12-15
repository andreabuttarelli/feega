import { AppCategory, type AppsView } from '../host/apps-view';

export const connectors = $state<{ open: boolean; view: AppsView | null; search: string; category: AppCategory }>({ open: false, view: null, search: '', category: AppCategory.All });

export function openConnectors(): void {
  connectors.open = true;
}

export function closeConnectors(): void {
  connectors.open = false;
}
