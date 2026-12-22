import { connect } from 'node:net';

const EDITOR_HOST = 'localhost';
const IPV6_LOOPBACK = '::1';
const PROBE_MS = 300;

export function editorSiteUrl(url: string): string {
  if (!URL.canParse(url)) {
    return url;
  }

  const editor = new URL(url);
  editor.hostname = EDITOR_HOST;

  return editor.toString();
}

const answersOnV6 = (port: number) =>
  new Promise<boolean>((resolve) => {
    const socket = connect({ host: IPV6_LOOPBACK, port, timeout: PROBE_MS });
    socket.once('connect', () => (socket.destroy(), resolve(true)));
    socket.once('timeout', () => (socket.destroy(), resolve(false)));
    socket.once('error', () => resolve(false));
  });

export async function editorUrlFor(url: string): Promise<string> {
  if (!URL.canParse(url)) {
    return url;
  }

  return (await answersOnV6(Number(new URL(url).port))) ? url : editorSiteUrl(url);
}
