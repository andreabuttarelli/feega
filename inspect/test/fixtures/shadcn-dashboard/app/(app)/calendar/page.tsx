import { Month } from '@/components/month';
import { EVENTS } from '@/lib/seed';
import { todayOf } from '@/lib/today';

export default async function Calendar({ searchParams }: { searchParams: Promise<{ today?: string }> }) {
  const today = todayOf((await searchParams).today);

  return <Month today={today.toISOString().slice(0, 10)} events={EVENTS} />;
}
