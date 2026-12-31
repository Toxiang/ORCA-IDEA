import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

export function JavaRunToolbarButton({
  label,
  icon,
  onClick,
  disabled,
  className,
  action
}: {
  label: string
  icon: ReactNode
  onClick: () => void
  disabled?: boolean
  className?: string
  action: string
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          type="button"
          aria-label={label}
          aria-disabled={disabled || undefined}
          data-java-run-action={action}
          className={className ?? 'text-muted-foreground'}
          onClick={() => {
            if (!disabled) {
              onClick()
            }
          }}
        >
          {icon}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
