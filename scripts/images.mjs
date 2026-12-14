import sharp from 'sharp'
import { sheets } from './sheets.mjs'
import { mkdir } from 'node:fs/promises'

const out = 'public/media/'
await mkdir(out, { recursive: true })
for (const scene of ['sala', 'luz', 'objetos']) {
  for (const suffix of ['', '-sm']) {
    const name = scene + suffix
    await sharp('originals/' + name + '.png')
      .resize(suffix ? 900 : 1920)
      .webp({ quality: 86 })
      .toFile(out + name + '.webp')
  }
  await sharp('originals/' + scene + '.png')
    .resize(750)
    .webp({ quality: 80 })
    .toFile(out + scene + '-thumb.webp')
}
for (const [name, ids] of Object.entries(sheets)) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(name)) continue
  const input = sharp('originals/' + name + '.png')
  const { width, height } = await input.metadata()
  const side = Math.floor(Math.min(width, height) / 2)
  for (const [i, id] of ids.entries()) {
    const left = (i % 2) * side + 5,
      top = Math.floor(i / 2) * side + 5
    await input
      .clone()
      .extract({ left, top, width: side - 10, height: side - 10 })
      // Extra floor around the object, so the page can feather the edge without touching it.
      .extend({ top: 60, bottom: 60, left: 60, right: 60, extendWith: 'copy' })
      .webp({ quality: 88 })
      .toFile(out + id + '.webp')
  }
}

// Landscape campaigns. Keep the divider outside the exported photos.
for (const [sheet, ids] of Object.entries({
  'rubros-a': ['cocina', 'audio', 'plantas', 'textiles'],
  'rubros-b': ['exterior', 'escritorio', 'decoracion', 'muebles'],
})) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(sheet)) continue
  const input = sharp('originals/' + sheet + '.png')
  const { width, height } = await input.metadata()
  const w = Math.floor(width / 2),
    h = Math.floor(height / 2)
  for (const [i, id] of ids.entries()) {
    await input
      .clone()
      .extract({ left: (i % 2) * w + 3, top: Math.floor(i / 2) * h + 3, width: w - 6, height: h - 6 })
      .webp({ quality: 89 })
      .toFile(out + 'ambiente-' + id + '.webp')
  }
}
