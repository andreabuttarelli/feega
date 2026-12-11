export const NVM_VERSIONS = '.nvm/versions/node';
const STATIC_BINS = ['.volta/bin', '.local/share/fnm/aliases/default/bin', '.asdf/shims', '.nodenv/shims'];
const VERSION_PARTS = /\d+/g;
const SEPARATOR = ':';

export type ListDir = (dir: string) => Promise<string[]>;

const versionKey = (name: string): number[] => (name.match(VERSION_PARTS) ?? []).map(Number);

const newer = (a: string, b: string): number => {
  const [left, right] = [versionKey(a), versionKey(b)];
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const diff = (right[i] ?? 0) - (left[i] ?? 0);
    if (diff !== 0) {
      return diff;
    }
  }
  return 0;
};

export async function managerBins(home: string, list: ListDir): Promise<string[]> {
  const nvmRoot = `${home}/${NVM_VERSIONS}`;
  const latest = (await list(nvmRoot)).sort(newer)[0];
  const nvm = latest ? [`${nvmRoot}/${latest}/bin`] : [];
  return [...nvm, ...STATIC_BINS.map((bin) => `${home}/${bin}`)];
}

export const mergePaths = (first: string, second: string): string => [...new Set([...first.split(SEPARATOR), ...second.split(SEPARATOR)])].filter(Boolean).join(SEPARATOR);
