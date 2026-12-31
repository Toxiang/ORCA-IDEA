/** APG toolbar keys, with the cross-axis left available to menu triggers. */
export function nextAppRailFocusIndex(
  key: string,
  current: number,
  count: number,
  horizontal = false
): number | null {
  if (count === 0) {
    return null
  }
  switch (key) {
    case horizontal ? 'ArrowRight' : 'ArrowDown':
      return (current + 1) % count
    case horizontal ? 'ArrowLeft' : 'ArrowUp':
      return (current - 1 + count) % count
    case 'Home':
      return 0
    case 'End':
      return count - 1
    default:
      return null
  }
}
