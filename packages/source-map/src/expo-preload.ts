const EXPO_TRANSFORMER = /[\\/]@expo[\\/]metro-config[\\/]build[\\/]babel-transformer\.js$/;
const CACHE_KEY_PREFIX = 'feega-source:';

type Args = { options: { projectRoot: string }; plugins?: unknown[] };

type Transformer = {
  transform: (args: never) => unknown;
  getCacheKey: (options: never) => string;
};

export const isExpoTransformer = (file: string): boolean => EXPO_TRANSFORMER.test(file);

export function withFeegaPlugin<T extends Transformer>(transformer: T, pluginFile: string): T {
  return {
    ...transformer,
    transform: (args: Args) => transformer.transform({ ...args, plugins: [...(args.plugins ?? []), [pluginFile, { root: args.options.projectRoot }]] } as never),
    getCacheKey: (options: never) => `${CACHE_KEY_PREFIX}${transformer.getCacheKey(options)}`
  };
}
