import type { DatabaseSync } from 'node:sqlite'
import { brandFor, inventory } from './data.ts'

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
export const storePath = (slug: string) => (slug === 'forma' ? '/' : '/t/' + slug)
export const productPath = (slug: string, id: string) =>
  (slug === 'forma' ? '' : '/t/' + slug) + '/p/' + id

/** Puts the real title, description and structured data in the page that crawlers and chats read. */
export function describe(db: DatabaseSync, html: string, slug: string, id: string, origin: string) {
  const brand = brandFor(db, slug)
  const p = inventory(db, slug).find((x) => x.id === id && x.active)
  const title = p ? `${p.name} — ${brand.name}` : `${brand.name} — Tienda online`
  const text = (p ? p.description : brand.about).slice(0, 200)
  const url = origin + (p ? productPath(slug, p.id) : storePath(slug))
  const demo = slug === 'forma'
  const image = origin + (p ? p.image : brand.cover || (demo ? '/media/sala.webp' : '/marca.svg'))
  const data = p && {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.name,
    description: p.description,
    image,
    offers: {
      '@type': 'Offer',
      price: p.price,
      priceCurrency: 'ARS',
      availability: 'https://schema.org/' + (p.stock ? 'InStock' : 'OutOfStock'),
      url,
    },
  }
  const meta = (property: string, content: string) =>
    `<meta property="og:${property}" content="${escape(content)}" />`
  const head = [
    `<link rel="canonical" href="${escape(url)}" />`,
    meta('type', p ? 'product' : 'website'),
    meta('title', title),
    meta('description', text),
    meta('url', url),
    meta('image', image),
    data
      ? `<script type="application/ld+json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>`
      : '',
  ].join('')
  // The fallback for visitors without JavaScript describes the sample store.
  const page = demo
    ? html
    : html.replace(
        /<noscript[\s\S]*?<\/noscript>/,
        () =>
          `<noscript><h1>${escape(brand.name)}</h1><p>Activá JavaScript para ver la tienda.</p></noscript>`,
      )
  return page
    .replace(/<title>[^<]*<\/title>/, () => `<title>${escape(title)}</title>`)
    .replace(
      /<meta\s+name="description"[^>]*>/,
      () => `<meta name="description" content="${escape(text)}" />`,
    )
    .replace('</head>', () => head + '</head>')
}

export function sitemap(db: DatabaseSync, origin: string) {
  const urls = db
    .prepare('SELECT slug FROM stores')
    .all()
    .flatMap((row) => {
      const slug = String(row.slug)
      const own = inventory(db, slug).filter((p) => p.active)
      return [storePath(slug), ...own.map((p) => productPath(slug, p.id))]
    })
  return (
    '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    urls.map((u) => `<url><loc>${escape(origin + u)}</loc></url>`).join('') +
    '</urlset>'
  )
}
