import type { DatabaseSync } from 'node:sqlite'
import { settingsFor } from './data.ts'
import { queue } from './mail.ts'

export type Fetch = typeof fetch
const api = 'https://api.mercadopago.com'

/** One access token per store, kept in the environment and never in the database. */
export const mpToken = (slug: string, env = process.env) =>
  env['MP_TOKEN_' + slug.toUpperCase().replaceAll('-', '_')]

export async function preference(
  http: Fetch,
  token: string,
  order: { ref: string; total: number; email: string },
  home: string,
  notify: string,
) {
  const res = await http(api + '/checkout/preferences', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: [
        {
          title: 'Pedido ' + order.ref.slice(0, 8).toUpperCase(),
          quantity: 1,
          unit_price: order.total,
          currency_id: 'ARS',
        },
      ],
      payer: { email: order.email },
      external_reference: order.ref,
      back_urls: { success: home, pending: home, failure: home },
      notification_url: notify,
    }),
    signal: AbortSignal.timeout(10000),
  })
  if (!res.ok) throw new Error('Mercado Pago respondió ' + res.status)
  const data = (await res.json()) as { init_point?: string }
  if (!data.init_point?.startsWith('https://')) throw new Error('Respuesta de pago inválida')
  return data.init_point
}

/** The notification is only a hint: the payment is read back from Mercado Pago before trusting it. */
export async function confirmPayment(
  db: DatabaseSync,
  http: Fetch,
  token: string,
  slug: string,
  id: string,
) {
  if (!/^\d{1,24}$/.test(id)) return false
  const res = await http(api + '/v1/payments/' + id, {
    headers: { Authorization: 'Bearer ' + token },
    signal: AbortSignal.timeout(10000),
  })
  if (!res.ok) return false
  const pay = (await res.json()) as Record<string, unknown>
  const ref = String(pay.external_reference)
  const row = db.prepare('SELECT snapshot,status FROM orders WHERE store=? AND ref=?').get(slug, ref)
  if (!row || pay.status !== 'approved' || pay.currency_id !== 'ARS') return false
  if (pay.transaction_amount !== JSON.parse(String(row.snapshot)).total) return false
  const done = !!db
    .prepare("UPDATE orders SET paid=1 WHERE store=? AND ref=? AND method='mercadopago' AND paid=0")
    .run(slug, ref).changes
  // Money arrived after the order was cancelled: the merchant has to resend it or refund it.
  if (done && row.status === 'Cancelado') {
    const code = ref.slice(0, 8).toUpperCase()
    queue(
      db,
      slug,
      settingsFor(db, slug).contact.email,
      `Pago recibido de un pedido cancelado ${code}`,
      `Entró el pago del pedido ${code}, que ya estaba cancelado. Coordiná el envío o devolvé el dinero.`,
    )
  }
  return done
}
