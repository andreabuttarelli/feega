import { withLooks, type Looks } from '../../../packages/faces/src';

export async function readLooks(read: () => Promise<string | null>): Promise<Looks | null> {
  let raw: string | null;
  try {
    raw = await read();
  } catch {
    return null;
  }

  try {
    return raw ? (JSON.parse(raw) as Looks) : {};
  } catch {
    return {};
  }
}

export const looksFor = (stored: Looks | null, projects: string[]): Looks => withLooks(stored ?? {}, projects);
