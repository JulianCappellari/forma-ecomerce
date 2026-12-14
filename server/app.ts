import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { type DatabaseSync } from 'node:sqlite'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { hashKey, limiter, sessions, verifyKey } from './auth.ts'
import {
  Problem,
  addLead,
  addPhoto,
  importProducts,
  removeProduct,
  brandFor,
  check,
  inventory,
  migrate,
  photo,
  readStore,
  secretFor,
  settingsFor,
  transaction,
  writeBrand,
  writeProduct,
} from './data.ts'
import {
  advance,
  expireOrders,
  markPaid,
  ordersOf,
  place,
  quote,
  track,
  withdraw,
  withdrawals,
} from './orders.ts'
import { email, issueToken, password, register, reset, signIn } from './accounts.ts'
import { writeSettings } from './settings.ts'
import { flush, queue, senderFromEnv, type Sender } from './mail.ts'
import { confirmPayment, mpToken, preference, type Fetch } from './payments.ts'
import { describe, sitemap, storePath } from './seo.ts'

const mime = new Map(
  Object.entries({
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.woff2': 'font/woff2',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
  }),
)
const pages =
  /^\/(?:|estudio|p\/[\w-]{1,40}|admin\/[a-z0-9-]{2,30}|t\/[a-z0-9-]{2,30}(?:\/p\/[\w-]{1,40})?)$/
const assets = /^\/(?:marca\.svg|sin-foto\.svg|(?:media|assets)\/[\w-]+(?:\/[\w-]+)*(?:\.[\w-]+)+)$/
const api = /^\/api\/store\/([a-z0-9-]{2,30})(\/[a-z]+(?:\/[a-z]+)?)?$/

export interface Options {
  localSetup?: boolean
  /** Public address when published, for example https://tienda.ejemplo.com */
  publicUrl?: string
  send?: Sender
  http?: Fetch
}

function json(res: ServerResponse, status: number, data: object = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(data))
}

async function raw(req: IncomingMessage, limit: number) {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    // Keep draining so the client can read the 413 instead of seeing a reset connection.
    if (size <= limit) chunks.push(chunk)
  }
  check(size <= limit, 'El archivo o los datos superan el tamaño permitido.', 413)
  return Buffer.concat(chunks)
}

async function body(req: IncomingMessage, limit = 4096): Promise<Record<string, any>> {
  check(req.headers['content-type'] === 'application/json', 'Formato no admitido.', 415)
  const data = await raw(req, limit)
  let value
  try {
    value = JSON.parse(data.toString())
  } catch {
    throw new Problem(400, 'Formato no admitido.')
  }
  check(value && typeof value === 'object' && !Array.isArray(value))
  return value
}

export function createApp(db: DatabaseSync, options: Options = {}) {
  migrate(db)
  const publicUrl = options.publicUrl ? new URL(options.publicUrl) : undefined
  const send = options.send ?? senderFromEnv()
  const http = options.http ?? fetch
  const admins = sessions()
  const shoppers = sessions()
  const orderLimit = limiter(100, 60_000)
  const quoteLimit = limiter(200, 60_000)
  const loginLimit = limiter(8, 5 * 60_000)
  const shopperLimit = limiter(30, 5 * 60_000)
  const formLimit = limiter(10, 60_000)
  const mailLimit = limiter(3, 15 * 60_000)
  const leadLimit = limiter(10, 60_000)

  const need = (ok: boolean) => check(ok, 'Método no permitido.', 405)

  async function handle(req: IncomingMessage, res: ServerResponse) {
    const method = req.method || ''
    const host = req.headers.host || ''
    const local = /^(localhost|127\.0\.0\.1):\d+$/.test(host)
    check(local || host === publicUrl?.host, 'Acceso no permitido.', 403)
    const origin = local ? 'http://' + host : publicUrl!.origin
    const url = new URL(req.url || '/', origin)
    const path = req.url?.split('?')[0] || '/'
    const read = method === 'GET' || method === 'HEAD'
    const sameOrigin = () => check(req.headers.origin === origin, 'Origen no permitido.', 403)

    const route = api.exec(path)
    // Mercado Pago posts from its own servers, so it cannot pass the origin check.
    if (route?.[2] === '/mp') {
      need(method === 'POST')
      const slug = route[1]
      const token = mpToken(slug)
      check(token && formLimit('mp:' + slug), 'No disponible.', 404)
      const id = url.searchParams.get('data.id') || url.searchParams.get('id') || ''
      await confirmPayment(db, http, token, slug, id)
      return json(res, 200)
    }
    if (req.headers.origin && !read) sameOrigin()

    if (path === '/api/lead') {
      need(method === 'POST')
      sameOrigin()
      check(leadLimit('all'), 'Demasiados envíos. Probá en un minuto.', 429)
      addLead(db, await body(req))
      return json(res, 201)
    }

    if (route) {
      const [, slug, action = ''] = route
      const cookieOf = (name: string) =>
        req.headers.cookie
          ?.split('; ')
          .find((c) => c.startsWith(name + '='))
          ?.slice(name.length + 1)
      const setCookie = (name: string, value: string, age: number) =>
        res.setHeader(
          'Set-Cookie',
          `${name}=${value}; Path=/api/store/${slug}; HttpOnly; SameSite=Strict; Max-Age=${age}` +
            (!local && publicUrl?.protocol === 'https:' ? '; Secure' : ''),
        )
      const adminCookie = 'sid_' + slug
      const shopperCookie = 'uid_' + slug
      const shopper = () => shoppers.who(cookieOf(shopperCookie), slug)
      /** Unknown stores answer 404 before they can occupy a rate limit slot. */
      const limit = (allow: (key: string) => boolean, key: string, message: string) => {
        brandFor(db, slug)
        check(allow(key), message, 429)
      }
      const post = () => {
        need(method === 'POST')
        sameOrigin()
      }

      // Lapsed reservations free their stock before anyone reads or buys it.
      if (action === '' || action === '/orders' || action === '/quote' || action === '/admin') {
        brandFor(db, slug)
        transaction(db, () => expireOrders(db, slug))
      }
      if (action === '') {
        need(read)
        return json(res, 200, readStore(db, slug))
      }
      if (action === '/orders') {
        need(method === 'POST')
        limit(orderLimit, slug, 'Demasiados pedidos. Probá en un minuto.')
        const payload = await body(req)
        const account = shopper()
        const { code, data } = transaction(db, () => place(db, slug, payload, account))
        let payUrl: string | undefined
        const token = mpToken(slug)
        if (payload.payment === 'mercadopago' && token) {
          try {
            payUrl = await preference(
              http,
              token,
              { ref: data.ref, total: data.total, email: payload.customer.email },
              origin + storePath(slug),
              origin + `/api/store/${slug}/mp`,
            )
          } catch (e) {
            // The order is already saved; the shopper is told the store will send the payment link.
            console.error((e as Error).message)
          }
        }
        return json(res, code, { ...data, payUrl })
      }
      if (action === '/quote') {
        need(method === 'POST')
        limit(quoteLimit, slug, 'Demasiadas consultas. Probá en un minuto.')
        return json(res, 200, quote(db, slug, await body(req)))
      }
      if (action === '/track') {
        post()
        limit(shopperLimit, 'track:' + slug, 'Demasiadas consultas. Esperá unos minutos.')
        return json(res, 200, track(db, slug, await body(req, 512)))
      }
      if (action === '/withdraw') {
        post()
        limit(formLimit, 'withdraw:' + slug, 'Demasiados envíos. Probá en un minuto.')
        const payload = await body(req)
        return json(
          res,
          201,
          transaction(db, () => withdraw(db, slug, payload)),
        )
      }
      if (action === '/account/register' || action === '/account/login') {
        post()
        limit(shopperLimit, 'account:' + slug, 'Demasiados intentos. Esperá unos minutos.')
        const payload = await body(req, 1024)
        const who =
          action === '/account/register' ? register(db, slug, payload) : signIn(db, slug, payload)
        setCookie(shopperCookie, shoppers.start(slug, who), shoppers.maxAge)
        return json(res, 200)
      }
      if (action === '/account') {
        need(read)
        const who = shopper()
        if (!who) return json(res, 200, { account: null })
        const row = db.prepare('SELECT name FROM customers WHERE store=? AND email=?').get(slug, who)
        return json(res, 200, {
          account: { email: who, name: String(row?.name ?? '') },
          orders: ordersOf(db, slug, who),
        })
      }
      if (action === '/account/logout') {
        post()
        shoppers.end(cookieOf(shopperCookie))
        setCookie(shopperCookie, '', 0)
        return json(res, 200)
      }
      if (action === '/account/forgot' || action === '/forgot') {
        post()
        limit(shopperLimit, 'forgot:' + slug, 'Demasiados intentos. Esperá unos minutos.')
        const address = email((await body(req, 512)).email)
        const isAdmin = action === '/forgot'
        const exists = isAdmin
          ? settingsFor(db, slug).contact.email === address
          : db.prepare('SELECT 1 FROM customers WHERE store=? AND email=?').get(slug, address)
        // The answer is the same either way, so it does not reveal which addresses exist.
        if (exists && mailLimit(slug + address)) {
          const token = issueToken(db, slug, isAdmin ? 'admin' : address)
          const page = isAdmin ? `/admin/${slug}` : storePath(slug)
          queue(
            db,
            slug,
            address,
            'Restablecer contraseña',
            `Este enlace dura 30 minutos:\n${origin}${page}#clave=${token}`,
          )
        }
        return json(res, 200)
      }
      if (action === '/reset') {
        post()
        limit(shopperLimit, 'reset:' + slug, 'Demasiados intentos. Esperá unos minutos.')
        const payload = await body(req, 512)
        const subject = transaction(db, () => reset(db, slug, payload))
        if (subject === 'admin') admins.revoke(slug)
        else shoppers.revoke(slug, subject)
        return json(res, 200)
      }
      // Only the unclaimed example on a loopback-only development server.
      const localDemo =
        options.localSetup &&
        !publicUrl &&
        local &&
        slug === 'forma' &&
        req.socket.remoteAddress === '127.0.0.1'
      if (action === '/setup') {
        check(localDemo, 'No disponible.', 404)

        post()
        limit(loginLimit, slug, 'Demasiados intentos. Esperá cinco minutos.')
        const input = await body(req, 512)
        const key = password(input.key)
        check(key.trim().length >= 10, 'Usá al menos diez caracteres.')
        const changed = db
          .prepare('UPDATE stores SET secret=? WHERE slug=? AND secret IS NULL')
          .run(hashKey(key), slug)
        check(changed.changes === 1, 'Ya se creó una clave. Recargá para iniciar sesión.', 409)
        setCookie(adminCookie, admins.start(slug), admins.maxAge)
        return json(res, 201)
      }
      if (action === '/login') {
        post()
        limit(loginLimit, slug, 'Demasiados intentos. Esperá cinco minutos.')
        const { key } = await body(req, 512)
        const stored = secretFor(db, slug)
        check(
          typeof key === 'string' && key.length <= 100 && stored && verifyKey(key, stored),
          'Clave incorrecta.',
          401,
        )
        setCookie(adminCookie, admins.start(slug), admins.maxAge)
        return json(res, 200)
      }

      // Everything below belongs to the administrator of this store only.
      const token = cookieOf(adminCookie)
      if (action === '/admin' && read && !admins.valid(token, slug) && localDemo && !secretFor(db, slug))
        return json(res, 200, { setup: true })
      check(admins.valid(token, slug), 'Iniciá sesión para continuar.', 401)
      if (!read) sameOrigin()
      const panel = () => ({
        slug,
        brand: brandFor(db, slug),
        settings: settingsFor(db, slug),
        products: inventory(db, slug),
        orders: ordersOf(db, slug),
        withdrawals: withdrawals(db, slug),
        mails: db
          .prepare('SELECT * FROM outbox WHERE store=? ORDER BY id DESC LIMIT 50')
          .all(slug)
          .map((m) => ({
            id: Number(m.id),
            to: String(m.recipient),
            subject: String(m.subject),
            sent: !!m.sent,
            created: String(m.created_at).replace(' ', 'T') + 'Z',
          })),
        ready: { mail: !!send, mercadopago: !!mpToken(slug) },
      })
      if (action === '/logout') {
        need(method === 'POST')
        admins.end(token)
        setCookie(adminCookie, '', 0)
        return json(res, 200)
      }
      if (action === '/admin') {
        need(read)
        return json(res, 200, panel())
      }
      if (action === '/admin/photo') {
        need(method === 'POST')
        const data = await raw(req, 2 * 1024 * 1024)
        return json(res, 201, { image: transaction(db, () => addPhoto(db, slug, data)) })
      }
      if (action === '/admin/password') {
        need(method === 'PUT')
        limit(loginLimit, 'password:' + slug, 'Demasiados intentos. Esperá cinco minutos.')
        const { current, next } = await body(req, 512)
        check(
          typeof current === 'string' && verifyKey(current.slice(0, 100), secretFor(db, slug)!),
          'La clave actual no es correcta.',
          403,
        )
        db.prepare('UPDATE stores SET secret=? WHERE slug=?').run(hashKey(password(next)), slug)
        admins.revoke(slug)
        setCookie(adminCookie, admins.start(slug), admins.maxAge)
        return json(res, 200, panel())
      }
      const large =
        action === '/admin/import' ? 1024 * 1024 : action === '/admin/settings' ? 65536 : 16384
      const payload = await body(req, large)
      transaction(db, () => {
        const is = (name: string, verb: string) => action === '/admin/' + name && method === verb
        if (is('product', 'PUT')) writeProduct(db, slug, payload as never)
        else if (is('product', 'DELETE')) removeProduct(db, slug, payload)
        else if (is('import', 'POST')) importProducts(db, slug, payload.rows)
        else if (is('brand', 'PUT')) writeBrand(db, slug, payload as never)
        else if (is('settings', 'PUT')) writeSettings(db, slug, payload)
        else if (is('order', 'PATCH')) {
          if ('paid' in payload) markPaid(db, slug, payload.ref, payload.paid)
          else advance(db, slug, payload.ref, payload.status)
        } else if (is('withdrawal', 'PATCH'))
          db.prepare('UPDATE withdrawals SET done=1 WHERE store=? AND code=?').run(
            slug,
            String(payload.code),
          )
        else throw new Problem(405, 'Método no permitido.')
      })
      return json(res, 200, panel())
    }

    check(read, 'No encontrado.', 404)
    const plain = (type: string, content: string) => {
      res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' })
      res.end(content)
    }
    const site = publicUrl?.origin ?? origin
    if (path === '/robots.txt')
      return plain(
        'text/plain',
        `User-agent: *\nDisallow: /admin/\nDisallow: /api/\nSitemap: ${site}/sitemap.xml\n`,
      )
    if (path === '/sitemap.xml') return plain('application/xml', sitemap(db, site))
    if (path.startsWith('/photos/')) {
      const image = photo(db, path)
      check(image, 'No encontrado.', 404)
      res.writeHead(200, {
        'Content-Type': image.type,
        'Cache-Control': 'public,max-age=31536000,immutable',
      })
      return res.end(image.data)
    }
    const file = pages.test(path) ? '/index.html' : path
    const type = mime.get(extname(file))
    check(type && (file === '/index.html' || assets.test(file)), 'No encontrado.', 404)
    let data: Buffer | string | null = await readFile('dist' + file).catch(() => null)
    check(data, 'No encontrado.', 404)
    const shop = /^\/(?:t\/([a-z0-9-]+))?(?:\/?p\/([\w-]+))?\/?$/.exec(path)
    if (file === '/index.html' && shop) {
      const slug = shop[1] || 'forma'
      if (db.prepare('SELECT 1 FROM stores WHERE slug=?').get(slug))
        data = describe(db, data.toString(), slug, shop[2] || '', site)
    }
    res.writeHead(200, {
      'Content-Type': type,
      'Cache-Control': file.startsWith('/assets/') ? 'public,max-age=31536000,immutable' : 'no-cache',
    })
    res.end(data)
  }

  const server = createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'self'",
    )
    res.setHeader('Referrer-Policy', 'no-referrer')
    if (publicUrl?.protocol === 'https:') res.setHeader('Strict-Transport-Security', 'max-age=31536000')
    try {
      await handle(req, res)
    } catch (e) {
      if (e instanceof Problem) return json(res, e.code, { error: e.message })
      console.error(e)
      json(res, 500)
    } finally {
      if (req.method !== 'GET') void flush(db, send)
    }
  })
  // Retries what a provider outage left pending.
  const retry = setInterval(() => {
    try {
      transaction(db, () => expireOrders(db))
    } catch (e) {
      console.error(e)
    }
    void flush(db, send)
  }, 60_000)
  retry.unref()
  server.on('close', () => clearInterval(retry))
  return server
}
