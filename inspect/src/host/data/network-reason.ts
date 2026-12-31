const NETWORK_REASONS: Record<string, string> = {
  ECONNREFUSED: 'no answer',
  ConnectionRefused: 'no answer',
  ENOTFOUND: 'host not found'
};

type NetworkError = { code?: string; message: string; cause?: { code?: string; message?: string } };

export function networkReason(error: unknown): string {
  const { code, message, cause } = error as NetworkError;

  return NETWORK_REASONS[cause?.code ?? code ?? ''] ?? cause?.message ?? message;
}
