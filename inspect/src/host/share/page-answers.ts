const TIMEOUT_MS = 5000;
const HTTP_ERROR_MIN = 400;

export async function pageAnswers(url: string): Promise<boolean> {
  const reply = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) }).catch(() => null);
  reply?.body?.cancel();
  return Boolean(reply) && reply!.status < HTTP_ERROR_MIN;
}
