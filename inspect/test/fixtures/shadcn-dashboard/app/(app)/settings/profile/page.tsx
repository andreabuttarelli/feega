import { Input } from '@/components/ui/input';
import { SEED_USER } from '@/lib/seed';

export default function Profile() {
  return (
    <section className="grid max-w-md gap-4">
      <h1 className="text-3xl font-semibold tracking-tight">Profile</h1>
      <Input aria-label="Name" defaultValue={SEED_USER.name} />
      <Input aria-label="Email" defaultValue={SEED_USER.email} />
    </section>
  );
}
