import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { once } from 'node:events'
import { createApp } from '../server/app.ts'
import { setStoreKey, settingsFor, inventory, brandFor } from '../server/data.ts'
import { expireOrders, ordersOf } from '../server/orders.ts'
import { hashKey } from '../server/auth.ts'
import { readRows } from '../src/csv.ts'

const db = new DatabaseSync(':memory:')
const server = createApp(db)
let origin: string
before(async () => {
  setStoreKey(db, 'forma', 'Forma', hashKey('solo-para-pruebas'))
  setStoreKey(db, 'nueva', 'Nueva', hashKey('solo-para-pruebas'), false)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Puerto no disponible')
  origin = 'http://127.0.0.1:' + address.port
})
after(() => {
  server.close()
  db.close()
})

async function call(slug: string, path: string, method = 'GET', data?: unknown, cookie = '') {
  const res = await fetch(origin + '/api/store/' + slug + path, {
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
const login = async (slug: string) =>
  (await call(slug, '/login', 'POST', { key: 'solo-para-pruebas' })).cookie
const stock = (id: string) => inventory(db, 'forma').find((p) => p.id === id)!.stock
const buy = (payment: string) =>
  call('forma', '/orders', 'POST', {
    key: randomUUID(),
    lines: [{ id: 'ambar', qty: 2 }],
    delivery: 'pickup',
    payment,
    accept: true,
    total: 298000,
    customer: { name: 'Persona', email: 'compra@example.com', phone: '11 0000 0000' },
  })

test('Un pedido sin pagar vence, devuelve el stock y respeta los que no deben vencer', async () => {
  const start = stock('ambar')
  const transfer = await buy('transfer')
  const cash = await buy('cash')
  const paid = await buy('transfer')
  assert.equal(transfer.status, 201)
  db.prepare('UPDATE orders SET paid=1 WHERE ref=?').run(paid.body.ref)
  assert.equal(expireOrders(db, 'forma'), 0)
  const later = new Date(Date.now() + 73 * 3600_000)
  assert.equal(expireOrders(db, 'forma', later), 1)
  assert.equal(expireOrders(db, 'forma', later), 0)
  assert.equal(stock('ambar'), start - 4)
  const status = Object.fromEntries(ordersOf(db, 'forma').map((o) => [o.ref, o.status]))
  assert.equal(status[transfer.body.ref], 'Cancelado')
  assert.equal(status[cash.body.ref], 'Pendiente')
  assert.equal(status[paid.body.ref], 'Pendiente')
})

test('Una tienda nueva nace vacía y sin textos de la muestra', async () => {
  assert.equal(inventory(db, 'nueva').length, 0)
  assert.equal(brandFor(db, 'nueva').about, 'Contá acá quiénes son y qué venden.')
  assert.deepEqual(
    settingsFor(db, 'nueva').categories.map((c) => c.name),
    ['Productos'],
  )
  assert.equal(settingsFor(db, 'nueva').contact.address, '')
})

test('La planilla crea, actualiza y rechaza entera si una fila falla', async () => {
  const cookie = await login('nueva')
  const rows = readRows(
    'nombre;categoria;precio;stock\r\n"Mesa; chica";Muebles;$ 125.000,00;4\nTaza;;9000;10\n',
  )
  assert.equal(rows[0].name, 'Mesa; chica')
  assert.equal(rows[0].price, 125000)
  const send = (list: unknown) => call('nueva', '/admin/import', 'POST', { rows: list }, cookie)
  assert.equal((await call('nueva', '/admin/import', 'POST', { rows })).status, 401)
  assert.equal((await send(rows)).status, 200)
  let items = inventory(db, 'nueva')
  assert.deepEqual(
    items.map((p) => [p.name, p.category, p.stock, p.active]),
    [
      ['Mesa; chica', 'Muebles', 4, false],
      ['Taza', 'Productos', 10, false],
    ],
  )
  assert.equal((await send(readRows('nombre,precio\nTaza,9500\n'))).status, 200)
  items = inventory(db, 'nueva')
  assert.equal(items.length, 2)
  assert.deepEqual([items[1].price, items[1].stock], [9500, 10])
  const failed = await send([...readRows('nombre,precio,categoria\nOtra,100,Jardín\n'), { name: '' }])
  assert.equal(failed.status, 400)
  assert.match(failed.body.error, /^Fila 3/)
  assert.equal(inventory(db, 'nueva').length, 2)
  assert.ok(!settingsFor(db, 'nueva').categories.some((c) => c.name === 'Jardín'))
  assert.throws(() => readRows('nombre,precio\nTaza,9.5\n'), /Fila 2/)
})

test('Borrar un producto exige sesión y versión, y el pedido conserva su nombre', async () => {
  const cookie = await login('forma')
  const item = inventory(db, 'forma').find((p) => p.id === 'ambar')!
  const remove = (version: number, who = cookie) =>
    call('forma', '/admin/product', 'DELETE', { id: 'ambar', version }, who)
  assert.equal((await remove(item.version, '')).status, 401)
  assert.equal((await remove(item.version - 1)).status, 409)
  assert.equal((await remove(item.version)).status, 200)
  assert.ok(!inventory(db, 'forma').some((p) => p.id === 'ambar'))
  const order = ordersOf(db, 'forma').find((o) => o.status === 'Pendiente')!
  assert.equal(order.items[0].name, 'Lámpara Ámbar')
  const cancel = { ref: order.ref, status: 'Cancelado' }
  assert.equal((await call('forma', '/admin/order', 'PATCH', cancel, cookie)).status, 200)
})
