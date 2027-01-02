const REQUEST_CONTEXT = Symbol.for('@vercel/request-context');

type Context = { waitUntil?: (work: Promise<unknown>) => void };

const contextNow = (): Context | undefined => (globalThis as { [REQUEST_CONTEXT]?: { get?: () => Context } })[REQUEST_CONTEXT]?.get?.();

export async function afterReply(work: () => Promise<void>): Promise<void> {
  const running = work().catch((error: unknown) => console.error(`work after the reply failed: ${String(error)}`));

  contextNow()?.waitUntil?.(running);
}
