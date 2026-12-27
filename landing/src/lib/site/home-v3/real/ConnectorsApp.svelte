<script lang="ts">
  import Skin from './Skin.svelte';
  import ConnectorsDialog from '../../../../../../inspect/src/webview/ConnectorsDialog.svelte';
  import { AppCategory, AppsStep, type AppToolkit } from '../../../../../../inspect/src/host/apps-view';
  import { COLOR_ICONS } from '../brand-icons';

  const NOOP = () => undefined;

  const standalone = (svg: string) => (svg.includes('xmlns=') ? svg : svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'));

  const app = (name: string, description: string, icon: string, category: AppCategory): AppToolkit => ({ slug: name.toLowerCase().replace(/ /g, '-'), name, description, logo: `data:image/svg+xml,${encodeURIComponent(standalone(icon))}`, category, recommended: true, connected: true });

  const VIEW = {
    step: AppsStep.Ready,
    team: 'landing',
    canManage: true,
    toolkits: [
      app('PostHog', 'Product analytics', COLOR_ICONS.PostHog, AppCategory.Analytics),
      app('Figma', 'Design files', COLOR_ICONS.Figma, AppCategory.Design),
      app('Linear', 'Issues', COLOR_ICONS.Linear, AppCategory.Productivity),
      app('Slack', 'Alerts', COLOR_ICONS.Slack, AppCategory.Communication),
      app('GitHub', 'Repos and pull requests', COLOR_ICONS.GitHub, AppCategory.Productivity),
      app('Google Analytics', 'Traffic', COLOR_ICONS.GoogleAnalytics, AppCategory.Analytics)
    ]
  };
</script>

<div class="frame" inert>
  <Skin>
    <ConnectorsDialog view={VIEW} onsignin={NOOP} onlist={NOOP} onconnect={NOOP} ondisconnect={NOOP} onclose={NOOP} />
  </Skin>
</div>

<style>
  .frame {
    width: 100%;
    height: 100%;
    overflow: hidden;
    border-radius: 14px 0 0 0;
    transform: translateZ(0);
  }
</style>
