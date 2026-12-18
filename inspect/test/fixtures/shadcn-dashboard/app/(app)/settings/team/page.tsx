import { TEAM } from '@/lib/seed';

export default function Team() {
  return (
    <section className="grid max-w-xl gap-4">
      <h1 className="text-3xl font-semibold tracking-tight">Team</h1>
      <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200">
        {TEAM.map((member) => (
          <li key={member.name} className="flex items-center justify-between px-4 py-3">
            <span>{member.name}</span>
            <span className="text-sm text-slate-500">{member.role}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
