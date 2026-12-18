import { NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/lib/seed';

const SEE_OTHER = 303;

export async function POST(request: Request) {
  const response = NextResponse.redirect(new URL('/login', request.url), SEE_OTHER);
  response.cookies.set(SESSION_COOKIE, '', { path: '/', maxAge: 0 });

  return response;
}
