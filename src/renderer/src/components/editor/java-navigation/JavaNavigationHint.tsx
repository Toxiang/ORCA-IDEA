import { Info } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import type { JavaNavigationHint as JavaNavigationHintState } from '@/lib/editor/navigation/java-click-navigation-store'

const VIEWPORT_MARGIN = 8
const ANCHOR_GAP = 6

export function JavaNavigationHint({ hint }: { hint: JavaNavigationHintState }): React.JSX.Element {
  const ref = useRef<HTMLDivElement | null>(null)
  const [position, setPosition] = useState({
    left: hint.anchor.left,
    top: hint.anchor.bottom + ANCHOR_GAP
  })

  useLayoutEffect(() => {
    const node = ref.current
    if (!node) {
      return
    }
    const rect = node.getBoundingClientRect()
    const maxLeft = Math.max(VIEWPORT_MARGIN, window.innerWidth - rect.width - VIEWPORT_MARGIN)
    const left = Math.min(Math.max(VIEWPORT_MARGIN, hint.anchor.left), maxLeft)
    let top = hint.anchor.bottom + ANCHOR_GAP
    if (top + rect.height > window.innerHeight - VIEWPORT_MARGIN) {
      top = Math.max(VIEWPORT_MARGIN, hint.anchor.top - rect.height - ANCHOR_GAP)
    }
    setPosition((previous) =>
      previous.left === left && previous.top === top ? previous : { left, top }
    )
  }, [hint])

  return (
    <div
      ref={ref}
      role="status"
      aria-live="polite"
      data-testid="java-navigation-hint"
      data-java-navigation-hint=""
      data-java-navigation-mode={hint.mode}
      data-java-navigation-symbol={hint.symbolName}
      style={{ left: position.left, top: position.top }}
      className="pointer-events-none fixed z-[70] flex max-w-[min(420px,calc(100vw-1rem))] items-start gap-1.5 rounded-md border border-border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-floating select-none"
    >
      <Info className="mt-px size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      <span className="min-w-0 break-words whitespace-pre-wrap">{hint.message}</span>
    </div>
  )
}
