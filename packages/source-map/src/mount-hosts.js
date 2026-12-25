import { pageMountUrl } from './page-mount-url.js';

const MOUNT_ROUTE = '/__feega/mount';

const PROPS_HASH = '#feega-props=';
const MAX_QUERY_LENGTH = 4096;

function routeMountUrl({ file, name, props }) {
  const text = JSON.stringify(props);
  const whole = `${MOUNT_ROUTE}?${new URLSearchParams({ file, name, props: text })}`;
  if (whole.length <= MAX_QUERY_LENGTH) {
    return whole;
  }

  return `${MOUNT_ROUTE}?${new URLSearchParams({ file, name })}${PROPS_HASH}${encodeURIComponent(text)}`;
}

export const propsOfHash = (hash) => (hash.startsWith(PROPS_HASH) ? JSON.parse(decodeURIComponent(hash.slice(PROPS_HASH.length))) : {});

const MOUNT_HOSTS = [
  { serves: (win) => Boolean(win.next?.version), urlOf: (win, request) => pageMountUrl(win.location, request) },
  { serves: () => true, urlOf: (_win, request) => routeMountUrl(request) }
];

export const mountUrlFor = (win, request) => MOUNT_HOSTS.find((host) => host.serves(win)).urlOf(win, request);
