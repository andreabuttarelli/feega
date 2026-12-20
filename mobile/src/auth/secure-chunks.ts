export const CHUNK_SIZE = 1800;

export interface KeyValue {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

const countKey = (key: string) => `${key}.count`;
const chunkKey = (key: string, index: number) => `${key}.${index}`;

export function chunkedStorage(store: KeyValue) {
  const removeItem = async (key: string) => {
    const count = Number(await store.get(countKey(key))) || 0;
    for (let index = 0; index < count; index++) {
      await store.remove(chunkKey(key, index));
    }

    await store.remove(countKey(key));
  };

  return {
    removeItem,

    async getItem(key: string): Promise<string | null> {
      const count = Number(await store.get(countKey(key))) || 0;
      if (count === 0) {
        return null;
      }

      const parts: string[] = [];
      for (let index = 0; index < count; index++) {
        parts.push((await store.get(chunkKey(key, index))) ?? '');
      }

      return parts.join('');
    },

    async setItem(key: string, value: string): Promise<void> {
      await removeItem(key);

      const count = Math.ceil(value.length / CHUNK_SIZE);
      for (let index = 0; index < count; index++) {
        await store.set(chunkKey(key, index), value.slice(index * CHUNK_SIZE, (index + 1) * CHUNK_SIZE));
      }

      await store.set(countKey(key), String(count));
    }
  };
}
