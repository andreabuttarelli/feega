export const LOCKED_GLOBALS = ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'indexedDB', 'caches', 'Worker', 'SharedWorker', 'BroadcastChannel', 'WebTransport', 'WebSocketStream'];

export function lockdown(scope: Record<string, unknown>, names: string[] = LOCKED_GLOBALS) {
  for (const name of names) {
    if (name in scope) {
      Object.defineProperty(scope, name, { value: undefined, writable: false, configurable: false });
    }
  }
}

export function instrument(scope: Record<string, any>) {
  const send = (notice: unknown) => scope.postMessage(notice);
  const text = (value: unknown) => (value instanceof Error ? value.message : String(value));
  for (const level of ['log', 'info', 'warn', 'error']) {
    const original = scope.console[level].bind(scope.console);
    scope.console[level] = (...args: unknown[]) => {
      send({ type: 'log', level, text: args.map(text).join(' ') });
      original(...args);
    };
  }
  scope.addEventListener('error', (event: { message: string }) => send({ type: 'error', text: event.message }));
  scope.addEventListener('unhandledrejection', (event: { reason: unknown }) => send({ type: 'error', text: text(event.reason) }));
  scope.addEventListener('message', (event: { data: { type?: string } | null }) => event.data?.type === 'ping' && send({ type: 'pong' }));
}

export const LOCKDOWN_SOURCE = `(${lockdown.toString()})(self, ${JSON.stringify(LOCKED_GLOBALS)});(${instrument.toString()})(self);`;
