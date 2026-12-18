import { Sidebar } from '@/components/sidebar';
import { UserMenu } from '@/components/user-menu';
import { SEED_USER } from '@/lib/seed';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex flex-1 flex-col">
        <header className="flex h-14 items-center justify-end border-b border-slate-200 px-6">
          <UserMenu name={SEED_USER.name} email={SEED_USER.email} />
        </header>
        <main className="flex-1 p-8">{children}</main>
      </div>
    </div>
  );
}
