import type { HomeModel } from './host';
import { mountHome } from './home-app';
import { requester } from './vscode-requests';

declare function acquireVsCodeApi(): { postMessage: (message: unknown) => void };

const ask = requester(acquireVsCodeApi(), window);

mountHome({
  load: () => ask('model') as Promise<HomeModel>,
  post: (route, body) => ask(route, body),
  reload: () => undefined,
  pick: () => ask('pick') as Promise<string | null>
});
