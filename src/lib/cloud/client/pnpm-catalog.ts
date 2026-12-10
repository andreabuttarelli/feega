type Files = Record<string, Uint8Array>;
type Catalogs = Record<string, Record<string, string>>;

const WORKSPACE_FILE = 'pnpm-workspace.yaml';
const PACKAGE_FILE = 'package.json';
const REFERENCE = 'catalog:';
const DEFAULT_CATALOG = 'default';
const DEPENDENCY_FIELDS = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];
const CATALOG_INDENT = 2;
const ENTRY = /^(\s*)(?:'([^']+)'|"([^"]+)"|([^\s:'"][^:]*?))\s*:\s*(.*?)\s*$/;
const QUOTED = /^(['"])(.*)\1$/;

const unquoted = (value: string) => value.replace(QUOTED, '$2');

const withoutComment = (line: string) => line.replace(/\s+#.*$/, '').replace(/^#.*$/, '');

export function catalogsOf(yaml: string): Catalogs {
  const catalogs: Catalogs = {};
  let section = '';
  let named = '';

  for (const raw of yaml.split('\n').map(withoutComment)) {
    const entry = ENTRY.exec(raw);
    if (!entry) {
      continue;
    }

    const [, spaces, single, double, bare, value] = entry;
    const key = single ?? double ?? bare;
    const indent = spaces.length;

    if (indent === 0) {
      section = key;
      named = '';
      continue;
    }

    if (section === 'catalog') {
      (catalogs[DEFAULT_CATALOG] ??= {})[key] = unquoted(value);
    }

    if (section === 'catalogs' && indent === CATALOG_INDENT) {
      named = key;
    }

    if (section === 'catalogs' && indent > CATALOG_INDENT && named && value) {
      (catalogs[named] ??= {})[key] = unquoted(value);
    }
  }

  return catalogs;
}

const lookup = (catalogs: Catalogs, name: string, reference: string) => catalogs[reference.slice(REFERENCE.length) || DEFAULT_CATALOG]?.[name];

export function withCatalogsResolved(files: Files): Files {
  if (!files[WORKSPACE_FILE] || !files[PACKAGE_FILE]) {
    return files;
  }

  let pkg: Record<string, Record<string, string>>;
  try {
    pkg = JSON.parse(new TextDecoder().decode(files[PACKAGE_FILE]));
  } catch {
    return files;
  }

  const catalogs = catalogsOf(new TextDecoder().decode(files[WORKSPACE_FILE]));
  let changed = false;
  for (const field of DEPENDENCY_FIELDS) {
    for (const [name, range] of Object.entries(pkg[field] ?? {})) {
      const version = range.startsWith(REFERENCE) ? lookup(catalogs, name, range) : undefined;
      if (version) {
        pkg[field][name] = version;
        changed = true;
      }
    }
  }

  return changed ? { ...files, [PACKAGE_FILE]: new TextEncoder().encode(JSON.stringify(pkg, null, 2)) } : files;
}
