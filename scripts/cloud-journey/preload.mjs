const WORLD = process.env.JOURNEY_WORLD_URL;
const SUPABASE_PUBLIC = process.env.PUBLIC_SUPABASE_URL;
const SUPABASE_LOCAL = process.env.JOURNEY_SUPABASE_LOCAL;
const OUTSIDE_HOSTS = new Set(['api.github.com', 'codeload.github.com', 'github.com', 'api.agent37.com', 'sandbox.agent37.app']);

const urlOf = (input) => (typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);

const detourOf = (href) => {
  const url = new URL(href);
  if (SUPABASE_PUBLIC && SUPABASE_LOCAL && href.startsWith(SUPABASE_PUBLIC)) {
    return `${SUPABASE_LOCAL}${href.slice(SUPABASE_PUBLIC.length)}`;
  }

  return OUTSIDE_HOSTS.has(url.hostname) ? `${WORLD}/${url.hostname}${url.pathname}${url.search}` : null;
};

const initOf = (input, init) => {
  if (typeof input === 'string' || input instanceof URL) {
    return init;
  }

  return { method: input.method, headers: input.headers, body: input.body, duplex: 'half', redirect: input.redirect, ...init };
};

const outsideFetch = globalThis.fetch;

globalThis.fetch = (input, init) => {
  const detour = WORLD ? detourOf(urlOf(input)) : null;

  return detour ? outsideFetch(detour, initOf(input, init)) : outsideFetch(input, init);
};
