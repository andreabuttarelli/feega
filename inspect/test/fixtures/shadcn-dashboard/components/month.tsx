'use client';

import { useState } from 'react';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

type Event = { id: string; title: string; date: string; time: string; notes: string };

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function cellsOf(year: number, month: number): (number | null)[] {
  const lead = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

  return [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
}

export function Month({ today, events }: { today: string; events: Event[] }) {
  const [open, setOpen] = useState<Event | null>(null);
  const [year, month, day] = today.split('-').map(Number);
  const prefix = today.slice(0, 7);

  return (
    <div className="grid gap-4">
      <h1 className="text-3xl font-semibold tracking-tight">
        {new Date(Date.UTC(year, month - 1, 1)).toLocaleString('en', { month: 'long', year: 'numeric', timeZone: 'UTC' })}
      </h1>
      <div className="grid grid-cols-7 gap-px rounded-xl border border-slate-200 bg-slate-200">
        {WEEKDAYS.map((name) => (
          <div key={name} className="bg-slate-50 p-2 text-xs font-medium text-slate-500">{name}</div>
        ))}
        {cellsOf(year, month - 1).map((cell, index) => (
          <div key={index} className="min-h-24 bg-white p-2 text-sm">
            {cell && <span className={cell === day ? 'rounded-full bg-slate-900 px-1.5 py-0.5 text-white' : ''}>{cell}</span>}
            {cell && events.filter((e) => e.date === `${prefix}-${String(cell).padStart(2, '0')}`).map((e) => (
              <button key={e.id} onClick={() => setOpen(e)} className="mt-1 block w-full truncate rounded bg-blue-100 px-1.5 py-0.5 text-left text-xs text-blue-900">
                {e.title}
              </button>
            ))}
          </div>
        ))}
      </div>
      <Dialog open={open !== null} onOpenChange={(next) => !next && setOpen(null)}>
        <DialogContent>
          <DialogTitle className="text-lg font-semibold">{open?.title}</DialogTitle>
          <DialogDescription className="text-sm text-slate-500">{open?.date} at {open?.time}</DialogDescription>
          <p className="text-sm">{open?.notes}</p>
          <DialogClose asChild>
            <Button variant="outline">Close</Button>
          </DialogClose>
        </DialogContent>
      </Dialog>
    </div>
  );
}
