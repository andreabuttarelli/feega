import type { ReactNode } from 'react';
import { Sheet } from './Sheet';
import { SheetRow } from './SheetRow';

export type FeegoRow = { id: string; title: string; note?: string; lead: ReactNode; onPress: () => void };

export function FeegoSheet({ title = 'Agent', rows, onClose }: { title?: string; rows: FeegoRow[]; onClose: () => void }) {
  return (
    <Sheet title={title} onClose={onClose}>
      {rows.map((row) => (
        <SheetRow key={row.id} title={row.title} note={row.note} lead={row.lead} chevron onPress={row.onPress} />
      ))}
    </Sheet>
  );
}
