import { DEFAULT_TODAY } from './seed';

export function todayOf(param?: string): Date {
  const text = param ?? process.env.TODAY ?? DEFAULT_TODAY;

  return new Date(`${text}T12:00:00Z`);
}
