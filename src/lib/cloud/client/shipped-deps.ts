type Fetch = (url: string) => Promise<Response>;

export function shippedDeps(baseUrl: string, fetcher: Fetch = fetch) {
  const root = baseUrl.replace(/\/$/, '');

  return async (key: string): Promise<Uint8Array | null> => {
    if (!root) {
      return null;
    }

    const response = await fetcher(`${root}/${key}.bin`).catch(() => null);

    return response?.ok ? new Uint8Array(await response.arrayBuffer()) : null;
  };
}
