import { createServer, type Server } from 'node:http';

const page = (body: string) => `<!doctype html><html><head><meta charset="utf-8"><title>Acme</title><style>body{font:16px system-ui;margin:0;display:grid;place-items:center;height:100vh;background:#f6f6f4;color:#111}main{padding:32px 40px;border-radius:12px;background:#fff;box-shadow:0 1px 3px #0002}h1{margin:0 0 6px;font-size:22px}p{margin:0;color:#666}</style></head><body><main>${body}</main></body></html>`;

export const SESSION_COOKIE = 'sid';
export const SESSION_VALUE = 'chrome-session';

export function sessionApp(): Server {
  return createServer((req, res) => {
    const signedIn = (req.headers.cookie ?? '').split('; ').includes(`${SESSION_COOKIE}=${SESSION_VALUE}`);
    if (!signedIn) {
      res.writeHead(401, { 'content-type': 'text/html' }).end(page('<h1>401</h1><p>Sign in to see your dashboard.</p>'));
      return;
    }
    res.writeHead(200, { 'content-type': 'text/html' }).end(page('<h1>Welcome back, Ada</h1><p>Your dashboard, signed in with your browser session.</p>'));
  });
}

const LOGIN_PAGE = page('<h1>Sign in to Acme</h1><p>Email and password, or use your session.</p>');

export function loginApp(): Server {
  return createServer((req, res) => {
    const signedIn = (req.headers.cookie ?? '').split('; ').includes(`${SESSION_COOKIE}=${SESSION_VALUE}`);
    if (req.url?.startsWith('/login') && signedIn) {
      res.writeHead(302, { location: '/' }).end();
      return;
    }
    if (req.url?.startsWith('/login')) {
      res.writeHead(200, { 'content-type': 'text/html' }).end(LOGIN_PAGE);
      return;
    }
    if (!signedIn) {
      res.writeHead(302, { location: '/login?next=/' }).end();
      return;
    }
    res.writeHead(200, { 'content-type': 'text/html' }).end(page('<h1>Welcome back, Ada</h1><p>Your dashboard, signed in with your browser session.</p>'));
  });
}
