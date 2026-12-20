export const PRODUCTION_API = 'https://oh.feega.app';

export const apiBaseOf = (raw: string | undefined): string => raw?.trim().replace(/\/+$/, '') || PRODUCTION_API;

export const API_BASE = apiBaseOf(process.env.EXPO_PUBLIC_API_URL);
