import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function ForgotPassword() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50">
      <form className="flex w-96 flex-col gap-4 rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-semibold tracking-tight">Reset your password</h1>
        <p className="text-sm text-slate-500">We will email you a link to choose a new one.</p>
        <Input name="email" type="email" aria-label="Email" placeholder="Email" />
        <Button type="button">Send reset link</Button>
        <Link href="/login" className="text-center text-sm text-slate-500 underline">
          Back to sign in
        </Link>
      </form>
    </main>
  );
}
