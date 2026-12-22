const EDITOR_URL = /^http:\/\/(127\.0\.0\.1|localhost):\d+/;

export const isEditorUrl = (url: string): boolean => EDITOR_URL.test(url);
