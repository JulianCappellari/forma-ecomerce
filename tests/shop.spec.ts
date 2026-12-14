import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

async function snap(page: Page, name: string) {
  await page.screenshot({
    path: 'docs/visual-review/' + name + '.jpg',
    quality: 85,
    animations: 'disabled',
  })
}

test('Ambientes, menú, filtros y navegación', async ({ page }) => {
  await page.goto('/')
  const next = page.getByRole('button', { name: 'Colección siguiente' })
  for (const name of ['Lámpara Ámbar', 'Jarrón Lava', 'Sillón Nube']) {
    await next.click()
    await expect(page.getByRole('button', { name: 'Ver ' + name })).toBeVisible()
    await page.locator('picture img').evaluate((img: HTMLImageElement) => img.decode())
    await snap(page, name.split(' ')[1])
  }
  await page.getByRole('banner').getByText('Tienda', { exact: true }).click()
  await page.getByRole('link', { name: 'Iluminación', exact: true }).click()
  await expect(page.getByRole('article')).toHaveCount(7)
  await page.getByRole('combobox').selectOption('asc')
  await expect(page.getByRole('article').first()).toContainText('Luna')
  await page.getByLabel('Filtrar piezas').fill('ambar')
  await expect(page.getByRole('article')).toHaveCount(1)
  await page.getByLabel('Filtrar piezas').fill('xxxx')
  await page.getByRole('button', { name: 'Limpiar búsqueda' }).click()
  await expect(page.getByRole('article')).toHaveCount(7)
  await page.goBack()
  await expect(next).toBeVisible()
  await page.getByRole('link', { name: 'Colecciones' }).click()
  await page.getByRole('link', { name: /Objetos/ }).click()
  await expect(page.getByRole('article')).toHaveCount(7)
})

test('Búsqueda, favoritos, compra y reintento después de perder respuesta', async ({ page }) => {
  await page.goto('/')
  const dialog = page.getByRole('dialog')
  const search = page.getByRole('button', { name: 'Buscar', exact: true })
  await search.focus()
  await page.keyboard.press('Enter')
  const field = page.getByLabel('Buscar en la tienda')
  await expect(field).toBeFocused()
  await field.fill('terracota')
  await dialog.getByRole('button', { name: /Favorito · Lámpara Ámbar/ }).click()
  await page.keyboard.press('Escape')
  await expect(search).toBeFocused()
  await page.reload()
  await page.getByRole('button', { name: 'Favoritos', exact: true }).click()
  await dialog.getByText('Lámpara Ámbar', { exact: true }).click()
  await dialog.getByRole('button', { name: 'Sumar una unidad' }).click()
  await dialog.getByRole('button', { name: 'Agregar a la bolsa' }).click()
  await expect(dialog.getByText('$298.000').first()).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Bolsa, 2 productos' }).click()
  await dialog.getByRole('button', { name: 'Restar una unidad' }).click()
  await dialog.getByText('Finalizar compra').click()
  await dialog.getByLabel('Envío a domicilio').check()
  await expect(dialog.getByText('$167.000')).toBeVisible()
  const submit = dialog.getByRole('button', { name: 'Confirmar pedido' })
  await submit.click()
  await expect(dialog.getByLabel('Nombre')).toBeFocused()
  await dialog.getByLabel('Nombre').fill('Demo')
  await dialog.getByLabel('Correo electrónico').fill('demo@example.com')
  await dialog.getByLabel('Calle y número').fill('Prueba 123')
  await dialog.getByLabel('Localidad y provincia').fill('Localidad de prueba')
  await dialog.getByLabel('Código postal').fill('1000')
  await dialog.getByLabel('Teléfono').fill('11 0000 0000')
  await dialog.getByLabel(/Acepto los términos/).check()
  let ref = ''
  await page.route(
    '**/api/store/forma/orders',
    async (route) => {
      const resp = await route.fetch()
      ref = (await resp.json()).ref
      await route.abort()
    },
    { times: 1 },
  )
  await submit.click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  await snap(page, 'error')
  const pending = page.waitForRequest('**/api/store/forma/orders')
  await submit.click()
  expect(Object.keys((await pending).postDataJSON()).sort()).toEqual([
    'accept',
    'coupon',
    'customer',
    'delivery',
    'key',
    'lines',
    'payment',
    'total',
  ])
  await expect(dialog.getByText('Pedido registrado')).toBeVisible()
  await expect(dialog.getByRole('status')).toContainText(ref.slice(0, 8).toUpperCase())
  await snap(page, 'exito')
  await dialog.getByText('Volver a la tienda').click()
  await page.getByRole('button', { name: 'Bolsa, 0 productos' }).click()
  await expect(dialog.getByText('Tu bolsa está vacía')).toBeVisible()
  await snap(page, 'vacio')
})

test.describe('Móvil', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
  })
  test('Compra táctil con retiro y movimiento reducido', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Menú' }).tap()
    await page.getByRole('dialog').getByText('Muebles').tap()
    await page.getByRole('article').filter({ hasText: 'Sillón Nube' }).getByText('Sillón Nube').tap()
    const dialog = page.getByRole('dialog')
    await snap(page, 'producto')
    await dialog.getByText('Agregar a la bolsa').tap()
    await snap(page, 'bolsa')
    await dialog.getByText('Finalizar compra').tap()
    await snap(page, 'checkout')
    await dialog.getByLabel('Nombre').fill('Prueba')
    await dialog.getByLabel('Correo electrónico').fill('demo@example.com')
    await dialog.getByLabel('Teléfono').fill('11 0000 0000')
    await dialog.getByLabel(/Acepto los términos/).check()
    await dialog.getByRole('button', { name: 'Confirmar pedido' }).tap()
    await expect(dialog.getByRole('status')).toContainText('$685.000')
  })
})

test('Encuadres móviles de las otras colecciones', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  for (const name of ['luz', 'objetos']) {
    await page.getByRole('button', { name: 'Colección siguiente' }).click()
    await page.locator('picture img').evaluate((img: HTMLImageElement) => img.decode())
    await snap(page, 'movil-' + name)
  }
})

test('Colecciones ilustradas y galería de producto', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#Colecciones')
  const links = page.locator('.collections a')
  await expect(links).toHaveCount(10)
  for (const link of await links.all()) {
    await link.scrollIntoViewIfNeeded()
    await link.locator('img').evaluate((el: HTMLImageElement) => el.decode())
  }
  await links.filter({ hasText: 'Audio' }).click()
  await expect(page.getByRole('heading', { name: 'Audio', exact: true })).toBeVisible()
  await expect(page.locator('.tools [aria-current]')).toBeInViewport()
  await expect(page.locator('.roomArt')).toHaveAttribute('src', '/media/ambiente-audio.webp')
  await page
    .getByRole('button', { name: /Tocadiscos Giro/ })
    .first()
    .click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Ver en ambiente' }).click()
  await dialog.locator('.roomPhoto').evaluate((el: HTMLImageElement) => el.decode())
  await expect(dialog.locator('.roomPhoto')).toBeInViewport({ ratio: 0.99 })
  await expect(dialog.locator('.roomPhoto')).toHaveCSS('object-fit', 'contain')
  await snap(page, 'galeria-audio')
  await dialog.getByRole('button', { name: 'Foto 1' }).click()
  await expect(dialog.locator('.detailPhoto > img')).toHaveAttribute(
    'src',
    '/media/recortes/vinilo.webp',
  )
})

test('Armá tu rincón: mover, sumar, quitar y comprar el conjunto', async ({ page }) => {
  await page.goto('/#Rincón')
  const things = page.locator('.thing')
  await expect(things).toHaveCount(5)
  const chair = page.getByRole('button', { name: 'Sillón Nube, en la escena' })
  const before = (await chair.boundingBox())!
  await chair.press('ArrowLeft')
  expect((await chair.boundingBox())!.x).toBeLessThan(before.x)
  // True scale: the 92 cm armchair is drawn larger than the 46 cm side table.
  const table = (await page.getByRole('button', { name: 'Mesa Torno, en la escena' }).boundingBox())!
  expect(before.width).toBeGreaterThan(table.width * 1.6)
  await chair.press('Delete')
  await expect(things).toHaveCount(4)
  await page.getByRole('button', { name: /Sumar a la escena: Sillón Nube/ }).click()
  await page.reload()
  await expect(things).toHaveCount(5)
  await page.getByRole('button', { name: /Sumar el rincón/ }).click()
  await expect(page.locator('.setNotice')).toContainText('5 piezas están en tu bolsa.')
  await expect(page.getByRole('button', { name: 'Bolsa, 5 productos' })).toBeVisible()
  await page.locator('.corner').screenshot({ path: 'docs/visual-review/rincon.jpg', quality: 85 })
  const axe = await new AxeBuilder({ page }).analyze()
  expect(axe.violations).toEqual([])
})
