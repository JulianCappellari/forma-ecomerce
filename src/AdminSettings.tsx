import { useState, type FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { money, type CategoryDef, type Coupon, type Settings, type Zone } from './catalog.ts'
import { request } from './api.ts'

type Props = {
  settings: Settings
  publish: (next: unknown, done: string) => Promise<boolean>
  busy: boolean
}
type Row = CategoryDef & { was?: string }

function Remove({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="icon" aria-label={label} onClick={onClick}>
      <Trash2 size={18} />
    </button>
  )
}
/** Replaces one item of a list without mutating it. */
const patch = <T,>(list: T[], i: number, change: Partial<T>) =>
  list.map((x, n) => (n === i ? { ...x, ...change } : x))

export function Categories({ settings, publish, busy }: Props) {
  const [rows, setRows] = useState<Row[]>(() => settings.categories.map((c) => ({ ...c, was: c.name })))
  return (
    <form
      className="editor wideEditor"
      onSubmit={(e) => {
        e.preventDefault()
        publish({ ...settings, categories: rows }, 'Categorías publicadas.')
      }}
    >
      <p className="hint">
        El color pinta las paredes de esa categoría: usá tonos oscuros. Para quitar una categoría,
        primero mové sus productos.
      </p>
      {rows.map((c, i) => (
        <div className="row" key={i}>
          <label>
            Nombre
            <input
              required
              maxLength={24}
              value={c.name}
              onChange={(e) => setRows(patch(rows, i, { name: e.target.value }))}
            />
          </label>
          <label>
            Color
            <input
              type="color"
              value={c.color}
              onChange={(e) => setRows(patch(rows, i, { color: e.target.value }))}
            />
          </label>
          <Remove
            label={'Quitar categoría ' + c.name}
            onClick={() => setRows(rows.filter((_, n) => n !== i))}
          />
        </div>
      ))}
      <button
        type="button"
        className="link"
        disabled={rows.length >= 30}
        onClick={() => setRows([...rows, { name: '', color: '#24242d' }])}
      >
        <Plus size={18} /> Agregar categoría
      </button>
      <button className="primary" disabled={busy}>
        Publicar categorías
      </button>
    </form>
  )
}

export function Coupons({ settings, publish, busy }: Props) {
  const [rows, setRows] = useState<Coupon[]>(settings.coupons)
  const change = (i: number, value: Partial<Coupon>) => setRows(patch(rows, i, value))
  return (
    <form
      className="editor wideEditor"
      onSubmit={(e) => {
        e.preventDefault()
        publish({ ...settings, coupons: rows }, 'Cupones guardados.')
      }}
    >
      {!rows.length && <p>Todavía no hay cupones.</p>}
      {rows.map((c, i) => (
        <fieldset key={i}>
          <legend>{c.code || 'Cupón nuevo'}</legend>
          <div className="row">
            <label>
              Código
              <input
                required
                minLength={3}
                maxLength={20}
                pattern="[A-Za-z0-9\-]+"
                value={c.code}
                onChange={(e) => change(i, { code: e.target.value.toUpperCase() })}
              />
            </label>
            <label>
              Tipo
              <select
                value={c.kind}
                onChange={(e) => change(i, { kind: e.target.value as Coupon['kind'] })}
              >
                <option value="percent">Porcentaje</option>
                <option value="amount">Monto en pesos</option>
              </select>
            </label>
            <label>
              Descuento
              <input
                type="number"
                required
                min={1}
                max={c.kind === 'percent' ? 90 : 999999999}
                value={c.value || ''}
                onChange={(e) => change(i, { value: Number(e.target.value) })}
              />
            </label>
            <label>
              Compra mínima
              <input
                type="number"
                min={0}
                value={c.min}
                onChange={(e) => change(i, { min: Number(e.target.value) })}
              />
            </label>
            <label>
              Vence (opcional)
              <input
                type="date"
                value={c.until}
                onChange={(e) => change(i, { until: e.target.value })}
              />
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={c.active}
                onChange={(e) => change(i, { active: e.target.checked })}
              />
              Activo
            </label>
            <Remove
              label={'Quitar cupón ' + c.code}
              onClick={() => setRows(rows.filter((_, n) => n !== i))}
            />
          </div>
        </fieldset>
      ))}
      <button
        type="button"
        className="link"
        disabled={rows.length >= 50}
        onClick={() =>
          setRows([...rows, { code: '', kind: 'percent', value: 10, min: 0, until: '', active: true }])
        }
      >
        <Plus size={18} /> Agregar cupón
      </button>
      <button className="primary" disabled={busy}>
        Guardar cupones
      </button>
    </form>
  )
}

export function StoreSettings({
  settings,
  publish,
  busy,
  ready,
}: Props & { ready: { mail: boolean; mercadopago: boolean } }) {
  const [draft, setDraft] = useState(settings)
  const set = <K extends 'contact' | 'payments' | 'shipping' | 'legal'>(
    key: K,
    change: Partial<Settings[K]>,
  ) => setDraft((d) => ({ ...d, [key]: { ...d[key], ...change } }))
  const { contact, payments, shipping, legal } = draft
  const zone = (i: number, change: Partial<Zone>) =>
    set('shipping', { zones: patch(shipping.zones, i, change) })
  const toggle = (label: string, checked: boolean, change: (v: boolean) => void) => (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => change(e.target.checked)} />
      {label}
    </label>
  )
  const amount = (label: string, value: number, change: (v: number) => void) => (
    <label>
      {label}
      <input
        type="number"
        required
        min={0}
        value={value}
        onChange={(e) => change(Number(e.target.value))}
      />
    </label>
  )
  const page = (label: string, key: keyof Settings['legal']) => (
    <label>
      {label}
      <textarea
        required
        rows={8}
        maxLength={6000}
        value={legal[key]}
        onChange={(e) => set('legal', { [key]: e.target.value })}
      />
    </label>
  )
  return (
    <form
      className="editor wideEditor"
      onSubmit={(e) => {
        e.preventDefault()
        publish(draft, 'Ajustes publicados.')
      }}
    >
      <fieldset>
        <legend>Contacto</legend>
        <label>
          Correo del comercio (recibe las ventas y permite recuperar la clave)
          <input
            type="email"
            maxLength={120}
            value={contact.email}
            onChange={(e) => set('contact', { email: e.target.value })}
          />
        </label>
        <label>
          WhatsApp con código de país, por ejemplo 5491122334455
          <input
            inputMode="numeric"
            maxLength={20}
            value={contact.whatsapp}
            onChange={(e) => set('contact', { whatsapp: e.target.value })}
          />
        </label>
        <label>
          Dirección o zona de retiro
          <input
            maxLength={160}
            value={contact.address}
            onChange={(e) => set('contact', { address: e.target.value })}
          />
        </label>
      </fieldset>
      <fieldset>
        <legend>Medios de pago</legend>
        {toggle('Transferencia bancaria', payments.transfer, (transfer) =>
          set('payments', { transfer }),
        )}
        <label>
          Datos para transferir (se muestran al comprador)
          <textarea
            rows={3}
            maxLength={400}
            value={payments.transferDetails}
            onChange={(e) => set('payments', { transferDetails: e.target.value })}
          />
        </label>
        {toggle('Efectivo al retirar', payments.cash, (cash) => set('payments', { cash }))}
        {toggle('Mercado Pago', payments.mercadopago, (mercadopago) => set('payments', { mercadopago }))}
        {amount(
          'Horas que se reserva un pedido sin pagar, por transferencia o Mercado Pago (0: sin límite)',
          payments.holdHours,
          (holdHours) => set('payments', { holdHours }),
        )}
        {!ready.mercadopago && (
          <p className="hint">
            Falta conectar la cuenta: el servidor necesita la variable MP_TOKEN_ de esta tienda. Sin
            ella, el pedido se registra y tenés que enviar el enlace de pago a mano.
          </p>
        )}
      </fieldset>
      <fieldset>
        <legend>Envíos</legend>
        {toggle('Ofrecer retiro', shipping.pickup, (pickup) => set('shipping', { pickup }))}
        <label>
          Nombre del retiro
          <input
            required
            maxLength={60}
            value={shipping.pickupLabel}
            onChange={(e) => set('shipping', { pickupLabel: e.target.value })}
          />
        </label>
        {toggle('Ofrecer envío a domicilio', shipping.delivery, (delivery) =>
          set('shipping', { delivery }),
        )}
        {amount('Tarifa general en pesos', shipping.price, (price) => set('shipping', { price }))}
        {amount('Envío gratis desde (0 lo desactiva)', shipping.freeFrom, (freeFrom) =>
          set('shipping', { freeFrom }),
        )}
        <p className="hint">
          Tarifas por zona: se usa la primera que incluya el código postal. El resto paga{' '}
          {money(shipping.price)}.
        </p>
        {shipping.zones.map((z, i) => (
          <div className="row" key={i}>
            <label>
              Zona
              <input
                required
                maxLength={40}
                value={z.name}
                onChange={(e) => zone(i, { name: e.target.value })}
              />
            </label>
            {amount('CP desde', z.from, (from) => zone(i, { from }))}
            {amount('CP hasta', z.to, (to) => zone(i, { to }))}
            {amount('Precio', z.price, (price) => zone(i, { price }))}
            <Remove
              label={'Quitar zona ' + z.name}
              onClick={() => set('shipping', { zones: shipping.zones.filter((_, n) => n !== i) })}
            />
          </div>
        ))}
        <button
          type="button"
          className="link"
          disabled={shipping.zones.length >= 40}
          onClick={() =>
            set('shipping', {
              zones: [...shipping.zones, { name: '', from: 1000, to: 1499, price: shipping.price }],
            })
          }
        >
          <Plus size={18} /> Agregar zona
        </button>
      </fieldset>
      <fieldset>
        <legend>Textos legales</legend>
        {page('Términos y condiciones', 'terms')}
        {page('Política de privacidad', 'privacy')}
        {page('Cambios, devoluciones y arrepentimiento', 'returns')}
      </fieldset>
      <button className="primary" disabled={busy}>
        Publicar ajustes
      </button>
    </form>
  )
}

export function Password({ base }: { base: string }) {
  const [state, setState] = useState('')
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    try {
      await request(base + '/admin/password', 'PUT', Object.fromEntries(new FormData(form)))
      form.reset()
      setState('Clave cambiada.')
    } catch (failure) {
      setState((failure as Error).message)
    }
  }
  return (
    <form className="editor" onSubmit={submit}>
      <h2>Cambiar clave del panel</h2>
      <label>
        Clave actual
        <input name="current" type="password" required autoComplete="current-password" />
      </label>
      <label>
        Clave nueva (10 caracteres o más)
        <input name="next" type="password" required minLength={10} autoComplete="new-password" />
      </label>
      <p role="status">{state}</p>
      <button className="primary">Cambiar clave</button>
    </form>
  )
}
