import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva('inline-flex h-9 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium transition-colors', {
  variants: {
    variant: {
      default: 'bg-slate-900 text-white hover:bg-slate-800',
      outline: 'border border-slate-200 bg-white hover:bg-slate-100',
      ghost: 'hover:bg-slate-100'
    }
  },
  defaultVariants: { variant: 'default' }
});

export function Button({ className, variant, ...props }: React.ComponentProps<'button'> & VariantProps<typeof buttonVariants>) {
  return <button className={cn(buttonVariants({ variant }), className)} {...props} />;
}
