type Store = { get: (key: string) => Promise<string | null>; set: (key: string, value: string) => Promise<unknown> };

const keyOf = (projectId: string): string => `feega.cloud.app.${projectId}`;

export const lastAppOf = (store: Store, projectId: string): Promise<string | null> => store.get(keyOf(projectId)).catch(() => null);

export const rememberApp = (store: Store, projectId: string, app: string): Promise<unknown> => store.set(keyOf(projectId), app).catch(() => undefined);
