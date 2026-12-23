import Module from 'node:module';
import { join } from 'node:path';
import { isExpoTransformer, withFeegaPlugin } from './expo-preload.ts';

declare const __dirname: string;

const PLUGIN_FILE = join(__dirname, 'expo-babel.cjs');
const TRANSFORMER_NAME = 'babel-transformer';

type Internals = {
  _load: (request: string, parent: unknown, isMain: boolean) => unknown;
  _resolveFilename: (request: string, parent: unknown, isMain: boolean) => string;
};

const internals = Module as unknown as Internals;
const load = internals._load;
const stamped = new WeakMap<object, object>();

function resolved(request: string, parent: unknown, isMain: boolean): string {
  try {
    return internals._resolveFilename(request, parent, isMain);
  } catch {
    return '';
  }
}

internals._load = function feegaLoad(this: unknown, request, parent, isMain) {
  const out = load.call(this, request, parent, isMain) as object | null;
  if (!out || !request.includes(TRANSFORMER_NAME) || !isExpoTransformer(resolved(request, parent, isMain))) {
    return out;
  }

  if (!stamped.has(out)) {
    stamped.set(out, withFeegaPlugin(out as never, PLUGIN_FILE));
  }

  return stamped.get(out);
};
