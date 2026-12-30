import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

export const REJOIN_PATH = '/__feega/rejoin';

export type Rejoined = { sid: string; hostToken: string; url: string; expiresAt: string };

enum Http {
  Ok = 200,
  BadRequest = 400,
  Unauthorized = 401,
  Conflict = 409,
  ServerError = 500
}

const BODY_MAX_BYTES = 8192;
const BEARER = /^Bearer (\S+)$/;

type Route = { token: string; swap: (share: Rejoined) => Promise<boolean> };

const sameToken = (given: string | null, token: string): boolean => {
  if (given === null || given.length !== token.length) {
    return false;
  }

  return timingSafeEqual(Buffer.from(given), Buffer.from(token));
};

async function bodyOf(request: IncomingMessage): Promise<string | null> {
  let text = '';
  for await (const chunk of request) {
    text += chunk;
    if (text.length > BODY_MAX_BYTES) {
      return null;
    }
  }

  return text;
}

function shareOf(text: string | null): Rejoined | null {
  try {
    const body = JSON.parse(text ?? '') as Partial<Rejoined>;
    const fields = [body.sid, body.hostToken, body.url, body.expiresAt];

    return fields.every((field) => typeof field === 'string' && field !== '') ? (body as Rejoined) : null;
  } catch {
    return null;
  }
}

const say = (response: ServerResponse, status: Http): true => {
  response.writeHead(status).end();

  return true;
};

export function rejoinRoute({ token, swap }: Route): (request: IncomingMessage, response: ServerResponse) => Promise<boolean> {
  return async (request, response) => {
    if (request.method !== 'POST' || new URL(request.url ?? '/', 'http://x').pathname !== REJOIN_PATH) {
      return false;
    }

    const given = request.headers.authorization?.match(BEARER)?.[1] ?? null;
    if (!sameToken(given, token)) {
      return say(response, Http.Unauthorized);
    }

    const share = shareOf(await bodyOf(request));
    if (!share) {
      return say(response, Http.BadRequest);
    }

    try {
      return say(response, (await swap(share)) ? Http.Ok : Http.Conflict);
    } catch {
      return say(response, Http.ServerError);
    }
  };
}
