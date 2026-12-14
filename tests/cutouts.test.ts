import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import sharp from 'sharp'
import { initial } from '../server/seed.ts'

test('Cada pieza de muestra tiene su propio recorte con un margen transparente y contenido visible', async () => {
  const seen = new Set<string>()
  for (const { id } of initial) {
    const image = sharp('public/media/recortes/' + id + '.webp')
    const { hasAlpha, width, height } = await image.metadata()
    assert.ok(hasAlpha, id)
    assert.equal(width, height, id)
    const alpha = await image.extractChannel('alpha').raw().toBuffer()
    const margin = Math.floor(width * 0.04)
    let solid = 0
    let empty = 0
    for (const [i, a] of alpha.entries()) {
      if (a === 0) {
        empty++
        continue
      }
      if (a > 220) solid++
      const x = i % width,
        y = Math.floor(i / width)
      if (x < margin || y < margin || x >= width - margin || y >= height - margin)
        assert.fail('Margen invadido en ' + id)
    }
    assert.ok(empty > alpha.length * 0.22 && solid > alpha.length * 0.015, id)
    seen.add(createHash('sha256').update(alpha).digest('hex'))
  }
  assert.equal(seen.size, initial.length)
})
