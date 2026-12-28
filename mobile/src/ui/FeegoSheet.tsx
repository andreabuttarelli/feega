import type { ReactNode } from 'react';
import { Sheet } from './Sheet';
import { SheetRow } from './SheetRow';

export type FeegoRow = { id: string; title: string; note?: string; lead: ReactNode; onPress: () => void };

export function FeegoSheet({ rows, onClose }: { rows: FeegoRow[]; onClose: () => void }) {
  return (
    <Sheet title="Feego" onClose={onClose}>
      {rows.map((row) => (
        <SheetRow key={row.id} title={row.title} note={row.note} lead={row.lead} chevron onPress={row.onPress} />
      ))}
    </Sheet>
  );
}
