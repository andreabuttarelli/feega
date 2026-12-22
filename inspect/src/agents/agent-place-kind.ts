export enum Place {
  Design = 'design',
  Flows = 'flows',
  Board = 'board',
  Data = 'data'
}

const PLACES = Object.values(Place);

const FOLDERS: [RegExp, Place][] = [
  [/(^|\/)\.feega\/flows\/([^/]+)\.json$/, Place.Flows],
  [/(^|\/)\.feega\/boards\/([^/]+)\//, Place.Board],
  [/(^|\/)\.feega\/views\/([^/]+)\.json$/, Place.Data]
];

export const placeFrom = (value: string | null): Place | undefined => PLACES.find((place) => place === value);

export function placeOfFile(file: string): { place: Place; id: string } | null {
  const path = file.replace(/\\/g, '/');
  for (const [pattern, place] of FOLDERS) {
    const id = pattern.exec(path)?.[2];
    if (id) {
      return { place, id };
    }
  }

  return null;
}
