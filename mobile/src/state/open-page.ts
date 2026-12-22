import { router } from 'expo-router';

export type OpenPage = { url: string; title: string };

let current: OpenPage = { url: '', title: '' };

export function openPage(page: OpenPage): void {
  current = page;
  router.push('/page');
}

export const openedPage = (): OpenPage => current;
