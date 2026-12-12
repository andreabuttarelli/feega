import { describe, expect, it } from 'vitest';
import { isLoginPath, isLoginStatus, landedOnLogin, LOGIN_PATHS } from './login-page';

describe('isLoginPath', () => {
  it.each(LOGIN_PATHS.map((row) => [row.path, row.match] as const))('%s is a login page (%s)', (path, match) => {
    expect(isLoginPath(path)).toBe(true);
    expect(isLoginPath(path.toUpperCase())).toBe(true);
    expect(isLoginPath(`${path}/`)).toBe(true);
    expect(isLoginPath(`/it${path}`)).toBe(true);
    expect(isLoginPath(`/pt-BR${path}`)).toBe(true);
    expect(isLoginPath(`${path}/deeper`)).toBe(match === 'prefix');
    expect(isLoginPath(`${path}?next=/x`.split('?')[0])).toBe(true);
  });

  it('lists the paths the founder named', () => {
    expect(LOGIN_PATHS.map((row) => row.path)).toEqual(['/login', '/signin', '/sign-in', '/log-in', '/auth', '/logout', '/signout', '/sign-out', '/session/new', '/account/login', '/users/sign_in']);
  });

  it('does not take other pages for login pages', () => {
    ['/', '/pricing', '/blog/login-tips', '/authors', '/dashboard', '/loginx'].forEach((path) => expect(isLoginPath(path), path).toBe(false));
  });
});

describe('isLoginStatus', () => {
  it('takes 401 and 403', () => {
    expect([200, 302, 401, 403, 404, 500].map(isLoginStatus)).toEqual([false, false, true, true, false, false]);
  });
});

describe('landedOnLogin', () => {
  it('counts a redirect to a login path', () => {
    expect(landedOnLogin({ path: '/dashboard', status: 302, location: 'http://localhost:3000/login?next=/dashboard' })).toBe(true);
    expect(landedOnLogin({ path: '/dashboard', status: 307, location: '/it/signin' })).toBe(true);
  });

  it('does not count a redirect elsewhere', () => {
    expect(landedOnLogin({ path: '/a', status: 302, location: '/b' })).toBe(false);
  });

  it('counts a page whose own path is a login path', () => {
    expect(landedOnLogin({ path: '/login', status: 200 })).toBe(true);
  });

  it('counts a 401 or 403 answer', () => {
    expect(landedOnLogin({ path: '/dashboard', status: 401 })).toBe(true);
    expect(landedOnLogin({ path: '/dashboard', status: 403 })).toBe(true);
  });

  it('counts nothing for an ordinary page', () => {
    expect(landedOnLogin({ path: '/dashboard', status: 200 })).toBe(false);
  });
});
