import { controlsByName } from './component-props.ts';
import { injectSource } from './inject.ts';
import { gateSource } from './state-gates.ts';
import { sourceId } from './source-id.ts';

type LoaderContext = { resourcePath: string; getOptions(): { root: string } };

const REGISTRY = '__feegaControls';
const DEPENDENCY = /[\\/]node_modules[\\/]/;
const APP_ROUTER = /^(?:src\/)?app\//;

function registration(source: string, resourcePath: string, id: string): string {
  const controls = controlsByName(source, resourcePath);
  return controls ? `\n;globalThis.${REGISTRY} = Object.assign(globalThis.${REGISTRY} ?? {}, ${JSON.stringify({ [id]: controls })});\n` : '';
}

export default function feegaSourceLoader(this: LoaderContext, source: string): string {
  if (DEPENDENCY.test(this.resourcePath)) {
    return source;
  }

  const { root } = this.getOptions();
  const id = sourceId(root, this.resourcePath);
  const stamped = injectSource(source, id) ?? source;
  const gated = gateSource(stamped, id, { serverComponents: APP_ROUTER.test(id) }) ?? stamped;

  return gated + registration(source, this.resourcePath, id);
}
