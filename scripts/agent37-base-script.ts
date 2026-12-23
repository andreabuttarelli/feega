import { adapterInstall, hostInstall } from '../src/lib/server/cloud-sandbox/bootstrap';

const HOST_PACKAGE = process.argv[2] ?? 'feega@0.9.1';
const HOST_DIR = '/vercel/feegahost';

console.log(['set -e', `mkdir -p ${HOST_DIR}`, hostInstall(HOST_PACKAGE), adapterInstall()].join('\n'));
