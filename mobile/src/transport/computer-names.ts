type Named = { id: string; label: string; port: number | null };

const NETWORK_ENDING = /\.(local|home|lan|localdomain|internal|home\.arpa)$/i;

export const plainName = (name: string): string => (NETWORK_ENDING.test(name) ? name.replace(NETWORK_ENDING, '').replaceAll('-', ' ') : name);

export function apartLabels(computers: Named[]): Record<string, string> {
  const counts = new Map<string, number>();
  computers.forEach((computer) => counts.set(computer.label, (counts.get(computer.label) ?? 0) + 1));

  return Object.fromEntries(
    computers.map((computer) => {
      const shared = (counts.get(computer.label) ?? 0) > 1 && computer.port !== null;

      return [computer.id, shared ? `${computer.label} :${computer.port}` : computer.label];
    })
  );
}
