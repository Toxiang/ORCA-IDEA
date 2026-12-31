import type { ComponentProps } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/class-names'

type GitGraphIconButtonProps = Omit<ComponentProps<typeof Button>, 'children' | 'aria-label'> & {
  icon: LucideIcon
  label: string
  iconClassName?: string
  expanded?: boolean
}

/** One icon-button contract for Git Graph row/toolbar actions: icon + localized tooltip + aria-label. */
export function GitGraphIconButton({
  icon: Icon,
  label,
  iconClassName,
  expanded,
  variant = 'ghost',
  size = 'icon-xs',
  ...props
}: GitGraphIconButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant={variant}
          size={size}
          aria-label={label}
          aria-expanded={expanded}
          {...props}
        >
          <Icon
            className={cn(size === 'icon-sm' ? 'size-4' : 'size-3.5', iconClassName)}
            aria-hidden="true"
          />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
