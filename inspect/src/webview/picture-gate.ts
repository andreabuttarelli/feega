export enum PictureSkip {
  SignIn,
  Cloud,
  Phone,
  NoPage,
  NoWidth
}

export type PictureScene = { inCloud: boolean; phone: boolean; needsSignIn: boolean; hasTarget: boolean; hasWidth: boolean };

const SKIPS: readonly (readonly [PictureSkip, (scene: PictureScene) => boolean])[] = [
  [PictureSkip.Cloud, (scene) => scene.inCloud],
  [PictureSkip.Phone, (scene) => scene.phone],
  [PictureSkip.NoPage, (scene) => !scene.hasTarget],
  [PictureSkip.NoWidth, (scene) => !scene.hasWidth],
  [PictureSkip.SignIn, (scene) => scene.needsSignIn]
];

export const pictureSkip = (scene: PictureScene): PictureSkip | null => SKIPS.find(([, applies]) => applies(scene))?.[0] ?? null;
