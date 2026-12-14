import type { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { initial } from './seed.ts'
import {
  defaults,
  defaultSettings,
  type Brand,
  type Product,
  type PublicSettings,
  type Settings,
  type Variant,
} from '../src/catalog.ts'

export class Problem extends Error {
  code: number
  constructor(code: number, message: string) {
    super(message)
    this.code = code
  }
}
export function check(ok: unknown, message = 'Revisá los datos ingresados.', code = 400): asserts ok {
  if (!ok) throw new Problem(code, message)
}
export function transaction<T>(db: DatabaseSync, fn: () => T) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const data = fn()
    db.exec('COMMIT')
    return data
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}
/** A new client starts with neutral texts, one category and no products. */
const blankBrand = {
  ...defaults,
  first: 'Bienvenidos a',
  second: 'la tienda',
  label: 'Tienda online',
  about: 'Contá acá quiénes son y qué venden.',
}
const blankSettings = {
  categories: [{ name: 'Productos', color: '#24242d' }],
  contact: { email: '', whatsapp: '', address: '' },
  shipping: { ...defaultSettings.shipping, pickupLabel: 'Retiro en el local' },
}

export function seed(
  db: DatabaseSync,
  slug: string,
  name: string,
  secret: string | null,
  sample = true,
) {
  db.prepare('INSERT INTO stores(slug,brand,secret) VALUES(?,?,?)').run(
    slug,
    JSON.stringify({ ...(sample ? defaults : blankBrand), name }),
    secret,
  )
  if (!sample) {
    db.prepare('UPDATE stores SET settings=? WHERE slug=?').run(JSON.stringify(blankSettings), slug)
    return
  }
  const insert = db.prepare('INSERT INTO products(store,id,data,stock) VALUES(?,?,?,?)')
  for (const { id, stock, version, ...p } of initial) insert.run(slug, id, JSON.stringify(p), stock)
}

export function migrate(db: DatabaseSync) {
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000')
  transaction(db, () => {
    db.exec(`CREATE TABLE IF NOT EXISTS stores(slug TEXT PRIMARY KEY,brand TEXT NOT NULL,secret TEXT);
 CREATE TABLE IF NOT EXISTS products(store TEXT NOT NULL REFERENCES stores(slug),id TEXT NOT NULL,
 data TEXT NOT NULL,stock INTEGER NOT NULL CHECK(stock>=0),version INTEGER NOT NULL DEFAULT 1,PRIMARY KEY(store,id));
 CREATE TABLE IF NOT EXISTS photos(id TEXT PRIMARY KEY,store TEXT NOT NULL REFERENCES stores(slug),data BLOB NOT NULL);
 CREATE TABLE IF NOT EXISTS leads(id INTEGER PRIMARY KEY,data TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
 CREATE TABLE IF NOT EXISTS orders(attempt TEXT PRIMARY KEY NOT NULL,ref TEXT UNIQUE NOT NULL,snapshot TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);`)
    if (!db.prepare('SELECT 1 FROM stores WHERE slug=?').get('forma')) seed(db, 'forma', 'Forma', null)
    if (!db.prepare("SELECT 1 FROM pragma_table_info('orders') WHERE name='store'").get()) {
      db.exec(`ALTER TABLE orders ADD COLUMN store TEXT NOT NULL DEFAULT 'forma';
 ALTER TABLE orders ADD COLUMN status TEXT NOT NULL DEFAULT 'Pendiente';
 ALTER TABLE orders ADD COLUMN tracked INTEGER NOT NULL DEFAULT 0;
 ALTER TABLE orders ADD COLUMN names TEXT NOT NULL DEFAULT '{}';`)
    }
    // Stores that never edited their identity move to the new default wall colour.
    db.exec(`UPDATE stores SET brand=json_set(brand,'$.accent','#4a151b')
 WHERE json_extract(brand,'$.accent')='#22221e' AND json_extract(brand,'$.version')=1`)
    db.exec('CREATE INDEX IF NOT EXISTS orders_store_time ON orders(store,created_at DESC)')
    db.exec(`CREATE TABLE IF NOT EXISTS customers(store TEXT NOT NULL REFERENCES stores(slug),email TEXT NOT NULL,
 name TEXT NOT NULL,secret TEXT NOT NULL,PRIMARY KEY(store,email));
 CREATE TABLE IF NOT EXISTS tokens(hash TEXT PRIMARY KEY,store TEXT NOT NULL,subject TEXT NOT NULL,expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS outbox(id INTEGER PRIMARY KEY,store TEXT NOT NULL,recipient TEXT NOT NULL,subject TEXT NOT NULL,
 body TEXT NOT NULL,sent INTEGER NOT NULL DEFAULT 0,tries INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
 CREATE TABLE IF NOT EXISTS withdrawals(code TEXT PRIMARY KEY,store TEXT NOT NULL REFERENCES stores(slug),data TEXT NOT NULL,
 done INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);`)
    const has = (table: string, column: string) =>
      db.prepare('SELECT 1 FROM pragma_table_info(?) WHERE name=?').get(table, column)
    if (!has('stores', 'settings'))
      db.exec("ALTER TABLE stores ADD COLUMN settings TEXT NOT NULL DEFAULT '{}'")
    // Orders placed before reservations existed keep an empty value and never expire.
    if (!has('orders', 'hold_until'))
      db.exec("ALTER TABLE orders ADD COLUMN hold_until TEXT NOT NULL DEFAULT ''")
    if (!has('orders', 'customer'))
      db.exec(`ALTER TABLE orders ADD COLUMN customer TEXT;
 ALTER TABLE orders ADD COLUMN method TEXT;
 ALTER TABLE orders ADD COLUMN paid INTEGER NOT NULL DEFAULT 0;
 ALTER TABLE orders ADD COLUMN account TEXT;`)
  })
}

export function inventory(db: DatabaseSync, slug: string): Product[] {
  return db
    .prepare('SELECT * FROM products WHERE store=? ORDER BY rowid')
    .all(slug)
    .map((row) => ({
      ...JSON.parse(String(row.data)),
      id: row.id,
      stock: row.stock,
      version: row.version,
    }))
}
export function brandFor(db: DatabaseSync, slug: string): Brand {
  const store = db.prepare('SELECT brand FROM stores WHERE slug=?').get(slug)
  check(store, 'Tienda inexistente.', 404)
  return JSON.parse(String(store.brand))
}
export function settingsFor(db: DatabaseSync, slug: string): Settings {
  const row = db.prepare('SELECT settings FROM stores WHERE slug=?').get(slug)
  check(row, 'Tienda inexistente.', 404)
  const stored = JSON.parse(String(row.settings))
  const base = structuredClone(defaultSettings)
  // Stores saved before a payment option existed take its default.
  return { ...base, ...stored, payments: { ...base.payments, ...stored.payments } }
}
export function publicSettings(db: DatabaseSync, slug: string): PublicSettings {
  const { coupons, ...visible } = settingsFor(db, slug)
  return visible
}
export function readStore(db: DatabaseSync, slug: string) {
  return {
    slug,
    brand: brandFor(db, slug),
    settings: publicSettings(db, slug),
    products: inventory(db, slug).filter((p) => p.active),
  }
}

export function textField(v: unknown, min: number, max: number): asserts v is string {
  check(
    typeof v === 'string' &&
      v.trim().length >= min &&
      v.length <= max &&
      !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(v),
  )
}
export function darkEnough(color: unknown): asserts color is string {
  check(typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color))
  const [r, g, b] = [1, 3, 5].map((n) => (parseInt(color.slice(n, n + 2), 16) / 255) ** 2.2)
  check(
    0.2126 * r + 0.7152 * g + 0.0722 * b < 0.16,
    'Elegí un tono más oscuro para asegurar el contraste con blanco.',
  )
}
export const placeholder = '/sin-foto.svg'
function imageOk(db: DatabaseSync, slug: string, path: string) {
  return (
    typeof path === 'string' &&
    (path === placeholder ||
      initial.some((p) => p.image === path) ||
      !!db.prepare('SELECT 1 FROM photos WHERE id=? AND store=?').get(path, slug))
  )
}
export const conflict = 'Hubo cambios en otra sesión. Actualizá el panel antes de volver a editar.'
function readVariants(v: unknown): Variant[] {
  if (v === undefined) return []
  check(Array.isArray(v) && v.length <= 30, 'Demasiadas variantes.')
  const labels = new Set<string>()
  return v.map((item: Variant) => {
    textField(item?.label, 1, 30)
    const label = item.label.trim()
    check(!labels.has(label.toLowerCase()), 'Hay variantes repetidas.')
    labels.add(label.toLowerCase())
    check(
      Number.isInteger(item.stock) && item.stock >= 0 && item.stock <= 1000000,
      'Stock fuera de rango.',
    )
    const known = typeof item.id === 'string' && /^[\w-]{1,36}$/.test(item.id)
    return { id: known ? item.id : randomUUID(), label, stock: item.stock }
  })
}
export function writeProduct(db: DatabaseSync, slug: string, p: Product) {
  check(p && typeof p === 'object')
  for (const v of [p.name, p.material, p.size]) textField(v, 1, 80)
  textField(p.description, 1, 800)
  check(
    settingsFor(db, slug).categories.some((c) => c.name === p.category) && imageOk(db, slug, p.image),
    'Elegí una categoría y una imagen válidas.',
  )
  const images = p.images ?? []
  check(
    Array.isArray(images) && images.length <= 6 && images.every((i) => imageOk(db, slug, i)),
    'Revisá las fotos adicionales.',
  )
  const variants = readVariants(p.variants)
  const stock = variants.length ? variants.reduce((n, v) => n + v.stock, 0) : p.stock
  const compareAt = p.compareAt || 0
  check(
    Number.isSafeInteger(p.price) &&
      p.price >= 1 &&
      p.price <= 999999999 &&
      Number.isSafeInteger(compareAt) &&
      compareAt >= 0 &&
      compareAt <= 999999999 &&
      Number.isInteger(stock) &&
      stock >= 0 &&
      stock <= 1000000,
    'Precio o stock fuera de rango.',
  )
  check(typeof p.active === 'boolean' && typeof p.featured === 'boolean' && typeof p.fresh === 'boolean')
  const data = JSON.stringify({
    name: p.name.trim(),
    category: p.category,
    image: p.image,
    images,
    variants,
    compareAt,
    description: p.description.trim(),
    material: p.material.trim(),
    size: p.size.trim(),
    price: p.price,
    active: p.active,
    featured: p.featured,
    fresh: p.fresh,
  })
  if (p.id === '') {
    check(p.version === 0)
    db.prepare('INSERT INTO products(store,id,data,stock) VALUES(?,?,?,?)').run(
      slug,
      randomUUID(),
      data,
      stock,
    )
  } else {
    check(typeof p.id === 'string' && Number.isInteger(p.version))
    const result = db
      .prepare(
        'UPDATE products SET data=?,stock=?,version=version+1 WHERE store=? AND id=? AND version=?',
      )
      .run(data, stock, slug, p.id, p.version)
    check(result.changes, conflict, 409)
  }
}

/** Removes a product and the uploaded photos nothing else uses. Past orders keep its name. */
export function removeProduct(db: DatabaseSync, slug: string, v: { id?: unknown; version?: unknown }) {
  check(typeof v.id === 'string' && Number.isInteger(v.version))
  const item = inventory(db, slug).find((p) => p.id === v.id)
  check(item, 'Producto inexistente.', 404)
  const result = db
    .prepare('DELETE FROM products WHERE store=? AND id=? AND version=?')
    .run(slug, v.id, v.version as number)
  check(result.changes, conflict, 409)
  const used = JSON.stringify([inventory(db, slug), brandFor(db, slug)])
  const drop = db.prepare('DELETE FROM photos WHERE id=? AND store=?')
  for (const path of [item.image, ...(item.images ?? [])])
    if (!used.includes(JSON.stringify(path))) drop.run(path, slug)
}

const rowColors = ['#4a151b', '#5f3a06', '#24242d', '#4c2a57', '#1f3a2a', '#152f4b', '#641c38']
/** Creates or updates products by name. All rows go in, or none. */
export function importProducts(db: DatabaseSync, slug: string, rows: unknown) {
  check(Array.isArray(rows) && rows.length >= 1 && rows.length <= 500, 'Cargá entre 1 y 500 filas.')
  const settings = settingsFor(db, slug)
  const categories = [...settings.categories]
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
  const items = inventory(db, slug)
  rows.forEach((row: Record<string, any>, i) => {
    try {
      textField(row?.name, 1, 80)
      for (const k of ['category', 'material', 'size', 'description'] as const)
        textField(row[k] ?? '', 0, 800)
      const found = items.filter((p) => same(p.name, row.name))
      check(found.length < 2, 'Hay más de un producto con ese nombre.')
      const old = found[0]
      let category = old?.category ?? categories[0].name
      if (row.category?.trim()) {
        const existing = categories.find((c) => same(c.name, row.category))
        category = existing?.name ?? row.category.trim()
        if (!existing) {
          textField(category, 1, 24)
          check(
            categories.length < 30 &&
              !/[#/?]/.test(category) &&
              !['inicio', 'tienda', 'novedades', 'colecciones', 'rincón'].includes(
                category.toLowerCase(),
              ),
            'Nombre de categoría no disponible.',
          )
          categories.push({ name: category, color: rowColors[categories.length % rowColors.length] })
          db.prepare('UPDATE stores SET settings=? WHERE slug=?').run(
            JSON.stringify({ ...settings, categories, version: settings.version + 1 }),
            slug,
          )
        }
      }
      // An empty cell keeps what the product already had.
      const text = (value: string, before: string | undefined, fallback: string) =>
        value?.trim() || before || fallback
      const image = row.image || old?.image || placeholder
      const stock = Number.isInteger(row.stock) && row.stock >= 0 ? row.stock : (old?.stock ?? 0)
      const next: Product = {
        id: old?.id ?? '',
        version: old?.version ?? 0,
        name: row.name,
        category,
        image,
        images: old?.images,
        variants: old?.variants,
        compareAt: old?.compareAt,
        price: row.price,
        stock,
        material: text(row.material, old?.material, 'Sin especificar'),
        size: text(row.size, old?.size, 'Sin especificar'),
        description: text(row.description, old?.description, row.name.trim()),
        active: old ? old.active : image !== placeholder,
        featured: old?.featured ?? false,
        fresh: old?.fresh ?? true,
      }
      writeProduct(db, slug, next)
      if (!old) items.push({ ...next, id: 'new-' + i })
      else Object.assign(old, next, { version: next.version + 1 })
    } catch (e) {
      if (e instanceof Problem) throw new Problem(e.code, `Fila ${i + 2}: ${e.message}`)
      throw e
    }
  })
}

export function writeBrand(db: DatabaseSync, slug: string, b: Brand) {
  check(b && typeof b === 'object')
  textField(b.name, 1, 24)
  textField(b.first, 1, 18)
  textField(b.second, 1, 18)
  textField(b.label, 1, 32)
  textField(b.about, 1, 800)
  check(
    (b.logo === '/marca.svg' || imageOk(db, slug, b.logo)) &&
      (b.cover === '' || imageOk(db, slug, b.cover)),
  )
  darkEnough(b.accent)
  check(b.version === brandFor(db, slug).version, conflict, 409)
  db.prepare('UPDATE stores SET brand=? WHERE slug=?').run(
    JSON.stringify({
      name: b.name.trim(),
      logo: b.logo,
      cover: b.cover,
      accent: b.accent,
      first: b.first.trim(),
      second: b.second.trim(),
      label: b.label.trim(),
      about: b.about.trim(),
      version: b.version + 1,
    }),
    slug,
  )
}

export function secretFor(db: DatabaseSync, slug: string): string | null {
  const row = db.prepare('SELECT secret FROM stores WHERE slug=?').get(slug)
  return row?.secret ? String(row.secret) : null
}

/** Creates the store when missing and replaces its access key. */
export function setStoreKey(
  db: DatabaseSync,
  slug: string,
  name: string,
  secret: string,
  sample = true,
) {
  check(/^[a-z0-9-]{2,30}$/.test(slug), 'El identificador admite minúsculas, números y guiones.')
  textField(name, 1, 24)
  transaction(db, () => {
    if (db.prepare('SELECT 1 FROM stores WHERE slug=?').get(slug))
      db.prepare('UPDATE stores SET secret=? WHERE slug=?').run(secret, slug)
    else seed(db, slug, name, secret, sample)
  })
}

// The type is decided by the file signature, never by what the client declares.
function imageType(data: Buffer) {
  if (data.length < 12) return
  if (data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])))
    return { ext: 'jpg', type: 'image/jpeg' }
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return { ext: 'png', type: 'image/png' }
  if (data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP')
    return { ext: 'webp', type: 'image/webp' }
}
export function addPhoto(db: DatabaseSync, slug: string, data: Buffer) {
  const kind = imageType(data)
  check(kind, 'Subí una imagen JPG, PNG o WebP.', 415)
  const count = Number(db.prepare('SELECT count(*) AS n FROM photos WHERE store=?').get(slug)!.n)
  check(count < 1000, 'Alcanzaste el máximo de fotos de la tienda.', 409)
  const id = '/photos/' + randomUUID() + '.' + kind.ext
  db.prepare('INSERT INTO photos(id,store,data) VALUES(?,?,?)').run(id, slug, data)
  return id
}
export function photo(db: DatabaseSync, id: string) {
  const row = db.prepare('SELECT data FROM photos WHERE id=?').get(id)
  if (!row) return
  const data = Buffer.from(row.data as Uint8Array)
  return { data, type: imageType(data)!.type }
}

export function addLead(db: DatabaseSync, v: Record<string, unknown>) {
  check(Object.keys(v).sort().join(',') === 'business,consent,contact,message,name')
  textField(v.name, 2, 70)
  textField(v.contact, 5, 120)
  textField(v.business, 2, 80)
  textField(v.message, 0, 600)
  check(v.consent === true, 'Necesitamos tu autorización para guardar el contacto.')
  check(
    Number(db.prepare('SELECT count(*) AS n FROM leads').get()!.n) < 2000,
    'No podemos recibir más consultas.',
    429,
  )
  db.prepare('INSERT INTO leads(data) VALUES(?)').run(
    JSON.stringify({
      name: v.name.trim(),
      contact: v.contact.trim(),
      business: v.business.trim(),
      message: (v.message as string).trim(),
    }),
  )
}
