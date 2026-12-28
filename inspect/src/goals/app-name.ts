const NAMES: Record<string, string> = {
  posthog: 'PostHog',
  gmail: 'Gmail',
  googleanalytics: 'Google Analytics',
  googlecalendar: 'Google Calendar',
  googledrive: 'Google Drive',
  github: 'GitHub',
  hubspot: 'HubSpot',
  linkedin: 'LinkedIn',
  youtube: 'YouTube'
};

export const appName = (slug: string): string => NAMES[slug] ?? `${slug.charAt(0).toUpperCase()}${slug.slice(1)}`;
