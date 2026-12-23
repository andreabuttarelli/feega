import { MACHINE_HOUR_CREDITS } from '$lib/machine-rates';

export const PRO_CREDITS_PER_EDITOR = 0;

export const PRO_TRY_HOURS = 5;

export const PRO_TRY_CREDITS = PRO_TRY_HOURS * MACHINE_HOUR_CREDITS;

export const proTryKey = (orgId: string): string => `pro-try:${orgId}`;
