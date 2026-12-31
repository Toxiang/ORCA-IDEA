import { SvgXml } from 'react-native-svg'

export function MobileSvgIcon({ xml, size }: { xml: string; size: number }) {
  return <SvgXml xml={xml} width={size} height={size} accessible={false} />
}
