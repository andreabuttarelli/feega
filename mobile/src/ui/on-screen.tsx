import { createContext, useCallback, useContext, useState, useSyncExternalStore, type ReactNode } from 'react';

const OnScreen = createContext(true);

export const useOnScreen = (): boolean => useContext(OnScreen);

type RowsInView = { has: (id: string) => boolean; follow: (heard: () => void) => () => void; onViewableItemsChanged: (change: { viewableItems: { key: string }[] }) => void };

function createRowsInView(): RowsInView {
  const listeners = new Set<() => void>();
  let ids = new Set<string>();

  return {
    has: (id) => ids.has(id),
    follow: (heard) => {
      listeners.add(heard);

      return () => listeners.delete(heard);
    },
    onViewableItemsChanged: ({ viewableItems }) => {
      ids = new Set(viewableItems.map((one) => one.key));
      listeners.forEach((heard) => heard());
    }
  };
}

export const useRowsInView = (): RowsInView => useState(createRowsInView)[0];

export function ShownWhile({ shown, children }: { shown: boolean; children: ReactNode }) {
  const outer = useOnScreen();

  return <OnScreen.Provider value={outer && shown}>{children}</OnScreen.Provider>;
}

export function RowInView({ id, rows, children }: { id: string; rows: RowsInView; children: ReactNode }) {
  const shown = useSyncExternalStore(rows.follow, useCallback(() => rows.has(id), [rows, id]));

  return <ShownWhile shown={shown}>{children}</ShownWhile>;
}
