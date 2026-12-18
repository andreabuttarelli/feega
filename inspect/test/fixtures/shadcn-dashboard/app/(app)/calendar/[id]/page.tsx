import { notFound } from 'next/navigation';
import { EVENTS } from '@/lib/seed';

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const event = EVENTS.find((e) => e.id === (await params).id);
  if (!event) {
    notFound();
  }

  return (
    <section className="grid max-w-xl gap-3">
      <h1 className="text-3xl font-semibold tracking-tight">{event.title}</h1>
      <p className="text-slate-500">{event.date} at {event.time}</p>
      <p>{event.notes}</p>
    </section>
  );
}
