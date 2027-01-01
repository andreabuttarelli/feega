<script lang="ts">
  import { Route, connectorPath, type ConnectorContent } from '../../../packages/boards/src/connector';
  import { SHAPES, ShapeId } from '../../../packages/boards/src/shape';

  type Props = { icon: string };

  let { icon }: Props = $props();

  const W = 26;
  const H = 16;

  const isShape = (value: string): value is ShapeId => value in SHAPES;

  const wire = (route: Route): ConnectorContent => ({ from: { item: null, side: null, x: 1, y: route === Route.Elbow ? 13 : 8 }, to: { item: null, side: null, x: 25, y: route === Route.Elbow ? 3 : 8 }, route, label: '', startArrow: false, endArrow: true });

  const d = $derived(isShape(icon) ? SHAPES[icon].path(W, H) : connectorPath(wire(icon === 'elbow' ? Route.Elbow : Route.Straight), {}).d);
  const arrow = $derived(icon === 'elbow' ? '25,3 21,0.8 21,5.2' : icon === 'straight' ? '25,8 21,5.8 21,10.2' : '');
</script>

<svg width="28" height="18" viewBox="0 0 28 18" aria-hidden="true" data-icon={icon}>
  <g transform="translate(1 1)" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">
    <path {d} />
    {#if arrow}<polygon points={arrow} fill="currentColor" stroke="none" />{/if}
  </g>
</svg>

<style>
  svg {
    display: block;
    overflow: visible;
  }
</style>
