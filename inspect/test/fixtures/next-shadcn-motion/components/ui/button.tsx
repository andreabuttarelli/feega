import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva('inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors', {
  variants: {
    variant: {
      default: 'bg-slate-900 text-white hover:bg-slate-700',
      outline: 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-100',
      ghost: 'text-slate-900 hover:bg-slate-100',
      destructive: 'bg-red-600 text-white hover:bg-red-500'
    },
    size: {
      default: 'h-9 px-4',
      sm: 'h-8 px-3',
      lg: 'h-11 px-6'
    }
  },
  defaultVariants: {
    variant: 'default',
    size: 'default'
  }
});

export function Button({ className, variant, size, ...props }: React.ComponentProps<'button'> & VariantProps<typeof buttonVariants>) {
  return <button data-slot="button" className={cn(buttonVariants({ variant, size, className }))} {...props} />;
}
