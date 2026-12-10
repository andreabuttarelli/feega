enum Kind {
  Text = 'text',
  Flag = 'flag',
  Count = 'count',
  Millis = 'millis',
  ShortId = 'short_id'
}

const SHORT_ID_LENGTH = 8;
const MS_PER_SECOND = 1000;

const PARAMS: readonly { column: string; label: string; kind: Kind }[] = [
  { column: 'install_id', label: 'install', kind: Kind.ShortId },
  { column: 'session_id', label: 'session', kind: Kind.ShortId },
  { column: 'device_id', label: 'device', kind: Kind.ShortId },
  { column: 'editor', label: 'editor', kind: Kind.Text },
  { column: 'os', label: 'os', kind: Kind.Text },
  { column: 'arch', label: 'arch', kind: Kind.Text },
  { column: 'ext_version', label: 'version', kind: Kind.Text },
  { column: 'host_version', label: 'host version', kind: Kind.Text },
  { column: 'framework', label: 'framework', kind: Kind.Text },
  { column: 'framework_version', label: 'framework version', kind: Kind.Text },
  { column: 'package_manager', label: 'package manager', kind: Kind.Text },
  { column: 'monorepo', label: 'monorepo', kind: Kind.Flag },
  { column: 'typescript', label: 'typescript', kind: Kind.Flag },
  { column: 'size_bucket', label: 'size', kind: Kind.Text },
  { column: 'component_bucket', label: 'components', kind: Kind.Text },
  { column: 'error_class', label: 'error class', kind: Kind.Text },
  { column: 'outcome', label: 'outcome', kind: Kind.Text },
  { column: 'step', label: 'step', kind: Kind.Text },
  { column: 'action', label: 'action', kind: Kind.Text },
  { column: 'area', label: 'area', kind: Kind.Text },
  { column: 'edit_kind', label: 'edit kind', kind: Kind.Text },
  { column: 'target', label: 'target', kind: Kind.Text },
  { column: 'prop_category', label: 'prop category', kind: Kind.Text },
  { column: 'file_ext', label: 'file ext', kind: Kind.Text },
  { column: 'breakpoint', label: 'breakpoint', kind: Kind.Text },
  { column: 'state', label: 'state', kind: Kind.Text },
  { column: 'mode', label: 'mode', kind: Kind.Text },
  { column: 'tool', label: 'tool', kind: Kind.Text },
  { column: 'agent', label: 'agent', kind: Kind.Text },
  { column: 'item', label: 'item', kind: Kind.Text },
  { column: 'library_item', label: 'library item', kind: Kind.Text },
  { column: 'duration_ms', label: 'duration', kind: Kind.Millis },
  { column: 'edit_count', label: 'edits', kind: Kind.Count },
  { column: 'lines_added', label: 'lines added', kind: Kind.Count },
  { column: 'lines_removed', label: 'lines removed', kind: Kind.Count },
  { column: 'files_count', label: 'files', kind: Kind.Count },
  { column: 'tty', label: 'tty', kind: Kind.Flag },
  { column: 'container', label: 'container', kind: Kind.Flag },
  { column: 'ci', label: 'ci', kind: Kind.Flag },
  { column: 'launched_by', label: 'launched by', kind: Kind.Text },
  { column: 'signed_in', label: 'signed in', kind: Kind.Flag },
  { column: 'country', label: 'country', kind: Kind.Text },
  { column: 'region', label: 'region', kind: Kind.Text },
  { column: 'city', label: 'city', kind: Kind.Text },
  { column: 'node_major', label: 'node', kind: Kind.Text },
  { column: 'cpu_bucket', label: 'cpu', kind: Kind.Text },
  { column: 'ram_bucket', label: 'ram', kind: Kind.Text },
  { column: 'browser', label: 'browser', kind: Kind.Text },
  { column: 'form_factor', label: 'form factor', kind: Kind.Text },
  { column: 'viewport_bucket', label: 'viewport', kind: Kind.Text },
  { column: 'repo_visibility', label: 'repo visibility', kind: Kind.Text },
  { column: 'repo_host', label: 'repo host', kind: Kind.Text }
];

export type ParamChip = { label: string; value: string };

export const PARAM_COLUMNS: readonly string[] = PARAMS.map((param) => param.column);

function format(kind: Kind, value: unknown) {
  switch (kind) {
    case Kind.ShortId:
      return String(value).slice(0, SHORT_ID_LENGTH);
    case Kind.Flag:
      return value ? 'yes' : 'no';
    case Kind.Millis:
      return Number(value) >= MS_PER_SECOND ? `${Number(value) / MS_PER_SECOND} s` : `${value} ms`;
    default:
      return String(value);
  }
}

export function eventParams(row: Record<string, unknown>): ParamChip[] {
  return PARAMS.filter((param) => row[param.column] !== null && row[param.column] !== undefined && row[param.column] !== '').map((param) => ({ label: param.label, value: format(param.kind, row[param.column]) }));
}
