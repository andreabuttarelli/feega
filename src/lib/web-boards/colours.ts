export const ROOM_COLOURS = ['#1f5fff', '#30a46c', '#ff5100', '#00a2c7', '#d6a100', '#a8754f', '#6b7a90', '#7cb518', '#0f8f7f', '#4aa8ff', '#8a7a2f', '#2f4f7f'];

export function colourTheRoom(given: Record<string, string>, here: string[]): Record<string, string> {
  const kept = Object.fromEntries(here.flatMap((id) => (given[id] ? [[id, given[id]]] : [])));

  return here.reduce((colours, id, at) => {
    const taken = new Set(Object.values(colours));

    return colours[id] ? colours : { ...colours, [id]: ROOM_COLOURS.find((one) => !taken.has(one)) ?? ROOM_COLOURS[at % ROOM_COLOURS.length] };
  }, kept);
}
