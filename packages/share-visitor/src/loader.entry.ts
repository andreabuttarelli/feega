import { P2pPath } from '../../share-protocol/src/p2p';
import { connect } from './bridge';
import { startBridge } from './loader';

const guarded = <T>(run: () => T, otherwise: T): T => {
  try {
    return run();
  } catch {
    return otherwise;
  }
};

async function worker() {
  await navigator.serviceWorker.register(P2pPath.Worker, { scope: '/' });
  const registration = await navigator.serviceWorker.ready;

  return {
    post: (message: unknown) => registration.active?.postMessage(message),
    listen: (listener: (event: { data: unknown; ports: MessagePort[] }) => void) => navigator.serviceWorker.addEventListener('message', (event) => listener({ data: event.data, ports: [...event.ports] }))
  };
}

startBridge({
  supported: window.top === window && 'serviceWorker' in navigator && 'RTCPeerConnection' in window,
  now: Date.now,
  connect: () => connect({ rtc: (stun) => new RTCPeerConnection({ iceServers: [{ urls: [...stun] }] }) as never, fetch: (input, init) => fetch(input, init) }),
  memo: { read: (key) => guarded(() => sessionStorage.getItem(key), null), write: (key, value) => guarded(() => sessionStorage.setItem(key, value), undefined) },
  worker,
  report: (outcome) => void fetch(P2pPath.Report, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ outcome }), credentials: 'same-origin' }).catch(() => undefined)
}).catch(() => undefined);
