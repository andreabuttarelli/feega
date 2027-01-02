class IdleObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

globalThis.IntersectionObserver ??= IdleObserver as never;
globalThis.ResizeObserver ??= IdleObserver as never;

if (typeof HTMLDialogElement !== 'undefined') {
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
}

const noMotion = () => ({ cancel() {}, finish() {}, pause() {}, play() {}, currentTime: 0, onfinish: null, finished: Promise.resolve() });

Element.prototype.animate ??= noMotion as never;

class IdleSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  readyState = IdleSocket.CONNECTING;
  addEventListener() {}
  removeEventListener() {}
  send() {}
  close() {
    this.readyState = IdleSocket.CLOSED;
  }
}

globalThis.WebSocket = IdleSocket as never;
