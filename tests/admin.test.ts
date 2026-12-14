import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { once } from 'node:events'
import { createApp } from '../server/app.ts'
import { hashKey } from '../server/auth.ts'
import { setStoreKey } from '../server/data.ts'

const db = new DatabaseSync(':memory:')
const server = createApp(db)
let base: string
before(async () => {
  setStoreKey(db, 'forma', 'Forma', hashKey('clave-forma'))
  setStoreKey(db, 'otra', 'Otra', hashKey('clave-otra'))
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Puerto no disponible')
  base = 'http://127.0.0.1:' + address.port
})
after(() => {
  server.close()
  db.close()
})

function call(method: string, path: string, data?: unknown, cookie = '', origin = base) {
  const binary = data instanceof Uint8Array
  return fetch(base + path, {
    method,
    headers: {
      Origin: origin,
      Cookie: cookie,
      ...(data && !binary ? { 'Content-Type': 'application/json' } : {}),
    },
    body: data ? (binary ? (data as Uint8Array<ArrayBuffer>) : JSON.stringify(data)) : undefined,
  })
}
async function login(slug: string) {
  const res = await call('POST', `/api/store/${slug}/login`, { key: 'clave-' + slug })
  assert.equal(res.status, 200)
  const header = res.headers.get('set-cookie')!
  assert.match(header, /HttpOnly; SameSite=Strict/)
  return header.split(';')[0]
}
const admin = async (slug: string, cookie: string) =>
  (await call('GET', `/api/store/${slug}/admin`, undefined, cookie)).json()
const product = async (slug: string, id: string) =>
  (await (await call('GET', `/api/store/${slug}`)).json()).products.find(
    (p: { id: string }) => p.id === id,
  )

test('El panel exige la clave correcta y el mismo origen', async () => {
  assert.equal((await call('POST', '/api/store/forma/login', { key: 'clave-otra' })).status, 401)
  assert.equal(
    (await call('POST', '/api/store/forma/login', { key: 'clave-forma' }, '', 'https://example.org'))
      .status,
    403,
  )
  assert.equal((await call('GET', '/api/store/forma/admin')).status, 401)
  const cookie = await login('forma')
  assert.equal((await admin('forma', cookie)).products.length, 72)
})

test('Una tienda no puede leer ni modificar otra', async () => {
  const cookie = await login('otra')
  const forged = cookie.replace('sid_otra', 'sid_forma')
  assert.equal((await call('GET', '/api/store/forma/admin', undefined, forged)).status, 401)
  const mine = (await admin('otra', cookie)).products[0]
  assert.equal(
    (await call('PUT', '/api/store/otra/admin/product', { ...mine, price: 1000 }, cookie)).status,
    200,
  )
  assert.equal((await product('otra', mine.id)).price, 1000)
  assert.equal((await product('forma', mine.id)).price, mine.price)
})

test('Edición con versión vieja o datos inválidos no escribe', async () => {
  const cookie = await login('forma')
  const item = (await admin('forma', cookie)).products[1]
  const put = (change: object) =>
    call('PUT', '/api/store/forma/admin/product', { ...item, ...change }, cookie)
  for (const change of [
    { price: 0 },
    { stock: -1 },
    { name: ' ' },
    { image: 'https://example.org/a.png' },
    { category: 'X' },
  ])
    assert.equal((await put(change)).status, 400)
  assert.equal((await put({ stock: 5 })).status, 200)
  assert.equal((await put({ stock: 9 })).status, 409)
  assert.equal((await product('forma', item.id)).stock, 5)
  assert.equal((await put({ version: item.version + 1, active: false })).status, 200)
  assert.equal(await product('forma', item.id), undefined)
})

test('El stock se descuenta una vez, no sobrevende y vuelve al cancelar', async () => {
  const cookie = await login('forma')
  const item = (await admin('forma', cookie)).products.find((p: { id: string }) => p.id === 'torno')
  await call('PUT', '/api/store/forma/admin/product', { ...item, stock: 2 }, cookie)
  const order = (qty: number) => ({
    key: randomUUID(),
    delivery: 'pickup',
    payment: 'cash',
    accept: true,
    customer: { name: 'Persona', email: 'compra@example.com', phone: '11 0000 0000' },
    total: 238000 * qty,
    lines: [{ id: 'torno', qty }],
  })
  const first = order(2)
  const results = await Promise.all([1, 2, 3].map(() => call('POST', '/api/store/forma/orders', first)))
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 200, 201])
  assert.equal((await product('forma', 'torno')).stock, 0)
  assert.equal((await call('POST', '/api/store/forma/orders', order(1))).status, 409)

  const ref = (await results[0].json()).ref
  const patch = (status: string) =>
    call('PATCH', '/api/store/forma/admin/order', { ref, status }, cookie)
  assert.equal((await patch('Entregado')).status, 409)
  assert.equal((await patch('Cancelado')).status, 200)
  assert.equal((await patch('Cancelado')).status, 409)
  assert.equal((await product('forma', 'torno')).stock, 2)
})

test('La identidad se guarda por tienda y rechaza acentos sin contraste', async () => {
  const cookie = await login('otra')
  const { brand } = await admin('otra', cookie)
  const put = (change: object) =>
    call('PUT', '/api/store/otra/admin/brand', { ...brand, ...change }, cookie)
  assert.equal((await put({ accent: '#ffee00' })).status, 400)
  assert.equal((await put({ name: 'Casa Sur', accent: '#304a3a' })).status, 200)
  assert.equal((await (await call('GET', '/api/store/otra')).json()).brand.name, 'Casa Sur')
  assert.equal((await (await call('GET', '/api/store/forma')).json()).brand.name, 'Forma')
})

test('Las fotos se validan por contenido y no se comparten entre tiendas', async () => {
  const forma = await login('forma')
  const otra = await login('otra')
  const upload = (data: Uint8Array, cookie = forma) =>
    call('POST', '/api/store/forma/admin/photo', data, cookie)
  assert.equal((await upload(Buffer.from('<svg onload=alert(1)></svg>'))).status, 415)
  assert.equal((await upload(Buffer.alloc(2 * 1024 * 1024 + 1))).status, 413)
  assert.equal(
    (await upload(Buffer.from('x'.repeat(20)), otra.replace('sid_otra', 'sid_forma'))).status,
    401,
  )
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')
  const { image } = await (await upload(png)).json()
  assert.equal((await call('GET', image)).headers.get('content-type'), 'image/png')
  const theirs = (await admin('otra', otra)).products[2]
  assert.equal(
    (await call('PUT', '/api/store/otra/admin/product', { ...theirs, image }, otra)).status,
    400,
  )
})

test('Cerrar sesión invalida la cookie', async () => {
  const cookie = await login('forma')
  assert.equal((await call('POST', '/api/store/forma/logout', undefined, cookie)).status, 200)
  assert.equal((await call('GET', '/api/store/forma/admin', undefined, cookie)).status, 401)
})

test('Las consultas requieren consentimiento y campos válidos', async () => {
  const lead = {
    name: 'Alex Demo',
    contact: 'alex@example.com',
    business: 'Demo Deco',
    message: '',
    consent: true,
  }
  assert.equal((await call('POST', '/api/lead', { ...lead, consent: false })).status, 400)
  assert.equal((await call('POST', '/api/lead', { ...lead, extra: 1 })).status, 400)
  assert.equal((await call('POST', '/api/lead', lead, '', 'https://example.org')).status, 403)
  assert.equal((await call('POST', '/api/lead', lead)).status, 201)
  assert.equal(db.prepare('SELECT count(*) AS n FROM leads').get()!.n, 1)
})

test('El acceso se bloquea tras repetidos intentos', async () => {
  let status = 0
  for (let i = 0; i < 12 && status !== 429; i++)
    status = (await call('POST', '/api/store/otra/login', { key: 'mala' })).status
  assert.equal(status, 429)
})
test('Primera clave de Forma solo en local, una vez y con origen propio', async () => {
  assert.equal((await call('POST', '/api/store/forma/setup', {})).status, 404)
  for (const published of [true, false]) {
    const sandbox = new DatabaseSync(':memory:')
    const app = createApp(sandbox, {
      localSetup: true,
      publicUrl: published ? 'https://ejemplo.test' : undefined,
    })
    app.listen(0, '127.0.0.1')
    await once(app, 'listening')
    try {
      const addr = app.address()
      if (!addr || typeof addr === 'string') throw new Error('Sin puerto')
      const site = 'http://127.0.0.1:' + addr.port
      const init = (key: string, slug = 'forma', origin = site) =>
        fetch(site + '/api/store/' + slug + '/setup', {
          method: 'POST',
          headers: { Origin: origin, 'Content-Type': 'application/json' },
          body: JSON.stringify({ key }),
        })
      const access = crypto.randomUUID()
      if (published) {
        assert.equal((await init(access)).status, 404)
        continue
      }
      const panel = site + '/api/store/forma/admin'
      assert.deepEqual(await (await fetch(panel)).json(), { setup: true })
      assert.equal((await init(access, 'otra')).status, 404)
      assert.equal((await init(access, 'forma', 'https://ejemplo.test')).status, 403)
      assert.equal((await init('corta')).status, 400)
      const results = await Promise.all([init(access), init(crypto.randomUUID())])
      assert.deepEqual(results.map((r) => r.status).sort(), [201, 409])
      const cookie = results
        .find((r) => r.status === 201)!
        .headers.get('set-cookie')!
        .split(';')[0]
      assert.equal((await fetch(panel)).status, 401)
      assert.equal((await (await fetch(panel, { headers: { cookie } })).json()).products.length, 72)
    } finally {
      app.close()
      sandbox.close()
    }
  }
})
