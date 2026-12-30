import type { ComponentProps } from 'react'
import { cn } from '../../lib/utils'

export function Input({ className, type = 'text', ...props }: ComponentProps<'input'>) {
  return <input data-slot="input" type={type} className={cn(
    'h-11 w-full rounded-md border border-input bg-card px-3 text-base placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-60',
    className,
  )} {...props} />
}
