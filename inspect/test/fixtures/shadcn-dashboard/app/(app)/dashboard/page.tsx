import { EVENTS } from '@/lib/seed';
import { todayOf } from '@/lib/today';

const STATS = [
  { label: 'Open tasks', value: '24' },
  { label: 'Meetings', value: String(EVENTS.length) },
  { label: 'Team members', value: '3' }
];

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ today?: string }> }) {
  const today = todayOf((await searchParams).today);

  return (
    <section className="grid gap-6">
      <h1 className="text-3xl font-semibold tracking-tight">Dashboard</h1>
      <p className="text-slate-500">Today is {today.toISOString().slice(0, 10)}.</p>
      <div className="grid grid-cols-3 gap-4">
        {STATS.map((stat) => (
          <div key={stat.label} className="rounded-xl border border-slate-200 p-6">
            <div className="text-sm text-slate-500">{stat.label}</div>
            <div className="mt-2 text-4xl font-semibold">{stat.value}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
