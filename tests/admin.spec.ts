import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import sharp from 'sharp'
import { DatabaseSync } from 'node:sqlite'
import { createApp } from '../server/app.ts'
import { once } from 'node:events'

const snap = (page: Page, name: string, fullPage = false) =>
  page.screenshot({
    path: 'docs/visual-review/' + name + '.jpg',
    quality: 85,
    animations: 'disabled',
    fullPage,
  })
async function axe(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect
    .soft(
      violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
      label,
    )
    .toEqual([])
}
function watch(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    // The signed-out panel asks the server who it is and receives a 401 by design.
    if (m.type() === 'error' && !/401/.test(m.text())) errors.push(m.text())
  })
  return errors
}
async function enter(page: Page, slug: string) {
  await page.goto('/admin/' + slug)
  await page.getByLabel('Clave de acceso').fill('solo-para-pruebas')
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByRole('heading', { name: 'Resumen' })).toBeVisible()
}

test('El comercio crea un producto, cambia su marca y atiende un pedido', async ({ page }) => {
  const errors = watch(page)
  await page.goto('/admin/casa-sur')
  await page.getByLabel('Clave de acceso').fill('equivocada')
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByRole('alert')).toHaveText('Clave incorrecta.')
  await axe(page, 'acceso')
  errors.length = 0
  await enter(page, 'casa-sur')
  await axe(page, 'resumen')
  await snap(page, 'panel-resumen')

  await page.getByRole('button', { name: 'Productos', exact: true }).click()
  await axe(page, 'productos')
  await page.getByRole('button', { name: 'Nuevo producto' }).click()
  const dialog = page.getByRole('dialog')
  const png = await sharp({ create: { width: 600, height: 600, channels: 3, background: '#8c3f22' } })
    .png()
    .toBuffer()
  await dialog
    .getByLabel('Subir foto')
    .setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: png })
  await dialog.getByLabel('Nombre').fill('Pieza de prueba')
  await dialog.getByLabel('Precio en pesos').fill('12345')
  await dialog.getByLabel('Stock').fill('2')
  await dialog.getByLabel('Material').fill('Barro')
  await dialog.getByLabel('Medidas').fill('10 cm')
  await dialog.getByLabel('Descripción').fill('Solo para la prueba.')
  await dialog.getByLabel('Destacado en la portada').check()
  await axe(page, 'editor')
  await dialog.getByRole('button', { name: 'Guardar producto' }).click()
  await expect(page.getByRole('status').first()).toHaveText('Producto guardado.')

  await page.getByRole('button', { name: 'Identidad' }).click()
  await page.getByLabel('Nombre de la tienda').fill('Casa Sur')
  await page.getByLabel('Título, primera línea').fill('El sur en')
  await page.getByLabel('Color de marca').fill('#2f4a38')
  await axe(page, 'identidad')
  await snap(page, 'panel-identidad')
  await page.getByRole('button', { name: 'Publicar cambios' }).click()
  await expect(page.getByRole('status').first()).toHaveText('Identidad publicada.')

  await page.goto('/t/casa-sur')
  await expect(page.getByRole('banner')).toContainText('CASA SUR')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('El sur en')
  await page.goto('/t/casa-sur#tienda')
  await page.getByLabel('Filtrar piezas').fill('pieza de prueba')
  await expect(page.getByRole('article').locator('img')).not.toHaveClass('cutout')
  await page.getByRole('article').getByText('Pieza de prueba').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Agregar a la bolsa' }).click()
  await page.getByRole('dialog').getByText('Finalizar compra').click()
  await page.getByRole('dialog').getByLabel('Nombre').fill('Demo')
  await page.getByRole('dialog').getByLabel('Correo electrónico').fill('demo@example.com')
  await page.getByRole('dialog').getByLabel('Teléfono').fill('11 0000 0000')
  await page
    .getByRole('dialog')
    .getByLabel(/Acepto los términos/)
    .check()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmar pedido' }).click()
  await expect(page.getByRole('dialog').getByText('Pedido registrado')).toBeVisible()

  await page.goto('/admin/casa-sur')
  await page
    .getByRole('navigation', { name: 'Panel' })
    .getByRole('button', { name: /^Pedidos/ })
    .click()
  await expect(page.getByText('1 × Pieza de prueba')).toBeVisible()
  await axe(page, 'pedidos')
  await page.getByRole('button', { name: /^Marcar En preparación/ }).click()
  await expect(page.getByText('En preparación', { exact: true })).toBeVisible()
  await snap(page, 'panel-pedidos')
  for (const tab of ['Categorías', 'Solicitudes', 'Cupones', 'Correos', 'Ajustes']) {
    await page.getByRole('button', { name: tab, exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: tab })).toBeVisible()
    await axe(page, tab)
    await snap(page, 'panel-' + tab.toLowerCase())
  }
  await page.getByRole('button', { name: 'Productos', exact: true }).click()
  await expect(
    page
      .getByRole('row', { name: /Pieza de prueba/ })
      .getByRole('cell')
      .nth(3),
  ).toHaveText('1')
  await snap(page, 'panel-productos')
  await page.getByRole('button', { name: 'Salir' }).click()
  await expect(page.getByLabel('Clave de acceso')).toBeVisible()
  expect(errors).toEqual([])
})

for (const width of [1440, 390]) {
  test('Página comercial ' + width, async ({ page }) => {
    test.setTimeout(90000)
    const errors = watch(page)
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 })
    await page.goto('/estudio')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.waitForTimeout(1800)
    await snap(page, 'estudio-' + width)
    // Scroll through so lazy images and scroll driven tweens settle before the full capture.
    for (let y = 0; y < 12000; y += 500) {
      await page.mouse.wheel(0, 500)
      await page.waitForTimeout(60)
    }
    await page.waitForTimeout(800)
    await snap(page, 'estudio-' + width + '-completa', true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    await page.getByLabel('Nombre de tu negocio').fill('Almacén Norte')
    await page.getByRole('radio', { name: 'Bosque' }).check()
    await page.getByLabel('Rubro').selectOption('Audio')
    await expect(page.getByLabel('Vista previa')).toContainText('ALMACÉN NORTE')
    await page.locator('#probar').screenshot({ path: `docs/visual-review/estudio-probar-${width}.jpg` })
    await expect(page.getByLabel('Tu negocio', { exact: true })).toHaveValue('Almacén Norte')
    await page.getByLabel('Tu nombre').fill('Alex Demo')
    await page.getByLabel('Correo o teléfono').fill('alex@example.com')
    await page.getByLabel(/Acepto que guarden/).check()
    await page.getByRole('button', { name: 'Enviar consulta' }).click()
    await expect(page.getByText('Recibimos tu consulta.')).toBeVisible()
    await axe(page, 'estudio')
    expect(errors).toEqual([])
  })
}
test('El título se reacomoda al girar o achicar la pantalla', async ({ page }) => {
  await page.goto('/estudio')
  await page.waitForTimeout(1500)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(1800)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await snap(page, 'estudio-reacomodo')
  await page.goto('/estudio#contacto')
  await expect(page.getByLabel('Tu nombre')).toBeInViewport()
})
test('La página comercial respeta movimiento reducido', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/estudio')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  expect(await page.locator('html.lenis').count()).toBe(0)
})

test('Variantes, enlace propio y páginas del comprador', async ({ page }) => {
  const errors = watch(page)
  await enter(page, 'casa-sur')
  await page.getByRole('button', { name: 'Productos', exact: true }).click()
  await page.getByRole('button', { name: /Sillón Nube/ }).click()
  const editor = page.getByRole('dialog')
  for (const [i, label] of ['Marfil', 'Gris'].entries()) {
    await editor.getByRole('button', { name: 'Agregar opción' }).click()
    await editor.getByLabel('Opción', { exact: true }).nth(i).fill(label)
    await editor
      .getByLabel('Unidades')
      .nth(i)
      .fill(i ? '0' : '3')
  }
  await axe(page, 'variantes')
  await editor.getByRole('button', { name: 'Guardar producto' }).click()
  await expect(page.getByRole('status').first()).toHaveText('Producto guardado.')

  await page.goto('/t/casa-sur/p/nube')
  const sheet = page.getByRole('dialog')
  await expect(sheet.getByRole('heading', { name: 'Sillón Nube' })).toBeVisible()
  await expect(sheet.getByRole('radio', { name: 'Marfil' })).toBeChecked()
  await axe(page, 'ficha con variantes')
  await snap(page, 'ficha-variantes')
  await sheet.getByRole('button', { name: 'Cerrar' }).click()
  await expect(page).toHaveURL(/\/t\/casa-sur$/)

  const footer = page.getByRole('contentinfo')
  for (const [button, heading] of [
    ['Seguir mi pedido', 'Seguí tu pedido'],
    ['Mi cuenta', 'Ingresar'],
    ['Términos', 'Términos y condiciones'],
    ['Botón de arrepentimiento', 'Botón de arrepentimiento'],
  ]) {
    await footer.getByRole('button', { name: button }).click()
    await expect(sheet.getByRole('heading', { name: heading })).toBeVisible()
    await axe(page, heading)
    await sheet.getByRole('button', { name: 'Cerrar' }).click()
  }
  expect(errors).toEqual([])
})
test('Inventario por categoría y edición rápida en celular', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await enter(page, 'forma')
  await snap(page, 'panel-390')
  await page.getByRole('button', { name: 'Menú del panel' }).click()
  await page.getByRole('button', { name: 'Productos', exact: true }).click()
  await page.getByLabel('Filtrar categoría').selectOption('Plantas')
  await page.getByLabel('Buscar productos').fill('lirio')
  await expect(page.getByRole('row')).toHaveCount(2)
  await page.getByRole('button', { name: 'Precio y stock · lirio' }).click()
  await page.getByLabel('Precio en pesos').fill('67500')
  await page.getByLabel('Unidades disponibles').fill('2')
  await snap(page, 'panel-rapido')
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByRole('status').first()).toHaveText('Precio y stock actualizados.')
  await expect(page.getByRole('table')).toContainText('$67.500')
  await page.getByLabel('Buscar productos').fill('')
  await page.getByLabel('Filtrar estado').selectOption('low')
  await expect(page.getByText('Lirio de la paz')).toBeVisible()
  await snap(page, 'panel-stock-390')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await page.goto('/p/lirio')
  await expect(page.getByRole('dialog')).toContainText('$67.500')
})
test('Alta inicial local, sesión y cierre', async ({ page }) => {
  const db = new DatabaseSync(':memory:')
  const server = createApp(db, { localSetup: true }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const addr = server.address()
    if (!addr || typeof addr === 'string') throw new Error('Puerto')
    await page.goto('http://127.0.0.1:' + addr.port + '/admin/forma')
    await expect(page.getByRole('heading', { name: 'Creá tu acceso' })).toBeVisible()
    await axe(page, 'alta')
    await snap(page, 'panel-alta')
    const key = crypto.randomUUID()
    await page.getByLabel('Nueva clave', { exact: true }).fill(key)
    await page.getByLabel('Repetí la clave').fill(key)
    await page.getByRole('button', { name: 'Crear clave y entrar' }).click()
    await expect(page.getByRole('heading', { name: 'Resumen' })).toBeVisible()
    for (const width of [1440, 1024, 768, 375]) {
      await page.setViewportSize({ width, height: 900 })
      await snap(page, 'panel-vista-' + width)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    }
    await page.getByRole('button', { name: 'Menú del panel' }).click()
    await page.getByRole('button', { name: 'Salir' }).click()
    await page.reload()
    await expect(page.getByLabel('Clave de acceso')).toBeVisible()
    await snap(page, 'panel-acceso-375')
  } finally {
    server.close()
    db.close()
  }
})

test('El configurador recorre las categorías, muestra el panel y abre la ficha correcta', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/estudio')
  await expect(page.locator('.previewGrid a')).toHaveCount(3)
  await page.getByRole('button', { name: 'Productos siguientes' }).click()
  await expect(page.locator('.previewGrid a').first()).not.toHaveAttribute('href', '/p/nube')
  await page.getByRole('button', { name: 'Productos anteriores' }).click()
  await expect(page.locator('.previewGrid a').first()).toHaveAttribute('href', '/p/nube')
  await page.getByLabel('Nombre de tu negocio').fill('Espacio de diseño del Sur')
  for (const width of [320, 375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
  const categories = page.getByLabel('Rubro')
  await expect(categories.locator('option')).toHaveCount(11)
  for (const name of await categories.locator('option').allTextContents()) {
    await categories.selectOption(name)
    await expect(page.locator('.previewGrid a')).toHaveCount(3)
    await page
      .locator('.preview img')
      .evaluateAll((images: HTMLImageElement[]) => Promise.all(images.map((i) => i.decode())))
  }
  await page.getByRole('button', { name: 'Tu panel de control' }).click()
  await expect(page.locator('.tourImage img')).toHaveAttribute('src', '/media/estudio/panel.webp')
  await page.getByRole('button', { name: 'Tu identidad visual' }).click()
  await expect(page.locator('.tourImage img')).toHaveAttribute('src', '/media/estudio/marca.webp')
  await page.getByRole('link', { name: /Ver Radio Aire/ }).click()
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Radio Aire' })).toBeVisible()
})
