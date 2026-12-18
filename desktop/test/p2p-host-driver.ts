import { createServer } from 'node:http';
import { FrameType, decodeFrame, jsonOf, type ReqHead } from '../../packages/share-protocol/src/frame';
import { Reassembler } from '../../packages/share-protocol/src/p2p-wire';
import { CandidatePolicy } from '../../inspect/src/host/share/p2p/candidates';
import { loadRuntime } from '../../inspect/src/host/share/p2p/datachannel-runtime';
import type { PeerRuntime } from '../../inspect/src/host/share/p2p/runtime';
import { shareClient } from '../../inspect/src/host/share/client';

type Config = { relayUrl: string; hostToken: string; visitorOrigin: string };

const PAGE_PATH = '/app.html';
const MAX_REQUEST_BYTES = 1 << 20;
const PAGE = '<!doctype html><html><head><title>shared app</title></head><body><h1>shared</h1></body></html>';
const SCRIPT = 'window.lateLoaded = (window.lateLoaded || 0) + 1;';

const config = JSON.parse(process.env.DRIVER_CONFIG ?? '{}') as Config;
const say = (event: Record<string, unknown>) => console.log(JSON.stringify(event));

function listening(server: ReturnType<typeof createServer>) {
  return new Promise<number>((resolve) => server.listen(0, '127.0.0.1', () => resolve((server.address() as { port: number }).port)));
}

function watched(inner: PeerRuntime): PeerRuntime {
  return {
    accept: async (offer, stun) => {
      const accepted = await inner.accept(offer, stun);
      const channel = accepted.channel.then((open) => {
        const reassembler = new Reassembler(MAX_REQUEST_BYTES);

        return {
          ...open,
          onMessage: (listener: (part: Uint8Array) => void) =>
            open.onMessage((part) => {
              const whole = reassembler.push(part.slice());
              const frame = whole && decodeFrame(whole);
              if (frame && frame.type === FrameType.ReqHead) {
                say({ channelRequest: jsonOf<ReqHead>(frame)!.path });
              }
              listener(part);
            })
        };
      });

      return { ...accepted, channel };
    }
  };
}

async function main() {
  const app = createServer((request, response) => {
    const html = request.url === PAGE_PATH;
    response.setHeader('content-type', html ? 'text/html; charset=utf-8' : 'text/javascript');
    response.end(html ? PAGE : SCRIPT);
  });
  const editor = createServer((_request, response) => response.end('editor'));
  const [appPort, editorPort] = await Promise.all([listening(app), listening(editor)]);
  const loaded = await loadRuntime(CandidatePolicy.All, process.env);

  say({ runtime: loaded !== null, versions: { electron: process.versions.electron ?? null, node: process.versions.node } });

  const host = shareClient({
    relayUrl: config.relayUrl,
    hostToken: config.hostToken,
    editorUrl: `http://127.0.0.1:${editorPort}`,
    appUrl: `http://127.0.0.1:${appPort}`,
    visitorOrigin: config.visitorOrigin,
    peers: loaded ? watched(loaded) : undefined,
    onTransport: (transport) => say({ transport })
  });

  await host.ready;
  say({ ready: true });
  process.stdin.on('end', () => process.exit(0));
  process.stdin.resume();
}

void main();
