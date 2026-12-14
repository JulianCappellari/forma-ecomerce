import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

export async function capture(page: Page, name: string, fullPage = false) {
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all(
      Array.from(document.images)
        // Hidden lazy images never load, so only the ones actually laid out are awaited.
        .filter((i) => i.getBoundingClientRect().width && i.getBoundingClientRect().top < innerHeight)
        .map((i) => i.decode()),
    )
  })
  await page.screenshot({
    path: 'docs/visual-review/' + name + '.jpg',
    quality: 87,
    animations: 'disabled',
    fullPage,
  })
}
for (const width of [1440, 390, 768, 1024, 375]) {
  test('Inicio y catálogo ' + width, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    await page.setViewportSize({ width, height: width === 1440 ? 900 : width === 768 ? 1024 : 844 })
    await page.addInitScript(() => {
      const data = { lcp: 0, cls: 0 }
      Object.assign(window, { metrics: data })
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) data.lcp = entry.startTime
      }).observe({ type: 'largest-contentful-paint', buffered: true })
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries())
          if (!('hadRecentInput' in entry && entry.hadRecentInput))
            data.cls += Number(Reflect.get(entry, 'value'))
      }).observe({ type: 'layout-shift', buffered: true })
    })
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await capture(page, 'inicio-' + width)
    console.log(
      width,
      await page.evaluate(() => ({
        ...Reflect.get(window, 'metrics'),
        bytes: performance
          .getEntriesByType('resource')
          .reduce((n, e) => n + (e as PerformanceResourceTiming).transferSize, 0),
      })),
    )
    if (width === 1440 || width === 390) await capture(page, 'pagina-' + width, true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    await page.getByRole('link', { name: 'Explorar colección' }).click()
    await expect(page.getByRole('article')).toHaveCount(72)
    const pictures = page.locator('.catalog article .photo img')
    const sources = await pictures.evaluateAll(async (images: HTMLImageElement[]) =>
      Promise.all(
        images.map(async (img) => {
          await img.decode()
          if (!img.naturalWidth || !img.src.endsWith('/media/recortes/' + img.dataset.flipId + '.webp'))
            throw new Error(img.alt)
          return img.src
        }),
      ),
    )
    expect(new Set(sources).size).toBe(72)
    await expect(page.getByRole('status').filter({ hasText: '72 piezas' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    if (width === 1440 || width === 390) await capture(page, 'tienda-' + width, true)
    expect(errors).toEqual([])
  })
}

test('Controles de accesibilidad', async ({ page }) => {
  await page.goto('/')
  for (const action of ['Inicio', 'Ver Sillón Nube', 'Agregar a la bolsa', 'Finalizar compra']) {
    if (action !== 'Inicio') await page.getByRole('button', { name: action }).first().click()
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect
      .soft(
        violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
        action,
      )
      .toEqual([])
  }
})

test('Recortes con respaldo de foto original y movimiento reducido', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/media/recortes/ambar.webp', (route) => route.abort())
  await page.goto('/#tienda')
  const amber = page.locator('.photo img[data-flip-id="ambar"]')
  await expect(amber).toHaveAttribute('src', '/media/ambar.webp')
  await amber.evaluate((img: HTMLImageElement) => img.decode())
  const cloud = page.locator('.photo img[data-flip-id="nube"]')
  await expect(cloud).toHaveClass('cutout')
  await cloud.hover()
  await expect(cloud).toHaveCSS('transform', 'none')
  await expect(cloud).toHaveCSS('mask-image', 'none')
  await page.goto('/estudio')
  await expect(page.locator('.previewGrid .cutout')).toHaveCount(2)
  await expect(page.locator('.previewScene img')).toHaveAttribute('src', '/media/sala.webp')
})

test('La elevación sigue la silueta del producto con mouse y teclado', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/#tienda')
  const item = page.locator('.photo img[data-flip-id="nube"]')
  const card = page.getByRole('button', { name: /Sillón Nube/ }).filter({ has: item })
  await item.hover()
  await expect(item).not.toHaveCSS('transform', 'none')
  await expect(item).toHaveCSS('filter', /drop-shadow/)
  await page.mouse.move(0, 0)
  await expect(item).toHaveCSS('transform', 'none')
  await card.focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Shift+Tab')
  await expect(card).toBeFocused()
  await expect(item).not.toHaveCSS('transform', 'none')
})
