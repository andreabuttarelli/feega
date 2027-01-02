import { readBodyLimited } from '../../../../packages/limited-body/src';

export type JsonRead = { ok: true; body: unknown } | { ok: false; tooLarge: boolean };

export async function readJsonLimited(request: Request, maxBytes: number): Promise<JsonRead> {
  const bytes = await readBodyLimited(request, maxBytes);
  if (bytes === null) {
    return { ok: false, tooLarge: true };
  }

  try {
    return { ok: true, body: JSON.parse(new TextDecoder().decode(bytes)) };
  } catch {
    return { ok: false, tooLarge: false };
  }
}
