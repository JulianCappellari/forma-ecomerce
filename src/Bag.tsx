import { ProductPhoto } from './ProductPhoto.tsx'
import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, Check, Minus, Plus, ShoppingBag, Trash2, Truck } from 'lucide-react'
import {
  lineKey,
  maxQty,
  money,
  payMethods,
  product,
  settings,
  totals,
  type PayMethod,
  type Quote,
  demo,
} from './catalog.ts'
import { ApiError, request } from './api.ts'
import type { Shop } from './useShop'

export function Quantity({
  value,
  set,
  max = 9,
}: {
  value: number
  set: (n: number) => void
  max?: number
}) {
  return (
    <div className="quantity">
      <button
        type="button"
        aria-label="Restar una unidad"
        disabled={value <= 1}
        onClick={() => set(value - 1)}
      >
        <Minus size={15} />
      </button>
      <span>{value}</span>
      <button
        type="button"
        aria-label="Sumar una unidad"
        disabled={value >= max}
        onClick={() => set(value + 1)}
      >
        <Plus size={15} />
      </button>
    </div>
  )
}

interface Receipt {
  ref: string
  total: number
  payUrl?: string
  method: PayMethod
}
export function Bag({
  slug,
  shop,
  close,
  busy,
  setBusy,
  reload,
}: {
  slug: string
  reload: () => Promise<void>
  shop: Shop
  close: () => void
  busy: boolean
  setBusy: (b: boolean) => void
}) {
  const { bag, change, update } = shop
  const { lines } = bag
  const rules = settings.shipping
  const delivery = bag.delivery === 'pickup' && !rules.pickup ? 'shipping' : bag.delivery
  const base = totals(lines, delivery, product, rules)
  const methods = (Object.keys(payMethods) as PayMethod[]).filter(
    (m) => settings.payments[m] && (m !== 'cash' || delivery === 'pickup'),
  )
  const [chosen, setChosen] = useState<PayMethod>('transfer')
  const method = methods.includes(chosen) ? chosen : methods[0]
  const [checkout, setCheckout] = useState(false)
  const [error, setError] = useState('')
  const [receipt, setReceipt] = useState<Receipt>()
  const [zip, setZip] = useState('')
  const [code, setCode] = useState('')
  const [coupon, setCoupon] = useState('')
  const [couponError, setCouponError] = useState('')
  const [quoted, setQuoted] = useState<Quote>()

  // The server has the last word on shipping and discounts, so the total shown is the one charged.
  useEffect(() => {
    if (!checkout || !lines.length) return
    let current = true
    setQuoted(undefined)
    request<Quote>(`/api/store/${slug}/quote`, 'POST', {
      lines,
      delivery,
      zip: zip.length === 4 ? zip : '',
      coupon,
    }).then(
      (q) => current && setQuoted(q),
      (e: ApiError) => {
        if (!current) return
        if (coupon) {
          setCoupon('')
          setCouponError(e.message)
        } else setError(e.message)
      },
    )
    return () => void (current = false)
  }, [checkout, lines, delivery, zip, coupon])
  const quote = (checkout && quoted) || base

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !quoted) return
    const data = new FormData(event.currentTarget)
    const field = (name: string) => String(data.get(name) ?? '')
    setBusy(true)
    setError('')
    try {
      const done = await request<Receipt>(`/api/store/${slug}/orders`, 'POST', {
        key: bag.key,
        lines,
        delivery,
        total: quoted.total,
        payment: method,
        coupon,
        accept: data.get('accept') === 'on',
        customer: {
          name: field('name'),
          email: field('email'),
          phone: field('phone'),
          street: field('street'),
          city: field('city'),
          zip: field('zip'),
          notes: field('notes'),
        },
      })
      setReceipt({ ...done, method })
      update([], 'pickup')
      await reload().catch(() => {})
    } catch (e) {
      const failure = e as ApiError
      setError(
        failure.status
          ? failure.message
          : 'No recibimos la confirmación. Reintentá sin cambiar la bolsa: no se duplica el pedido.',
      )
      // Prices or stock changed under the shopper: show the current ones.
      if (failure.status === 409) await reload().then(shop.refresh, () => {})
    } finally {
      setBusy(false)
    }
  }

  if (receipt) {
    const number = receipt.ref.slice(0, 8).toUpperCase()
    return (
      <div className="empty" role="status">
        <Check size={42} />
        <h2>Pedido registrado</h2>
        <p>
          Código <strong>{number}</strong> · {money(receipt.total)}
        </p>
        {receipt.method === 'transfer' && <p>{settings.payments.transferDetails}</p>}
        {receipt.method === 'cash' && <p>Pagás en efectivo cuando retirás.</p>}
        {receipt.method === 'mercadopago' &&
          (receipt.payUrl ? (
            <a className="primary" href={receipt.payUrl}>
              Pagar con Mercado Pago <ArrowRight />
            </a>
          ) : (
            <p>La tienda te va a enviar el enlace de pago por correo.</p>
          ))}
        <p>Guardá el código: con él y tu correo podés seguir el pedido.</p>
        <button className="under" onClick={close}>
          Volver a la tienda
        </button>
      </div>
    )
  }
  if (!lines.length)
    return (
      <div className="empty">
        <ShoppingBag size={38} />
        <h2>Tu bolsa está vacía</h2>
        <a className="primary" onClick={close} href="#tienda">
          Explorar la tienda <ArrowRight />
        </a>
      </div>
    )
  return (
    <>
      <h2>{checkout ? 'Finalizar compra' : 'Tu bolsa'}</h2>
      {!checkout && rules.freeFrom > 0 && (
        <p className="notice">
          <Truck size={19} />
          {base.subtotal >= rules.freeFrom
            ? 'Tu compra tiene envío gratis'
            : 'Te faltan ' + money(rules.freeFrom - base.subtotal) + ' para el envío gratis'}
        </p>
      )}
      {lines.map((line) => {
        const { id, qty, variant } = line
        const p = product(id)
        const option = p.variants?.find((v) => v.id === variant)?.label
        const name = option ? `${p.name} · ${option}` : p.name
        return (
          <div key={lineKey(line)} className="line">
            <ProductPhoto productId={p.id} src={p.image} alt="" />
            <div className="lineBody">
              <div className="between">
                <strong>{name}</strong>
                {money(p.price * qty)}
              </div>
              {!checkout ? (
                <div className="between">
                  <Quantity value={qty} max={maxQty(id, variant)} set={(n) => change(id, n, variant)} />
                  <button
                    className="icon"
                    aria-label={'Quitar ' + name}
                    onClick={() => change(id, 0, variant)}
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              ) : (
                <p>Cantidad · {qty}</p>
              )}
            </div>
          </div>
        )
      })}
      {checkout && (
        <>
          <form
            className="couponForm"
            onSubmit={(e) => {
              e.preventDefault()
              setCouponError('')
              setCoupon(code.trim().toUpperCase())
            }}
          >
            <label>
              Cupón
              <input value={code} maxLength={20} onChange={(e) => setCode(e.target.value)} />
            </label>
            <button className="under">Aplicar</button>
          </form>
          {couponError && <p role="alert">{couponError}</p>}
          <form id="checkout" onSubmit={confirm}>
            {demo.on && (
              <p className="notice">
                Tienda de demostración: no se cobra ni se envía nada. Usá datos ficticios.
              </p>
            )}
            <fieldset disabled={busy}>
              <legend>Entrega</legend>
              {rules.pickup && (
                <label className="delivery">
                  <input
                    type="radio"
                    name="delivery"
                    checked={delivery === 'pickup'}
                    onChange={() => update(lines, 'pickup')}
                  />
                  {rules.pickupLabel}
                </label>
              )}
              {rules.delivery && (
                <label className="delivery">
                  <input
                    type="radio"
                    name="delivery"
                    checked={delivery === 'shipping'}
                    onChange={() => update(lines, 'shipping')}
                  />
                  Envío a domicilio
                </label>
              )}
            </fieldset>
            <fieldset disabled={busy}>
              <legend>Tus datos</legend>
              <label>
                Nombre
                <input name="name" required minLength={2} maxLength={70} autoComplete="name" />
              </label>
              <label>
                Correo electrónico
                <input name="email" required type="email" maxLength={120} autoComplete="email" />
              </label>
              <label>
                Teléfono
                <input name="phone" required type="tel" minLength={6} maxLength={30} />
              </label>
              {delivery === 'shipping' && (
                <>
                  <label>
                    Calle y número
                    <input name="street" required minLength={4} maxLength={120} />
                  </label>
                  <label>
                    Localidad y provincia
                    <input name="city" required minLength={2} maxLength={100} />
                  </label>
                  <label>
                    Código postal
                    <input
                      name="zip"
                      required
                      inputMode="numeric"
                      pattern="[0-9]{4}"
                      maxLength={4}
                      value={zip}
                      onChange={(e) => setZip(e.target.value.replace(/\D/g, ''))}
                    />
                  </label>
                </>
              )}
              <label>
                Aclaraciones (opcional)
                <input name="notes" maxLength={300} />
              </label>
            </fieldset>
            <fieldset disabled={busy}>
              <legend>Pago</legend>
              {methods.map((m) => (
                <label key={m} className="delivery">
                  <input
                    type="radio"
                    name="payment"
                    checked={method === m}
                    onChange={() => setChosen(m)}
                  />
                  {payMethods[m]}
                </label>
              ))}
              {method !== 'cash' && settings.payments.holdHours > 0 && (
                <p>Reservamos tus piezas durante {settings.payments.holdHours} horas.</p>
              )}
            </fieldset>
            <details>
              <summary>Términos y privacidad</summary>
              <p className="about-text">{settings.legal.terms}</p>
              <p className="about-text">{settings.legal.privacy}</p>
            </details>
            <label className="delivery">
              <input type="checkbox" name="accept" required />
              Acepto los términos y la política de privacidad
            </label>
          </form>
        </>
      )}
      <div className="summary">
        <div className="between">
          Subtotal <span>{money(quote.subtotal)}</span>
        </div>
        {quote.discount > 0 && (
          <div className="between">
            Cupón {coupon} <span>-{money(quote.discount)}</span>
          </div>
        )}
        <div className="between">
          {!checkout ? 'Entrega' : delivery === 'pickup' ? 'Retiro' : 'Envío'}
          <span>{!checkout ? 'A definir' : quote.shipping ? money(quote.shipping) : 'Gratis'}</span>
        </div>
        <div className="between">
          <strong>Total · ARS</strong>
          <strong>{money(checkout ? quote.total : quote.subtotal)}</strong>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {checkout ? (
        <>
          <button className="primary" form="checkout" disabled={busy || !quoted}>
            {busy ? 'Registrando…' : 'Confirmar pedido'} <ArrowRight />
          </button>
          <button
            className="under"
            disabled={busy}
            onClick={() => {
              setCheckout(false)
              setError('')
            }}
          >
            Editar bolsa
          </button>
        </>
      ) : (
        <>
          <button className="primary" onClick={() => setCheckout(true)}>
            Finalizar compra <ArrowRight />
          </button>
          <button className="under" onClick={close}>
            Seguir comprando
          </button>
        </>
      )}
    </>
  )
}
