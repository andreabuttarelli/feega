export class PortFailed extends Error {
  constructor(readonly signedOut: boolean) {
    super(signedOut ? 'Your session ended' : 'Could not load');
  }
}
