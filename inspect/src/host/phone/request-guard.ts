import { isIP } from 'node:net';

export type PhoneHeaders = { host?: string; origin?: string };

const nameOf = (host: string, port: number): string | null => {
  const tail = `:${port}`;

  return host.endsWith(tail) ? host.slice(0, -tail.length) : null;
};

const namesItself = (headers: PhoneHeaders): boolean => headers.origin === `http://${headers.host}`;

export function phoneRequestRefused(headers: PhoneHeaders, port: number, ownNames: string[]): boolean {
  if (headers.origin !== undefined && !namesItself(headers)) {
    return true;
  }

  const name = nameOf((headers.host ?? '').toLowerCase(), port);
  if (name === null) {
    return true;
  }

  return isIP(name.replace(/^\[|\]$/g, '')) === 0 && !ownNames.map((own) => own.toLowerCase()).includes(name);
}
