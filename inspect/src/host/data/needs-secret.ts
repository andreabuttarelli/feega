export type SecretAsk = { host: string; names: string[]; key: string };

export class NeedsSecret extends Error {
  constructor(readonly ask: SecretAsk) {
    super(`Allow sending ${ask.names.join(', ')} to ${ask.host} first`);
  }
}
