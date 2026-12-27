import { describe, expect, it } from 'vitest';
import { FolderAccess, folderDoor } from './folder-access';

const failing = (code: string) => async () => {
  throw Object.assign(new Error(code), { code });
};

describe('opening a folder that macOS protects', () => {
  it('says so while the person has not answered, and goes on after a yes', async () => {
    let answer: () => void = () => undefined;
    const asked = Promise.withResolvers<void>();
    const door = folderDoor(() => new Promise<void>((done) => (answer = done)), 5);

    const access = door('/docs/shop', asked.resolve);
    await asked.promise;
    answer();

    expect(await access).toBe(FolderAccess.Open);
  });

  it('is quiet when the folder opens at once', async () => {
    let asked = 0;

    expect(await folderDoor(async () => undefined, 5)('/docs/shop', () => asked++)).toBe(FolderAccess.Open);
    await new Promise((done) => setTimeout(done, 20));

    expect(asked).toBe(0);
  });

  it('tells a refusal apart from a folder that is not there', async () => {
    expect(await folderDoor(failing('EPERM'))('/docs/shop', () => undefined)).toBe(FolderAccess.Denied);
    expect(await folderDoor(failing('ENOENT'))('/docs/shop', () => undefined)).toBe(FolderAccess.Open);
  });
});
