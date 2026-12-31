export function MobileSvgIcon({ xml, size }: { xml: string; size: number }) {
  return (
    <img
      src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`}
      width={size}
      height={size}
      alt=""
      draggable={false}
    />
  )
}
