import type { DatabaseSync } from 'node:sqlite'
import type { CategoryDef, Coupon, Settings, Zone } from '../src/catalog.ts'
import { check, conflict, darkEnough, inventory, settingsFor, textField } from './data.ts'
import { email } from './accounts.ts'

const reserved = ['inicio', 'tienda', 'novedades', 'colecciones', 'rincón']
const whole = (v: unknown, max = 999999999) =>
  Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) <= max
function list<T>(v: unknown, max: number): T[] {
  check(Array.isArray(v) && v.length <= max)
  return v as T[]
}
function flag(v: unknown) {
  check(typeof v === 'boolean')
  return v
}
function text(v: unknown, min: number, max: number) {
  textField(v, min, max)
  return v.trim()
}

export function writeSettings(db: DatabaseSync, slug: string, v: Record<string, any>) {
  const current = settingsFor(db, slug)
  check(v.version === current.version, conflict, 409)
  const renames: [string, string][] = []
  const categories = list<CategoryDef & { was?: string }>(v.categories, 30).map((c) => {
    const name = text(c?.name, 1, 24)
    check(!/[#/?]/.test(name) && !reserved.includes(name.toLowerCase()), 'Ese nombre está reservado.')
    darkEnough(c.color)
    if (c.was && c.was !== name) renames.push([c.was, name])
    return { name, color: c.color }
  })
  check(categories.length, 'Dejá al menos una categoría.')
  const names = new Set(categories.map((c) => c.name.toLowerCase()))
  check(names.size === categories.length, 'Hay categorías repetidas.')

  const contact = {
    email: v.contact?.email ? email(v.contact.email) : '',
    whatsapp: text(v.contact?.whatsapp, 0, 20).replace(/\D/g, ''),
    address: text(v.contact?.address, 0, 160),
  }
  const p = v.payments ?? {}
  const payments = {
    transfer: flag(p.transfer),
    transferDetails: text(p.transferDetails, 0, 400),
    cash: flag(p.cash),
    mercadopago: flag(p.mercadopago),
    holdHours: p.holdHours ?? current.payments.holdHours,
  }
  check(whole(payments.holdHours, 720), 'El plazo de reserva va de 0 a 720 horas.')
  check(payments.transfer || payments.cash || payments.mercadopago, 'Activá al menos un medio de pago.')
  const s = v.shipping ?? {}
  check(whole(s.price) && whole(s.freeFrom), 'Revisá los importes de envío.')
  const shipping = {
    pickup: flag(s.pickup),
    pickupLabel: text(s.pickupLabel, 1, 60),
    delivery: flag(s.delivery),
    price: s.price as number,
    freeFrom: s.freeFrom as number,
    zones: list<Zone>(s.zones, 40).map((z) => {
      check(
        whole(z?.from, 9999) && whole(z.to, 9999) && z.from <= z.to && whole(z.price),
        'Revisá las zonas de envío.',
      )
      return { name: text(z.name, 1, 40), from: z.from, to: z.to, price: z.price }
    }),
  }
  check(shipping.pickup || shipping.delivery, 'Activá retiro o envío.')
  const legal = {
    terms: text(v.legal?.terms, 1, 6000),
    privacy: text(v.legal?.privacy, 1, 6000),
    returns: text(v.legal?.returns, 1, 6000),
  }
  const coupons = list<Coupon>(v.coupons, 50).map((c) => {
    const code = text(c?.code, 3, 20).toUpperCase()
    check(/^[A-Z0-9-]+$/.test(code), 'Los cupones admiten letras, números y guiones.')
    check(c.kind === 'percent' || c.kind === 'amount')
    check(
      whole(c.value) && c.value > 0 && (c.kind === 'amount' || c.value <= 90),
      'Revisá el descuento: un porcentaje no puede superar 90.',
    )
    check(whole(c.min) && typeof c.until === 'string' && /^(|\d{4}-\d\d-\d\d)$/.test(c.until))
    return { code, kind: c.kind, value: c.value, min: c.min, until: c.until, active: flag(c.active) }
  })
  check(new Set(coupons.map((c) => c.code)).size === coupons.length, 'Hay cupones repetidos.')

  // Products follow their renamed category; a category that still has products cannot disappear.
  const rename = new Map(renames)
  const update = db.prepare(
    "UPDATE products SET data=json_set(data,'$.category',?),version=version+1 WHERE store=? AND id=?",
  )
  for (const item of inventory(db, slug)) {
    const next = rename.get(item.category) ?? item.category
    check(
      categories.some((c) => c.name === next),
      `La categoría «${item.category}» todavía tiene productos.`,
    )
    if (next !== item.category) update.run(next, slug, item.id)
  }
  const data: Settings = {
    categories,
    contact,
    payments,
    shipping,
    legal,
    coupons,
    version: current.version + 1,
  }
  db.prepare('UPDATE stores SET settings=? WHERE slug=?').run(JSON.stringify(data), slug)
}
