// Contact sheet for inspecting masks at catalog scale on multiple backgrounds.
import { mkdir } from 'node:fs/promises'
import sharp from 'sharp'
import { sheets } from './sheets.mjs'

const columns = 8
const size = 164
const palette = ['#f4eee7', '#481821', '#d5cac2', '#172f37']
const selected = process.argv.slice(2)
const ids = (selected.length ? selected : Object.keys(sheets)).flatMap((key) => sheets[key])
const layers = []
for (const [i, id] of ids.entries()) {
  const file = 'public/media/recortes/' + id + '.webp'
  const row = Math.floor(i / columns),
    column = i % columns
  const input = await sharp(file)
    .resize(size, size)
    .flatten({ background: palette[(row + column) % palette.length] })
    .png()
    .toBuffer()
  layers.push({ input, left: size * column, top: size * row })
}
await mkdir('docs/visual-review', { recursive: true })
await sharp({
  create: {
    width: size * columns,
    height: size * Math.ceil(ids.length / columns),
    channels: 3,
    background: '#f4eee7',
  },
})
  .composite(layers)
  .jpeg({ quality: 92 })
  .toFile(selected.length ? '.data/qa-recortes.jpg' : 'docs/visual-review/recortes-72.jpg')
