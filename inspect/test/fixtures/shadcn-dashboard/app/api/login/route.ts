import { NextResponse } from 'next/server';
import { SEED_USER, SESSION_COOKIE } from '@/lib/seed';

const SEE_OTHER = 303;

export async function POST(request: Request) {
  const form = await request.formData();
  const ok = form.get('email') === SEED_USER.email && form.get('password') === SEED_USER.password;
  const response = NextResponse.redirect(new URL(ok ? '/dashboard' : '/login?error=1', request.url), SEE_OTHER);
  if (ok) {
    response.cookies.set(SESSION_COOKIE, 'ok', { path: '/', httpOnly: true, sameSite: 'lax' });
  }

  return response;
}
