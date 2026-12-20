export type PairingOffer = { host: string; port: number; token: string };

export type Paired = { url: string };

type Send = (url: string, init: { method: string; body: string }) => Promise<{ ok: boolean; json: () => Promise<{ session?: string }> }>;

const PAIR_SCHEME = 'feega:';
const PAIR_HOST = 'pair';
const REFUSED = 'The host refused the code. It works once and expires: switch Allow phone off and on for a new one.';

export function parsePairing(text: string): PairingOffer | null {
  try {
    const url = new URL(text);
    const host = url.searchParams.get('host');
    const port = Number(url.searchParams.get('port'));
    const token = url.searchParams.get('token');
    if (url.protocol !== PAIR_SCHEME || url.hostname !== PAIR_HOST || !host || !token || !Number.isInteger(port) || port <= 0) {
      return null;
    }

    return { host, port, token };
  } catch {
    return null;
  }
}

export async function pair(offer: PairingOffer, send: Send = fetch as unknown as Send): Promise<Paired> {
  const reply = await send(`http://${offer.host}:${offer.port}/pair`, { method: 'POST', body: JSON.stringify({ token: offer.token }) });
  const { session } = reply.ok ? await reply.json() : { session: undefined };
  if (!session) {
    throw new Error(REFUSED);
  }

  return { url: `ws://${offer.host}:${offer.port}/phone?session=${session}` };
}
