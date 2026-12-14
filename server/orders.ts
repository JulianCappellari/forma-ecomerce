import type { DatabaseSync } from 'node:sqlite'
import { randomBytes, randomUUID } from 'node:crypto'
import {
  money,
  nextStages,
  payMethods,
  stockOf,
  totals,
  validLines,
  type Customer,
  type Delivery,
  type Line,
  type Order,
  type PayMethod,
  type Product,
  type Settings,
  type Stage,
  type Withdrawal,
} from '../src/catalog.ts'
import { check, inventory, settingsFor, textField } from './data.ts'
import { email } from './accounts.ts'
import { queue } from './mail.ts'

const short = (ref: string) => ref.slice(0, 8).toUpperCase()

function couponValue(settings: Settings, code: unknown, subtotal: number) {
  if (code === undefined || code === '') return { discount: 0, code: '' }
  check(typeof code === 'string' && code.length <= 20, 'Cupón inválido.')
  const found = settings.coupons.find((c) => c.code === code.trim().toUpperCase())
  // Today in Argentina, so a coupon lasts until the end of its final local day.
  const today = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10)
  check(found?.active && (!found.until || found.until >= today), 'El cupón no está vigente.', 422)
  check(subtotal >= found.min, `El cupón requiere una compra desde ${money(found.min)}.`, 422)
  const raw = found.kind === 'percent' ? Math.round((subtotal * found.value) / 100) : found.value
  return { discount: Math.min(raw, subtotal), code: found.code }
}

function priced(db: DatabaseSync, slug: string, payload: Record<string, unknown>) {
  const items = new Map(inventory(db, slug).map((p) => [p.id, p]))
  const { lines, delivery, coupon, zip } = payload
  check(validLines(lines, items) && lines.length && (delivery === 'pickup' || delivery === 'shipping'))
  const settings = settingsFor(db, slug)
  check(
    delivery === 'pickup' ? settings.shipping.pickup : settings.shipping.delivery,
    'Esa forma de entrega no está disponible.',
  )
  check(zip === undefined || (typeof zip === 'string' && /^\d{0,4}$/.test(zip)))
  const lookup = (id: string) => items.get(id)!
  const base = totals(lines, delivery, lookup, settings.shipping, zip)
  const applied = couponValue(settings, coupon, base.subtotal)
  const quoted = totals(lines, delivery, lookup, settings.shipping, zip, applied.discount)
  return { items, lines, delivery: delivery as Delivery, settings, quote: quoted, coupon: applied.code }
}

export const quote = (db: DatabaseSync, slug: string, payload: Record<string, unknown>) =>
  priced(db, slug, payload).quote

function readCustomer(v: unknown, delivery: Delivery): Customer {
  check(v && typeof v === 'object', 'Completá tus datos.')
  const c = v as Record<string, unknown>
  const field = (key: string, min: number, max: number) => {
    const value = c[key] ?? ''
    textField(value, min, max)
    return value.trim()
  }
  const home = delivery === 'shipping'
  const zip = field('zip', home ? 4 : 0, 4)
  check(!zip || /^\d{4}$/.test(zip), 'Revisá el código postal.')
  return {
    name: field('name', 2, 70),
    email: email(c.email),
    phone: field('phone', 6, 30),
    street: field('street', home ? 4 : 0, 120),
    city: field('city', home ? 2 : 0, 100),
    zip,
    notes: field('notes', 0, 300),
  }
}

/** Moves stock of one product or variant; returns false when there is not enough. */
function move(db: DatabaseSync, slug: string, id: string, variant: string | undefined, delta: number) {
  const row = db.prepare('SELECT data,stock FROM products WHERE store=? AND id=?').get(slug, id)
  if (!row || Number(row.stock) + delta < 0) return false
  const data = JSON.parse(String(row.data))
  if (data.variants?.length) {
    const found = data.variants.find((v: { id: string }) => v.id === variant)
    if (!found || found.stock + delta < 0) return false
    found.stock += delta
  }
  db.prepare('UPDATE products SET data=?,stock=stock+?,version=version+1 WHERE store=? AND id=?').run(
    JSON.stringify(data),
    delta,
    slug,
    id,
  )
  return true
}

const sameLines = (a: Line[], b: Line[]) =>
  a.length === b.length &&
  a.every((l, i) => l.id === b[i].id && l.qty === b[i].qty && l.variant === b[i].variant)

export function place(
  db: DatabaseSync,
  slug: string,
  payload: Record<string, unknown>,
  account: string | null = null,
) {
  const allowed = ['key', 'lines', 'delivery', 'total', 'customer', 'payment', 'coupon', 'accept']
  check(payload && Object.keys(payload).every((k) => allowed.includes(k)))
  const { key, total, payment, accept } = payload
  check(
    typeof key === 'string' &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(key),
  )
  check(accept === true, 'Aceptá los términos para continuar.')
  check(payload.delivery === 'pickup' || payload.delivery === 'shipping')
  const customer = readCustomer(payload.customer, payload.delivery)
  const attempt = slug === 'forma' ? key : slug + ':' + key
  const previous = db
    .prepare('SELECT ref,snapshot,customer FROM orders WHERE attempt=? AND store=?')
    .get(attempt, slug)
  if (previous) {
    const snap = JSON.parse(String(previous.snapshot))
    check(
      snap.delivery === payload.delivery &&
        snap.total === total &&
        Array.isArray(payload.lines) &&
        sameLines(snap.items, payload.lines as Line[]) &&
        JSON.parse(String(previous.customer ?? 'null'))?.email === customer.email,
      'El pedido ya fue registrado con otros datos.',
      409,
    )
    const { subtotal, shipping, discount } = snap
    const data = { ref: String(previous.ref), subtotal, shipping, discount, total: snap.total }
    return { code: 200, data }
  }
  const order = priced(db, slug, { ...payload, zip: customer.zip })
  const method = payment as PayMethod
  check(
    Object.hasOwn(payMethods, method) &&
      order.settings.payments[method] &&
      (method !== 'cash' || order.delivery === 'pickup'),
    'Ese medio de pago no está disponible.',
  )
  check(order.quote.total === total, 'Los precios cambiaron. Recargá la tienda y revisá tu bolsa.', 409)
  const gone = 'Cambió la disponibilidad de una pieza. Recargá la página y revisá la bolsa.'
  const items = order.lines.map(({ id, qty, variant }) => {
    const p = order.items.get(id) as Product
    check(p.active && stockOf(p, variant) >= qty && move(db, slug, id, variant, -qty), gone, 409)
    const option = p.variants?.find((v) => v.id === variant)?.label
    return { id, qty, price: p.price, ...(variant ? { variant, option } : {}) }
  })
  const ref = randomUUID()
  const names = Object.fromEntries(order.lines.map((l) => [l.id, order.items.get(l.id)!.name]))
  // Unpaid transfers and online payments reserve stock only for a while. Cash is paid at pickup.
  const hold = method === 'cash' ? 0 : order.settings.payments.holdHours
  const holdUntil = hold ? new Date(Date.now() + hold * 3600_000).toISOString() : ''
  const snapshot = { items, delivery: order.delivery, coupon: order.coupon, ...order.quote }
  db.prepare(
    'INSERT INTO orders(attempt,ref,snapshot,store,names,tracked,customer,method,account,hold_until) VALUES(?,?,?,?,?,1,?,?,?,?)',
  ).run(
    attempt,
    ref,
    JSON.stringify(snapshot),
    slug,
    JSON.stringify(names),
    JSON.stringify(customer),
    method,
    account,
    holdUntil,
  )
  const detail = items
    .map((i) => {
      const option = i.option ? ` (${i.option})` : ''
      return `${i.qty} × ${names[i.id]}${option} — ${money(i.price * i.qty)}`
    })
    .join('\n')
  const how =
    (method === 'transfer' ? '\n\n' + order.settings.payments.transferDetails : '') +
    (hold ? `\n\nReservamos tus piezas durante ${hold} horas. Sin el pago, el pedido se cancela.` : '')
  queue(
    db,
    slug,
    customer.email,
    `Recibimos tu pedido ${short(ref)}`,
    `Hola ${customer.name}:\n\n${detail}\n\nTotal: ${money(order.quote.total)}\nPago: ${payMethods[method]}${how}\n\nPodés seguirlo con el código ${short(ref)} y tu correo.`,
  )
  queue(
    db,
    slug,
    order.settings.contact.email,
    `Venta nueva ${short(ref)} · ${money(order.quote.total)}`,
    `${detail}\n\nCliente: ${customer.name}, ${customer.email}, ${customer.phone}`,
  )
  return { code: 201, data: { ref, ...order.quote } }
}

export function ordersOf(db: DatabaseSync, slug: string, account?: string): Order[] {
  const items = new Map(inventory(db, slug).map((p) => [p.id, p.name]))
  const sql = 'SELECT * FROM orders WHERE store=?' + (account ? ' AND account=?' : '')
  return db
    .prepare(sql + ' ORDER BY created_at DESC,rowid DESC')
    .all(...(account ? [slug, account] : [slug]))
    .map((row) => {
      const snap = JSON.parse(String(row.snapshot)),
        names = JSON.parse(String(row.names))
      return {
        ...snap,
        discount: snap.discount ?? 0,
        ref: String(row.ref),
        status: row.status as Stage,
        tracked: !!row.tracked,
        created: String(row.created_at).replace(' ', 'T') + 'Z',
        customer: row.customer ? JSON.parse(String(row.customer)) : undefined,
        payment: row.method ? { method: row.method as PayMethod, paid: !!row.paid } : undefined,
        items: snap.items.map((l: Line) => ({ ...l, name: names[l.id] ?? items.get(l.id) ?? l.id })),
      }
    })
}

/** Public tracking: needs both the order code and the email used to buy. */
export function track(db: DatabaseSync, slug: string, v: Record<string, unknown>) {
  const address = email(v.email)
  check(
    typeof v.code === 'string' && /^[0-9a-f]{8}$/i.test(v.code.trim()),
    'El código tiene 8 caracteres.',
  )
  const code = v.code.trim().toLowerCase()
  const found = ordersOf(db, slug).find((o) => o.ref.startsWith(code) && o.customer?.email === address)
  check(found, 'No encontramos un pedido con esos datos.', 404)
  const { ref, status, created, delivery, items, total, payment } = found
  return { ref, status, created, delivery, items, total, payment }
}

export function advance(db: DatabaseSync, slug: string, ref: string, status: Stage) {
  check(typeof ref === 'string')
  const row = db.prepare('SELECT * FROM orders WHERE store=? AND ref=?').get(slug, ref)
  check(row, 'Pedido inexistente.', 404)
  const snapshot = JSON.parse(String(row.snapshot))
  check(
    nextStages(row.status as Stage, snapshot.delivery).includes(status),
    'El estado del pedido cambió. Actualizá el panel.',
    409,
  )
  // A piece or option deleted since the sale has nowhere to return to: cancelling still works.
  if (status === 'Cancelado' && row.tracked)
    for (const l of snapshot.items) move(db, slug, l.id, l.variant, l.qty)
  db.prepare('UPDATE orders SET status=? WHERE store=? AND ref=?').run(status, slug, ref)
  if (row.customer) {
    const customer = JSON.parse(String(row.customer)) as Customer
    queue(
      db,
      slug,
      customer.email,
      `Tu pedido ${short(ref)}: ${status}`,
      `Hola ${customer.name}:\n\nTu pedido pasó a «${status}».`,
    )
  }
}

/** Cancels unpaid orders whose reservation ran out and returns their stock. Call inside a transaction. */
export function expireOrders(db: DatabaseSync, slug?: string, now = new Date()) {
  const due = db
    .prepare(
      `SELECT store,ref FROM orders WHERE status='Pendiente' AND paid=0
 AND hold_until<>'' AND hold_until < ?` + (slug ? ' AND store=?' : ''),
    )
    .all(...(slug ? [now.toISOString(), slug] : [now.toISOString()]))
  for (const row of due) advance(db, String(row.store), String(row.ref), 'Cancelado')
  return due.length
}

export function markPaid(db: DatabaseSync, slug: string, ref: string, paid: boolean) {
  check(typeof ref === 'string' && typeof paid === 'boolean')
  const done = db.prepare('UPDATE orders SET paid=? WHERE store=? AND ref=?').run(+paid, slug, ref)
  check(done.changes, 'Pedido inexistente.', 404)
}

/** Right of withdrawal (Argentina): no account needed, and the shopper gets a code at once. */
export function withdraw(db: DatabaseSync, slug: string, v: Record<string, unknown>) {
  const address = email(v.email)
  textField(v.name, 2, 70)
  textField(v.order, 4, 40)
  textField(v.message ?? '', 0, 600)
  const count = db.prepare('SELECT count(*) AS n FROM withdrawals WHERE store=?').get(slug)!.n
  check(Number(count) < 2000, 'No podemos recibir más solicitudes por este medio.', 429)
  const code = 'AR-' + randomBytes(4).toString('hex').toUpperCase()
  const data = {
    name: v.name.trim(),
    email: address,
    order: v.order.trim(),
    message: String(v.message ?? '').trim(),
  }
  db.prepare('INSERT INTO withdrawals(code,store,data) VALUES(?,?,?)').run(
    code,
    slug,
    JSON.stringify(data),
  )
  queue(
    db,
    slug,
    address,
    `Solicitud de arrepentimiento ${code}`,
    `Recibimos tu solicitud sobre el pedido ${data.order}. Tu código es ${code}.`,
  )
  queue(
    db,
    slug,
    settingsFor(db, slug).contact.email,
    `Arrepentimiento ${code}`,
    `${data.name} <${address}>, pedido ${data.order}.\n${data.message}`,
  )
  return { code }
}
export function withdrawals(db: DatabaseSync, slug: string): Withdrawal[] {
  return db
    .prepare('SELECT * FROM withdrawals WHERE store=? ORDER BY created_at DESC,rowid DESC')
    .all(slug)
    .map((row) => ({
      ...JSON.parse(String(row.data)),
      code: String(row.code),
      done: !!row.done,
      created: String(row.created_at).replace(' ', 'T') + 'Z',
    }))
}
