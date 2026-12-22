const MAX_DOWNLOAD_BYTES = 20 * 1024 * 1024;

export type Fetcher = (url: string) => Promise<Uint8Array>;

export class FetchFailed extends Error {
  constructor(
    readonly status: number,
    url: string
  ) {
    super(`${status} from ${url}`);
  }
}

export const httpFetcher =
  (send: typeof fetch = fetch): Fetcher =>
  async (url) => {
    const response = await send(url);
    if (!response.ok) {
      throw new FetchFailed(response.status, url);
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length > MAX_DOWNLOAD_BYTES) {
      throw new Error(`${url} is larger than ${MAX_DOWNLOAD_BYTES / 1024 / 1024} MB`);
    }
    return bytes;
  };
