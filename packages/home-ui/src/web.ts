import type { HomeModel } from './host';
import { mountHome } from './home-app';

const HEADER = { 'x-feega-home': '1', 'content-type': 'application/json' };
const API = '/home/api/';

mountHome({
  load: () => fetch(`${API}model`, { headers: HEADER }).then((reply) => reply.json() as Promise<HomeModel>),
  post: (route, body) => fetch(`${API}${route}`, { method: 'POST', headers: HEADER, body: JSON.stringify(body) }).then((reply) => reply.json()),
  reload: () => location.reload()
});
