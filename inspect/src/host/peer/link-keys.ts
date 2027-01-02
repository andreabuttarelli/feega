import { createPrivateKey, generateKeyPairSync, sign } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const PRIVATE_FILE = 0o600;

type Held = { publicKey: string; privateKey: string; devices: Record<string, string> };

export type LinkKeys = { publicKey: string; sign: (text: string) => string; device: (host: string) => string | undefined; keep: (host: string, device: string | null) => Promise<void> };

const freshKeys = (): Held => {
  const pair = generateKeyPairSync('ed25519');

  return { publicKey: String(pair.publicKey.export({ format: 'jwk' }).x), privateKey: String(pair.privateKey.export({ format: 'pem', type: 'pkcs8' })), devices: {} };
};

const read = async (file: string): Promise<Held | null> => {
  try {
    const held = JSON.parse(await readFile(file, 'utf8')) as Partial<Held>;

    return held.publicKey && held.privateKey ? { publicKey: held.publicKey, privateKey: held.privateKey, devices: held.devices ?? {} } : null;
  } catch {
    return null;
  }
};

export async function linkKeys(file: string): Promise<LinkKeys> {
  const save = (held: Held) => writeFile(file, JSON.stringify(held), { mode: PRIVATE_FILE });
  let held = await read(file);
  if (!held) {
    held = freshKeys();
    await save(held);
  }
  const keys = held;

  return {
    publicKey: keys.publicKey,
    sign: (text) => sign(null, Buffer.from(text), createPrivateKey(keys.privateKey)).toString('base64url'),
    device: (host) => keys.devices[host],
    keep: async (host, device) => {
      if (device === null) {
        delete keys.devices[host];
      } else {
        keys.devices[host] = device;
      }
      await save(keys);
    }
  };
}
