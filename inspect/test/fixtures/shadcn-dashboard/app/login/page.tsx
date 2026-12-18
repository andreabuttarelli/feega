import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function Login() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50">
      <form method="post" action="/api/login" className="flex w-96 flex-col gap-4 rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
        <p className="text-sm text-slate-500">Use your work email.</p>
        <Input name="email" type="email" aria-label="Email" placeholder="Email" />
        <Input name="password" type="password" aria-label="Password" placeholder="Password" />
        <Button type="submit">Sign in</Button>
        <Link href="/forgot-password" className="text-center text-sm text-slate-500 underline">
          Forgot password?
        </Link>
      </form>
    </main>
  );
}
