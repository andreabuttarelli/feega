type Named = { id: string; label: string; port: number | null };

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
