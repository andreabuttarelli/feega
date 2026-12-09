import { describe, expect, it } from 'vitest';
import { AxisOrigin, variantsIn } from './variant-axes';

const BUTTON = `import { cva, type VariantProps } from 'class-variance-authority';

const buttonVariants = cva('inline-flex items-center', {
  variants: {
    variant: {
      default: 'bg-primary text-primary-foreground',
      outline: 'border bg-background',
      'ghost-dark': cn('hover:bg-accent', 'x'),
    },
    size: {
      default: 'h-9 px-4',
      sm: 'h-8',
      lg: 'h-10',
    },
  },
  defaultVariants: {
    variant: 'default',
    size: 'default',
  },
});

function Button({ className, variant, size, ...props }: ButtonProps) {
  return <button className={cn(buttonVariants({ variant, size, className }))} {...props} />;
}
`;

describe('variants of a component', () => {
  it('reads cva axes with options and defaults', () => {
    const model = variantsIn('src/ui/button.tsx', BUTTON);

    expect(model.axes).toEqual([
      { prop: 'variant', options: ['default', 'outline', 'ghost-dark'], default: 'default', origin: AxisOrigin.Cva, classes: { default: 'bg-primary text-primary-foreground', outline: 'border bg-background' } },
      { prop: 'size', options: ['default', 'sm', 'lg'], default: 'default', origin: AxisOrigin.Cva, classes: { default: 'h-9 px-4', sm: 'h-8', lg: 'h-10' } }
    ]);
  });

  it('points at the cva call so its styles can be opened', () => {
    expect(variantsIn('src/ui/button.tsx', BUTTON).editAt).toEqual({ file: 'src/ui/button.tsx', line: 3, col: 24 });
  });

  it('reads tailwind-variants axes', () => {
    const text = `import { tv } from 'tailwind-variants';
export const badge = tv({
  base: 'rounded',
  variants: { tone: { info: 'a', warn: 'b' } },
  defaultVariants: { tone: 'info' },
});
`;

    expect(variantsIn('src/Badge.tsx', text).axes).toEqual([{ prop: 'tone', options: ['info', 'warn'], default: 'info', origin: AxisOrigin.Tv, classes: { info: 'a', warn: 'b' } }]);
  });

  it('has no default when the config declares none', () => {
    const text = `const v = cva('a', { variants: { tone: { info: 'a', warn: 'b' } } });`;

    expect(variantsIn('src/x.tsx', text).axes[0].default).toBeNull();
  });

  it('skips boolean axes', () => {
    const text = `const v = cva('a', { variants: { loud: { true: 'a', false: 'b' }, tone: { x: '1', y: '2' } } });`;

    expect(variantsIn('src/x.tsx', text).axes.map((a) => a.prop)).toEqual(['tone']);
  });

  it('picks the cva named after the component when a file has several', () => {
    const text = `const alertVariants = cva('a', { variants: { kind: { a: '1', b: '2' } } });
const buttonVariants = cva('a', { variants: { size: { sm: '1', lg: '2' } } });`;

    expect(variantsIn('src/ui/button.tsx', text).axes.map((a) => a.prop)).toEqual(['size']);
  });

  it('reads string unions in props with their destructured default', () => {
    const text = `type Props = { tone?: 'info' | 'warn' | 'danger'; label: string; count: number | string };

export function Pill({ tone = 'warn', label }: Props) {
  return <span>{label}</span>;
}
`;

    expect(variantsIn('src/Pill.tsx', text).axes).toEqual([{ prop: 'tone', options: ['info', 'warn', 'danger'], default: 'warn', origin: AxisOrigin.Union, classes: {} }]);
  });

  it('reads unions of a svelte component', () => {
    const text = `<script lang="ts">
  let { size = 'md', label }: { size?: 'sm' | 'md' | 'lg'; label: string } = $props();
</script>
<button class={size}>{label}</button>
`;

    expect(variantsIn('src/Btn.svelte', text).axes).toEqual([{ prop: 'size', options: ['sm', 'md', 'lg'], default: 'md', origin: AxisOrigin.Union, classes: {} }]);
  });

  it('reads unions of a vue component with withDefaults', () => {
    const text = `<script setup lang="ts">
const props = withDefaults(defineProps<{ tone?: 'a' | 'b' }>(), { tone: 'b' });
</script>
`;

    expect(variantsIn('src/Tag.vue', text).axes).toEqual([{ prop: 'tone', options: ['a', 'b'], default: 'b', origin: AxisOrigin.Union, classes: {} }]);
  });

  it('lets cva win over a union for the same prop', () => {
    const text = `${BUTTON}\ntype ButtonProps = { variant?: 'default' | 'outline' | 'link' };`;

    expect(variantsIn('src/ui/button.tsx', text).axes.find((a) => a.prop === 'variant')?.origin).toBe(AxisOrigin.Cva);
  });

  it('has no axes in a plain component', () => {
    expect(variantsIn('src/A.tsx', 'export const A = () => <div />;').axes).toEqual([]);
  });
});
