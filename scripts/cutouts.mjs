// Slice the RGBA artwork, checking the margins before writing any product.
// Run with zero arguments for the complete set, or pass sheet names while preparing a batch.
import sharp from 'sharp'
import { mkdir, writeFile } from 'node:fs/promises'
import { sheets } from './sheets.mjs'

const source = 'originals/recortes'
const web = 'public/media/recortes'
const png = '.data/recortes-png'
const selected = process.argv.slice(2)
const catalog = selected.length ? selected : Object.keys(sheets)
const files = new Map()
for (const name of catalog) {
  const ids = sheets[name]
  if (!ids || !Array.isArray(ids)) throw Error('Plancha desconocida: ' + name)
  const artwork = sharp(source + '/' + name + '.png')
  const { width, height, hasAlpha } = await artwork.metadata()
  if (!hasAlpha || width !== height || width % 2)
    throw Error('Se esperaba una plancha RGBA cuadrada: ' + name)
  const side = width / 2
  for (const [i, id] of ids.entries()) {
    // The leather mat extends 17 px past the nominal split. Move that row's seam into
    // the clear gap, preserving both silhouettes and the size of the output canvas.
    const shift = name === 'trabajo' && i >= 2 ? 34 : 0
    const cropWidth = i % 2 === 0 ? side - shift : side
    const rgba = await artwork
      .clone()
      .extract({
        left: (i % 2) * (side - shift),
        top: Math.floor(i / 2) * side,
        width: cropWidth,
        height: side,
      })
      .toColourspace('srgb')
      .raw()
      .toBuffer()
    let left = side,
      right = 0,
      top = side,
      bottom = 0,
      solid = 0
    for (let pos = 3; pos < rgba.length; pos += 4) {
      const alpha = rgba[pos]
      // The generator sometimes leaves imperceptible <1% alpha noise in empty space.
      if (alpha <= 2) rgba[pos] = 0
      if (alpha < 18) continue
      if (alpha > 220) solid++
      const xy = (pos - 3) / 4,
        x = xy % cropWidth,
        y = Math.floor(xy / cropWidth)
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
    const edge = Math.min(left, top, cropWidth - 1 - right, side - 1 - bottom)
    if (edge < 2 || solid < side * side * 0.022 || solid > side * side * 0.82 || files.has(id))
      throw Error(
        'Revisar ' + name + '/' + id + ' margen ' + edge + ' densidad ' + solid / (side * side),
      )
    // A uniform transparent gutter keeps the whole silhouette inside hover and focus states.
    const padding = Math.round(side * 0.064)
    const out = sharp(rgba, { raw: { width: cropWidth, height: side, channels: 4 } }).extend({
      top: padding,
      bottom: padding,
      left: padding + side - cropWidth,
      right: padding,
      background: '#00000000',
    })
    files.set(id, {
      master: await out.clone().png().toBuffer(),
      asset: await out.clone().webp({ quality: 91, alphaQuality: 100, effort: 5 }).toBuffer(),
    })
    console.log(id, 'margen', edge, 'px, objeto', right - left + 1, 'x', bottom - top + 1)
  }
}
await mkdir(web, { recursive: true })
await mkdir(png, { recursive: true })
for (const [id, { master, asset }] of files) {
  await writeFile(web + '/' + id + '.webp', asset)
  await writeFile(png + '/' + id + '.png', master)
}
console.log('Recortes PNG y WebP exportados:', files.size)
