import type { Component } from 'svelte';
import { iconOfName } from './view-icons';

export type OwnTab = { key: string; label: string; icon?: string };

type Icon = Component<{ size?: number }>;

export const ownTabs = $state<{ items: OwnTab[] }>({ items: [] });

export const iconOfOwnTab = (arg: string | null, fallback: Icon): Icon => {
  const own = arg === null ? undefined : ownTabs.items.find((item) => item.key === arg);

  return own ? iconOfName(own.icon) : fallback;
};
