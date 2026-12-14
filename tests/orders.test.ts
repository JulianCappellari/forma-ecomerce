import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { once } from 'node:events'
import { createApp } from '../server/app.ts'

const db = new DatabaseSync(':memory:')
const server = createApp(db)
let url: string
before(async () => {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Puerto no disponible')
  url = 'http://127.0.0.1:' + address.port + '/api/store/forma/orders'
})
after(() => {
  server.close()
  db.close()
})
const sample = () => ({
  key: randomUUID(),
  lines: [{ id: 'ambar', qty: 1 }],
  total: 167000,
  delivery: 'shipping',
  payment: 'transfer',
  accept: true,
  customer: {
    name: 'Persona de Prueba',
    email: 'compra@example.com',
    phone: '11 0000 0000',
    street: 'Calle Falsa 123',
    city: 'Ciudad de Buenos Aires',
    zip: '1414',
    notes: '',
  },
})
const send = (data: unknown, headers: Record<string, string> = {}) =>
  fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(data),
  })
function count() {
  return db.prepare('SELECT count(*) AS n FROM orders').get()!.n
}

test('Reintentos concurrentes generan una sola fila y la misma referencia', async () => {
  const data = sample()
  const results = await Promise.all(Array.from({ length: 8 }, () => send(data)))
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 200, 200, 200, 200, 200, 200, 201])
  const bodies = await Promise.all(results.map((r) => r.json()))
  assert.equal(new Set(bodies.map((b) => b.ref)).size, 1)
  assert.equal(count(), 1)
  assert.equal((await send({ ...data, delivery: 'pickup', total: 149000 })).status, 409)
  assert.equal(count(), 1)
  const row = db.prepare('SELECT snapshot FROM orders').get()!
  assert.deepEqual(JSON.parse(String(row.snapshot)), {
    items: [{ id: 'ambar', qty: 1, price: 149000 }],
    delivery: 'shipping',
    coupon: '',
    subtotal: 149000,
    shipping: 18000,
    discount: 0,
    total: 167000,
  })
})
test('Retiro y umbral de envío', async () => {
  for (const [qty, delivery, total] of [
    [1, 'pickup', 149000],
    [2, 'shipping', 316000],
    [3, 'shipping', 447000],
  ]) {
    const res = await send({ ...sample(), delivery, total, lines: [{ id: 'ambar', qty }] })
    assert.equal(res.status, 201)
    assert.equal((await res.json()).total, total)
  }
})
test('Rechaza importes, datos, estados y cantidades inválidas sin escribir', async () => {
  const n = count()
  for (const qty of [0, -1, 10, 1.5, null, '1', true, 1e30]) {
    assert.equal((await send({ ...sample(), lines: [{ id: 'ambar', qty }] })).status, 400)
  }
  const data = sample()
  for (const change of [
    { key: 1 },
    { lines: null },
    { lines: [] },
    { lines: [{ id: 'desconocido', qty: 1 }] },
    { lines: [...data.lines, ...data.lines] },
    { lines: [{ id: 'ambar', qty: 1, price: 0 }] },
    { state: 'paid' },
    { delivery: 'free' },
    { email: 'demo@example.com' },
    { accept: false },
    { customer: undefined },
    { customer: { ...data.customer, email: 'sin-arroba' } },
    { customer: { ...data.customer, zip: '12' } },
    { payment: 'cash' },
    { payment: 'mercadopago' },
  ]) {
    assert.equal((await send({ ...data, ...change })).status, 400)
  }
  assert.equal((await send({ ...data, total: 1 })).status, 409)
  assert.equal((await send(data, { Origin: 'https://example.org' })).status, 403)
  assert.equal((await send(data, { 'Content-Type': 'text/plain' })).status, 415)
  assert.equal((await send('a'.repeat(5000))).status, 413)
  assert.equal(count(), n)
})
test('No existe lectura ni modificación de pedidos públicos', async () => {
  for (const method of ['GET', 'PATCH', 'DELETE'])
    assert.equal((await fetch(url, { method })).status, 405)
  assert.equal((await fetch(new URL('/api/store/forma/admin', url))).status, 401)
  for (const path of [url + '/1', new URL('/.data/forma.sqlite', url), new URL('/server/app.ts', url)])
    assert.equal((await fetch(path)).status, 404)
})
test('Un fallo de escritura no deja comprobante ni fila y permite reintentar', async () => {
  const n = count()
  const data = sample()
  db.exec("CREATE TRIGGER stop BEFORE INSERT ON orders BEGIN SELECT RAISE(ABORT,'test'); END")
  const response = await send(data)
  assert.equal(response.status, 500)
  assert.deepEqual(await response.json(), {})
  assert.equal(count(), n)
  db.exec('DROP TRIGGER stop')
  assert.equal((await send(data)).status, 201)
})
