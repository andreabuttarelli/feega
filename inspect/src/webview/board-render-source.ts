/// <reference path="./virtual-modules.d.ts" />
export const boardRenderSource = async (): Promise<string> => (await import('virtual:board-render')).default;
