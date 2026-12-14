// Regenerates the screenshots shown on /estudio from the running app: npm run build && npm run shots
import { mkdir } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import { chromium } from '@playwright/test'
import sharp from 'sharp'
import { createApp } from '../server/app.ts'
import { hashKey } from '../server/auth.ts'
import { migrate, setStoreKey } from '../server/data.ts'

const db = new DatabaseSync(':memory:')
migrate(db)
setStoreKey(db, 'forma', 'Forma', hashKey('capturas-temporales'))
const server = createApp(db).listen(0, '127.0.0.1')
await new Promise((done) => server.once('listening', done))
const base = 'http://127.0.0.1:' + server.address().port

const out = 'public/media/estudio/'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
async function shot(name) {
  await page.waitForLoadState('networkidle')
  // Lazy thumbnails in the first screen must be decoded before the capture.
  await page.waitForFunction(() =>
    Array.from(document.images)
      .filter((i) => i.getBoundingClientRect().width && i.getBoundingClientRect().top < innerHeight)
      .every((i) => i.complete && i.naturalWidth),
  )
  await sharp(await page.screenshot({ animations: 'disabled' }))
    .webp({ quality: 82 })
    .toFile(out + name + '.webp')
}
await page.goto(base + '/')
await page.locator('.hero img').first().waitFor()
await shot('tienda')
await page.goto(base + '/admin/forma')
await page.getByLabel('Clave de acceso').fill('capturas-temporales')
await page.getByRole('button', { name: 'Entrar' }).click()
await page.getByRole('button', { name: 'Productos', exact: true }).click()
await shot('panel')
await page.getByRole('button', { name: 'Identidad' }).click()
await shot('marca')
await browser.close()
server.close()
