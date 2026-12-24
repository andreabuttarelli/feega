import { MEMBER, authUrl, keepRigFor, startRig } from './offline-rig';

const { state, relay, host } = await startRig();
console.log('offline rig up', JSON.stringify(state));
console.log(await authUrl(state, MEMBER));
await keepRigFor(Number(process.env.RIG_MIN ?? 60));
host.stop();
relay.stop();
process.exit(0);
