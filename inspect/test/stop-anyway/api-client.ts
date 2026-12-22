export async function apiCall<T>(path: string, init?: RequestInit): Promise<{ status: number; body: T }> {
  const response = await fetch(path, init);

  return { status: response.status, body: (await response.json().catch(() => ({}))) as T };
}
