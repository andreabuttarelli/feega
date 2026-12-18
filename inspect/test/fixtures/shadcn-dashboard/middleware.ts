import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE } from './lib/seed';

export function middleware(request: NextRequest) {
  if (request.cookies.get(SESSION_COOKIE)) {
    return NextResponse.next();
  }

  return NextResponse.redirect(new URL('/login', request.url));
}

export const config = { matcher: ['/dashboard', '/calendar/:path*', '/calendar', '/settings/:path*'] };
