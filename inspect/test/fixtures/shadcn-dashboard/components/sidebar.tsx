'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';

const link = (active: boolean) => cn('block rounded-md px-3 py-2 text-sm hover:bg-slate-100', active && 'bg-slate-100 font-medium');

export function Sidebar() {
  const path = usePathname();

  return (
    <nav aria-label="Main" className="flex w-60 flex-col gap-1 border-r border-slate-200 bg-slate-50 p-3">
      <span className="px-3 py-2 text-lg font-semibold">Acme</span>
      <Link href="/dashboard" className={link(path === '/dashboard')}>Dashboard</Link>
      <Link href="/calendar" className={link(path.startsWith('/calendar'))}>Calendar</Link>
      <Collapsible defaultOpen={false}>
        <CollapsibleTrigger className="flex w-full items-center justify-between rounded-md px-3 py-2 text-sm hover:bg-slate-100">
          Settings <span aria-hidden>+</span>
        </CollapsibleTrigger>
        <CollapsibleContent className="ml-3 flex flex-col gap-1 border-l border-slate-200 pl-2">
          <Link href="/settings/profile" className={link(path === '/settings/profile')}>Profile</Link>
          <Link href="/settings/team" className={link(path === '/settings/team')}>Team</Link>
        </CollapsibleContent>
      </Collapsible>
    </nav>
  );
}
