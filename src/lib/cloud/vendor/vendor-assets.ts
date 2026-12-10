export enum Need {
  PackageManager = 'package-manager',
  Optional = 'optional'
}

export const VENDOR_ASSETS: Record<string, Need> = {
  'vendor/npm-pack.bin': Need.PackageManager,
  'vendor/pnpm-pack.bin': Need.PackageManager,
  'vendor/yarn-pack.bin': Need.PackageManager,
  'vendor/corepack-pack.bin': Need.PackageManager,
  'vendor/tsgo-pack.bin': Need.Optional,
  'vendor/depcache/index.json': Need.Optional,
  'vendor/locks/index.json': Need.Optional,
  'vendor/pyodide/': Need.Optional,
  'vendor/ruff/': Need.Optional,
  'vendor/sqlite/sqlite3.wasm': Need.Optional
};

const VENDOR_LITERAL = /["'`](vendor\/[A-Za-z0-9_./-]+)["'`]/g;

export const vendorPathsIn = (source: string) => [...new Set([...source.matchAll(VENDOR_LITERAL)].map((match) => match[1]))].sort();
