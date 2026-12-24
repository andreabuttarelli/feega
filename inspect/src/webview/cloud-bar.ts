import { CloudAct, type BarAction, type CloudWork } from '../cloud-work';
import { ENV_PAGE } from './cloud-menu';

const WEB = new URL(ENV_PAGE).origin;
const CONNECT_PATH = '/api/cloud/github';
const PROJECT_PATH = '/app/sandbox';
const INSTALLATIONS_FALLBACK = 'https://github.com/settings/installations';

type Ports = { ask: (act: CloudAct) => void; open: (url: string) => void };

const DOES: Record<BarAction, (work: CloudWork, ports: Ports) => void> = {
  connect: ({ project }, { open }) => open(`${WEB}${CONNECT_PATH}?next=${encodeURIComponent(`${PROJECT_PATH}/${project}`)}`),
  allow: ({ saved }, { ask, open }) => (open(saved?.allowUrl ?? INSTALLATIONS_FALLBACK), ask(CloudAct.Asked)),
  retry: (_work, { ask }) => ask(CloudAct.Retry),
  meant: (_work, { ask }) => ask(CloudAct.Meant),
  download: (_work, { ask }) => ask(CloudAct.Copy)
};

export const act = (action: BarAction, work: CloudWork, ports: Ports): void => DOES[action](work, ports);
