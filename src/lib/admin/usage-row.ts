export type UsageRow = {
  id: string;
  created_at: string;
  install_id: string;
  session_id: string | null;
  event: string;
  ext_version: string;
  editor: string | null;
  os: string | null;
  framework: string | null;
  country: string | null;
  error_class: string | null;
  error_hint: string | null;
  area: string | null;
  ci: boolean | null;
};

export const USAGE_COLUMNS = ['id', 'created_at', 'install_id', 'session_id', 'event', 'ext_version', 'editor', 'os', 'framework', 'country', 'error_class', 'error_hint', 'area', 'ci'].join(', ');
