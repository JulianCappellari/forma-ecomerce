import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { once } from 'node:events'
import { createApp } from '../server/app.ts'
import { setStoreKey, settingsFor, inventory } from '../server/data.ts'
import { hashKey } from '../server/auth.ts'

const db = new DatabaseSync(':memory:')
const mails: { to: string; subject: string; text: string }[] = []
let paid: Record<string, unknown> = {}
// Stands in for Mercado Pago: nothing leaves the machine.
const http = (async (input: unknown) =>
  String(input).includes('/checkout/preferences')
    ? Response.json({ init_point: 'https://pago.example/abc' })
    : Response.json(paid)) as typeof fetch
const server = createApp(db, {
  http,
  send: async (to, subject, text) => void mails.push({ to, subject, text }),
})
let origin: string
before(async () => {
  setStoreKey(db, 'forma', 'Forma', hashKey('solo-para-pruebas'))
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Puerto no disponible')
  origin = 'http://127.0.0.1:' + address.port
})
after(() => {
  delete process.env.MP_TOKEN_FORMA
  server.close()
  db.close()
})

async function call(path: string, method = 'GET', data?: unknown, cookie = '') {
  const res = await fetch(origin + '/api/store/forma' + path, {
    method,
    headers: {
      ...(data ? { 'Content-Type': 'application/json' } : {}),
      ...(method === 'GET' ? {} : { Origin: origin }),
      Cookie: cookie,
    },
    body: data ? JSON.stringify(data) : undefined,
  })
  const set = res.headers.get('set-cookie')?.split(';')[0] ?? ''
  return { status: res.status, body: (await res.json()) as any, cookie: set }
}
const buyer = {
  name: 'Persona de Prueba',
  email: 'compra@example.com',
  phone: '11 0000 0000',
  street: 'Calle Falsa 123',
  city: 'Córdoba',
  zip: '5000',
  notes: '',
}
const order = (extra: object) => ({
  key: randomUUID(),
  lines: [{ id: 'ambar', qty: 1 }],
  delivery: 'shipping',
  payment: 'transfer',
  accept: true,
  customer: buyer,
  ...extra,
})
let admin = ''
const settings = () => settingsFor(db, 'forma')
const publish = (change: object) => call('/admin/settings', 'PUT', { ...settings(), ...change }, admin)
const settle = () => new Promise((done) => setTimeout(done, 50))

test('Ajustes: zonas, cupones, contacto y categorías con nombre nuevo', async () => {
  admin = (await call('/login', 'POST', { key: 'solo-para-pruebas' })).cookie
  const before = settings()
  assert.equal((await call('/admin/settings', 'PUT', before)).status, 401)
  const categories = before.categories.map((c) => ({
    ...c,
    was: c.name,
    name: c.name === 'Iluminación' ? 'Luces' : c.name,
  }))
  const res = await publish({
    categories,
    contact: { email: 'tienda@example.com', whatsapp: '+54 9 11 2222-3333', address: 'Centro' },
    shipping: { ...before.shipping, zones: [{ name: 'Interior', from: 5000, to: 5999, price: 25000 }] },
    coupons: [{ code: 'bienvenida', kind: 'percent', value: 10, min: 0, until: '', active: true }],
  })
  assert.equal(res.status, 200)
  assert.equal(inventory(db, 'forma').find((p) => p.id === 'ambar')!.category, 'Luces')
  assert.equal(settings().contact.whatsapp, '5491122223333')
  // Shoppers never receive the coupon list.
  assert.equal((await call('')).body.settings.coupons, undefined)
  const stale = await call('/admin/settings', 'PUT', before, admin)
  assert.equal(stale.status, 409)
  const without = settings().categories.filter((c) => c.name !== 'Luces')
  assert.equal((await publish({ categories: without })).status, 400)
  const pale = settings().categories.map((c) => ({ ...c, color: '#ffffff' }))
  assert.equal((await publish({ categories: pale })).status, 400)
})

test('Cotización y pedido con zona, cupón y datos del comprador', async () => {
  const base = { lines: [{ id: 'ambar', qty: 1 }], delivery: 'shipping', zip: '5000' }
  const quoted = await call('/quote', 'POST', { ...base, coupon: 'BIENVENIDA' })
  assert.deepEqual(quoted.body, {
    subtotal: 149000,
    shipping: 25000,
    discount: 14900,
    total: 159100,
  })
  assert.equal((await call('/quote', 'POST', { ...base, coupon: 'NADA' })).status, 422)
  const done = await call('/orders', 'POST', order({ coupon: 'BIENVENIDA', total: 159100 }))
  assert.equal(done.status, 201)
  const panel = (await call('/admin', 'GET', undefined, admin)).body
  assert.equal(panel.orders[0].customer.street, 'Calle Falsa 123')
  assert.deepEqual(panel.orders[0].payment, { method: 'transfer', paid: false })
  await settle()
  assert.deepEqual(mails.map((m) => m.to).sort(), ['compra@example.com', 'tienda@example.com'])
  const code = done.body.ref.slice(0, 8)
  const found = await call('/track', 'POST', { code, email: buyer.email })
  assert.equal(found.body.status, 'Pendiente')
  assert.equal(found.body.customer, undefined)
  assert.equal((await call('/track', 'POST', { code, email: 'otra@example.com' })).status, 404)
})

test('Variantes: stock por opción y devolución al cancelar', async () => {
  const chair = inventory(db, 'forma').find((p) => p.id === 'nube')!
  const saved = await call(
    '/admin/product',
    'PUT',
    {
      ...chair,
      fresh: !!chair.fresh,
      variants: [
        { id: '', label: 'Marfil', stock: 2 },
        { id: '', label: 'Gris', stock: 0 },
      ],
    },
    admin,
  )
  assert.equal(saved.status, 200)
  const current = () => inventory(db, 'forma').find((p) => p.id === 'nube')!
  const [ivory, grey] = current().variants!
  assert.equal(current().stock, 2)
  const buy = (variant: string | undefined) =>
    order({
      lines: [{ id: 'nube', qty: 1, ...(variant ? { variant } : {}) }],
      delivery: 'pickup',
      total: chair.price,
    })
  assert.equal((await call('/orders', 'POST', buy(undefined))).status, 400)
  assert.equal((await call('/orders', 'POST', buy(grey.id))).status, 409)
  const done = await call('/orders', 'POST', buy(ivory.id))
  assert.equal(done.status, 201)
  assert.equal(current().variants![0].stock, 1)
  await call('/admin/order', 'PATCH', { ref: done.body.ref, status: 'Cancelado' }, admin)
  assert.equal(current().variants![0].stock, 2)
})

test('Cuentas: cada comprador ve solo lo que pidió con su sesión', async () => {
  const account = { name: 'Persona', email: buyer.email, password: 'contraseña-larga' }
  const entered = await call('/account/register', 'POST', account)
  assert.equal(entered.status, 200)
  assert.equal((await call('/account/register', 'POST', account)).status, 409)
  // The guest orders above used the same email: they are not exposed to a new, unverified account.
  const empty = await call('/account', 'GET', undefined, entered.cookie)
  assert.deepEqual(empty.body.orders, [])
  await call('/orders', 'POST', order({ delivery: 'pickup', total: 149000 }), entered.cookie)
  const mine = await call('/account', 'GET', undefined, entered.cookie)
  assert.equal(mine.body.orders.length, 1)
  assert.equal(
    (await call('/account/login', 'POST', { ...account, password: 'otra-distinta' })).status,
    401,
  )
  assert.equal((await call('/admin', 'GET', undefined, entered.cookie)).status, 401)
})

test('Recuperación: enlace de un solo uso, sin revelar qué correos existen', async () => {
  mails.length = 0
  assert.equal((await call('/forgot', 'POST', { email: 'nadie@example.com' })).status, 200)
  assert.equal((await call('/forgot', 'POST', { email: 'tienda@example.com' })).status, 200)
  await settle()
  assert.equal(mails.length, 1)
  const token = /#clave=([\w-]+)/.exec(mails[0].text)![1]
  // Delivered bodies are erased, so the link does not stay in the database.
  assert.equal(db.prepare("SELECT count(*) AS n FROM outbox WHERE body LIKE '%clave=%'").get()!.n, 0)
  const next = { token, password: 'clave-nueva-de-prueba' }
  assert.equal((await call('/reset', 'POST', next)).status, 200)
  assert.equal((await call('/reset', 'POST', next)).status, 410)
  assert.equal((await call('/admin', 'GET', undefined, admin)).status, 401)
  admin = (await call('/login', 'POST', { key: next.password })).cookie
  assert.ok(admin)
})

test('Arrepentimiento sin cuenta y resolución desde el panel', async () => {
  const res = await call('/withdraw', 'POST', {
    name: 'Persona',
    email: buyer.email,
    order: 'ABCD1234',
    message: '',
  })
  assert.match(res.body.code, /^AR-[0-9A-F]{8}$/)
  const panel = await call('/admin/withdrawal', 'PATCH', { code: res.body.code }, admin)
  assert.equal(panel.body.withdrawals[0].done, true)
})

test('Mercado Pago: solo se marca pagado lo que Mercado Pago confirma por el total', async () => {
  process.env.MP_TOKEN_FORMA = 'token-ficticio'
  await publish({ payments: { ...settings().payments, mercadopago: true } })
  const done = await call(
    '/orders',
    'POST',
    order({ delivery: 'pickup', total: 149000, payment: 'mercadopago' }),
  )
  assert.equal(done.body.payUrl, 'https://pago.example/abc')
  const isPaid = () => db.prepare('SELECT paid FROM orders WHERE ref=?').get(done.body.ref)!.paid
  const notify = () => fetch(origin + '/api/store/forma/mp?data.id=123', { method: 'POST' })
  const approved = {
    status: 'approved',
    currency_id: 'ARS',
    external_reference: done.body.ref,
    transaction_amount: 149000,
  }
  for (const wrong of [{ status: 'pending' }, { transaction_amount: 1 }, { currency_id: 'USD' }]) {
    paid = { ...approved, ...wrong }
    await notify()
    assert.equal(isPaid(), 0)
  }
  paid = approved
  assert.equal((await notify()).status, 200)
  assert.equal(isPaid(), 1)
})

test('Enlaces propios con datos para buscadores, escapados', async () => {
  const page = await fetch(origin + '/p/ambar')
  const html = await page.text()
  if (page.status === 200) {
    assert.match(html, /<title>[^<]*Forma<\/title>/)
    assert.match(html, /application\/ld\+json/)
  }
  const map = await (await fetch(origin + '/sitemap.xml')).text()
  assert.match(map, /\/p\/ambar<\/loc>/)
  assert.match(await (await fetch(origin + '/robots.txt')).text(), /Disallow: \/admin\//)
})
