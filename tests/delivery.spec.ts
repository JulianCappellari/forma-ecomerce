import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import sharp from 'sharp'

test('Tienda de un cliente: nace vacía, carga por planilla con foto y borra', async ({ page }) => {
  await page.goto('/t/vacia')
  await expect(page.getByRole('heading', { name: /Bienvenidos a/ })).toBeVisible()
  await expect(page.getByText('Todavía no hay productos publicados.')).toBeVisible()
  await expect(page.locator('footer')).not.toContainText('demostración')
  await expect(page.getByRole('link', { name: 'Quiero una tienda así' })).toHaveCount(0)
  await expect(page.locator('img[src*="/media/"]')).toHaveCount(0)
  await page.screenshot({ path: 'docs/visual-review/tienda-nueva.jpg', quality: 85 })
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])

  await page.goto('/admin/vacia')
  await page.getByLabel('Clave de acceso').fill('solo-para-pruebas')
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.getByRole('button', { name: 'Productos', exact: true }).click()
  await page.getByRole('button', { name: 'Cargar planilla' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Planilla CSV').setInputFiles({
    name: 'productos.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('nombre;precio;stock;foto\nBanco de taller;45000;3;banco.png\n'),
  })
  // A large camera-like picture: it has to arrive smaller and lighter.
  const big = await sharp({
    create: { width: 4000, height: 3000, channels: 3, background: '#7a5230' },
  })
    .png()
    .toBuffer()
  await dialog
    .getByLabel(/Fotos, con el mismo nombre/)
    .setInputFiles({ name: 'banco.png', mimeType: 'image/png', buffer: big })
  await expect(dialog.getByText('1 nuevos y 0 a actualizar.')).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await dialog.getByRole('button', { name: 'Cargar productos' }).click()
  await expect(page.getByRole('status').first()).toContainText('1 nuevos')

  const data = await (await page.request.get('/api/store/vacia')).json()
  expect(data.products).toHaveLength(1)
  const sent = await (await page.request.get(data.products[0].image)).body()
  const meta = await sharp(sent).metadata()
  expect([meta.format, meta.width, meta.height]).toEqual(['webp', 1600, 1200])

  page.on('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Banco de taller' }).click()
  await page.getByRole('button', { name: 'Eliminar producto' }).click()
  await expect(page.getByText('No hay productos con esa búsqueda.')).toBeVisible()
  expect((await page.request.get(data.products[0].image)).status()).toBe(404)
})
