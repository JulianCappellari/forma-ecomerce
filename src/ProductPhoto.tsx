import { useState, type ComponentPropsWithRef } from 'react'

// Only the bundled catalog photos have a matching cutout. Never rewrite an upload or a campaign URL.
type Props = ComponentPropsWithRef<'img'> & { productId: string; src: string; alt: string }
export function ProductPhoto({ productId, src, className, alt, ...props }: Props) {
  const [failed, setFailed] = useState('')
  const transparent = src === '/media/' + productId + '.webp' && failed !== src
  return (
    <img
      {...props}
      src={transparent ? '/media/recortes/' + productId + '.webp' : src}
      alt={alt}
      className={transparent ? 'cutout' : className}
      onError={transparent ? () => setFailed(src) : undefined}
    />
  )
}
