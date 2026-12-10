import { PixelIcon } from '../alternatives/pixel';
import { COPY, SOURCES, creditLine, labelsOf, type PluginCredit, type PluginLabel, type PluginTier } from '../../../../../packages/plugin-registry/src/registry';
import { permissionWords } from './permissions';

export const PLUGINS_PATH = '/plugins';

export { creditLine };
export type { PluginCredit, PluginLabel, PluginTier };

export type PluginView = {
  id: string;
  name: string;
  summary: string;
  description: string;
  labels: PluginLabel[];
  tier: PluginTier;
  version: string;
  permissions: string[];
  icon: PixelIcon;
  credit?: PluginCredit;
};

export const pluginPath = (id: string): string => `${PLUGINS_PATH}/${id}`;

export const ICONS_PATH = `${PLUGINS_PATH}/icons`;

const ICON_PACK_IDS: readonly string[] = ['lucide-icons', 'brand-logos', 'phosphor-icons', 'heroicons'];

export const PLUGINS: readonly PluginView[] = SOURCES.map((source) => ({
  id: source.id,
  name: source.name,
  summary: source.summary,
  description: COPY[source.id].description,
  labels: labelsOf(source),
  tier: source.tier,
  version: source.latestVersion,
  permissions: source.permissions.map(permissionWords),
  icon: COPY[source.id].icon as PixelIcon,
  credit: source.credit
}));

export const ICON_PACKS: readonly PluginView[] = PLUGINS.filter((p) => ICON_PACK_IDS.includes(p.id));

export const pluginPage = (id: string): boolean => !ICON_PACK_IDS.includes(id);

export const NOINDEX_PLUGIN_PATHS: readonly string[] = PLUGINS.filter((p) => pluginPage(p.id)).map((p) => pluginPath(p.id));

export const pluginHref = (id: string): string => (pluginPage(id) ? pluginPath(id) : `${ICONS_PATH}#${id}`);
