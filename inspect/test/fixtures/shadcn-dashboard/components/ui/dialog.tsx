'use client';

import * as React from 'react';
import * as Modal from '@radix-ui/react-dialog';
import { cn } from '@/lib/utils';

export const Dialog = Modal.Root;
export const DialogTitle = Modal.Title;
export const DialogDescription = Modal.Description;
export const DialogClose = Modal.Close;

export function DialogContent({ className, children, ...props }: React.ComponentProps<typeof Modal.Content>) {
  return (
    <Modal.Portal>
      <Modal.Overlay className="fixed inset-0 z-40 bg-black/50" />
      <Modal.Content className={cn('fixed top-1/2 left-1/2 z-50 grid w-full max-w-md -translate-x-1/2 -translate-y-1/2 gap-3 rounded-lg border border-slate-200 bg-white p-6 shadow-lg', className)} {...props}>
        {children}
      </Modal.Content>
    </Modal.Portal>
  );
}
