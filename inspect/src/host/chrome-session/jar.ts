import type { Cookie } from './cookies';

const SEPARATOR = '; ';

const nameOf = (pair: string) => pair.slice(0, pair.indexOf('=')).trim();

const pathMatches = (cookiePath: string, requestPath: string) => requestPath === cookiePath || requestPath.startsWith(cookiePath.endsWith('/') ? cookiePath : `${cookiePath}/`);

export class CookieJar {
  private cookies: Cookie[] = [];

  get size(): number {
    return this.cookies.length;
  }

  set(cookies: Cookie[]): void {
    this.cookies = [...cookies];
  }

  clear(): void {
    this.cookies = [];
  }

  yieldTo(setCookies: string[]): void {
    const names = new Set(setCookies.map(nameOf));
    this.cookies = this.cookies.filter((cookie) => !names.has(cookie.name));
  }

  header(existing: string | undefined, requestPath: string): string | undefined {
    const held = existing ? existing.split(SEPARATOR) : [];
    const heldNames = new Set(held.map(nameOf));
    const added = this.cookies
      .filter((cookie) => !heldNames.has(cookie.name) && pathMatches(cookie.path, requestPath))
      .sort((a, b) => b.path.length - a.path.length)
      .map((cookie) => `${cookie.name}=${cookie.value}`);
    const all = [...held, ...added];

    return all.length > 0 ? all.join(SEPARATOR) : undefined;
  }
}
