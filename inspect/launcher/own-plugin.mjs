const PROJECT_PLUGIN = 'feega-source-map';

async function flat(entries) {
  const resolved = await Promise.all([].concat(entries ?? []));

  return Array.isArray(resolved) && resolved.some(Array.isArray) ? flat(resolved.flat()) : resolved;
}

export async function withoutProjectPlugin(plugins) {
  const all = await flat(plugins);

  return all.filter((plugin) => plugin && plugin.name !== PROJECT_PLUGIN);
}
