/** Shrinks a photo in the browser before uploading it. Also drops camera data such as location. */
export async function shrink(file: File, side = 1600): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('No se pudo leer la imagen. Usá JPG, PNG o WebP.')
  })
  const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const encode = (type: string) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.85))
  // WebP keeps transparency. A browser that cannot write it answers with PNG.
  let out = await encode('image/webp')
  if (out?.type !== 'image/webp')
    out = await encode(file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png')
  if (!out || out.size > 2 * 1024 * 1024)
    throw new Error('La imagen sigue siendo muy pesada. Probá con otra.')
  return out
}
