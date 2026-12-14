import { ProductPhoto } from './ProductPhoto.tsx'
import { useState } from 'react'
import {
  ArrowUpRight,
  ArrowRight,
  PackageOpen,
  ShoppingBag,
  Banknote,
  CircleDollarSign,
  ChevronRight,
  Boxes,
  AlertCircle,
  Brush,
  ReceiptText,
} from 'lucide-react'
import { demo, money, type AdminData, type Order, type Brand, type Product } from './catalog.ts'

export function Summary({
  data,
  go,
  restock,
}: {
  data: AdminData
  go: (tab: 'Pedidos' | 'Productos' | 'Identidad') => void
  restock: () => void
}) {
  const [days, setDays] = useState(30)
  const live = data.orders.filter((o) => o.status !== 'Cancelado')
  const open = live.filter((o) => o.status === 'Pendiente' || o.status === 'En preparación')
  const published = data.products.filter((p) => p.active)
  const low = published.filter((p) => p.stock <= 3).sort((a, b) => a.stock - b.stock)
  const period = live.filter((o) => Date.parse(o.created) >= Date.now() - days * 86400000)
  const total = (list: Order[]) => list.reduce((n, o) => n + o.total, 0)
  const sold = new Map<string, { name: string; qty: number }>()
  for (const o of period)
    for (const i of o.items) sold.set(i.id, { name: i.name, qty: (sold.get(i.id)?.qty || 0) + i.qty })
  const best = [...sold].sort((a, b) => b[1].qty - a[1].qty).slice(0, 4)
  const counts = data.settings.categories
    .map((c) => ({ ...c, count: published.filter((p) => p.category === c.name).length }))
    .filter((c) => c.count)
    .sort((a, b) => b.count - a.count)
  const figures = [
    {
      icon: ReceiptText,
      label: 'Ventas',
      value: money(total(period)),
      desc: period.length === 1 ? '1 pedido vigente' : period.length + ' pedidos vigentes',
    },
    {
      icon: Banknote,
      label: 'Cobrado',
      value: money(total(period.filter((o) => o.payment?.paid))),
      desc: 'Pagos registrados',
    },
    {
      icon: CircleDollarSign,
      label: 'Ticket promedio',
      value: money(period.length ? Math.round(total(period) / period.length) : 0),
      desc: 'Por pedido',
    },
  ]
  return (
    <>
      <div className="period">
        <h2>Actividad</h2>
        <select
          aria-label="Período de actividad"
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
        >
          {[7, 30, 90].map((n) => (
            <option key={n} value={n}>
              Últimos {n} días
            </option>
          ))}
        </select>
      </div>
      <dl className="numbers">
        {figures.map(({ label, icon: Icon, value, desc }) => (
          <div key={label}>
            <dt>
              <Icon size={19} />
              {label}
            </dt>
            <dd>
              {value}
              <small>{desc}</small>
            </dd>
          </div>
        ))}
      </dl>
      <div className="deskGrid">
        <section className="box">
          <div className="cap">
            <h2>Inventario</h2>
            <button className="textBtn" onClick={() => go('Productos')}>
              Ver catálogo <ArrowUpRight size={16} />
            </button>
          </div>
          <p className="stockTotal">
            <Boxes size={19} />
            <strong>{published.length}</strong> productos publicados
          </p>
          {counts.length > 0 && (
            <>
              <div className="segments" aria-hidden="true">
                {counts.map((c) => (
                  <span key={c.name} style={{ backgroundColor: c.color, flex: c.count }} />
                ))}
              </div>
              <ul className="keyList">
                {counts.map((c) => (
                  <li key={c.name}>
                    <i style={{ backgroundColor: c.color }} />
                    {c.name} <b>{c.count}</b>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
        <section className="box">
          <div className="cap">
            <h2>Reponer pronto</h2>
            <button onClick={restock} className="textBtn">
              Ver {low.length} <ArrowUpRight size={16} />
            </button>
          </div>
          {!low.length && <p className="emptyNote">No hay alertas de stock.</p>}
          {low.slice(0, 4).map((p) => (
            <button key={p.id} className="miniRow" onClick={restock}>
              <ProductPhoto productId={p.id} src={p.image} alt="" />
              {p.name}
              <span className="qtyAlert">
                {p.stock === 1 ? 'Queda 1' : p.stock ? 'Quedan ' + p.stock : 'Agotado'}
              </span>
            </button>
          ))}
        </section>
        <section className="box">
          <div className="cap">
            <h2>Últimos pedidos</h2>
            <button onClick={() => go('Pedidos')} className="textBtn">
              Ver pedidos <ArrowUpRight size={16} />
            </button>
          </div>
          <p className="stockTotal">
            <ShoppingBag size={18} />
            {open.length} por atender
          </p>
          {!data.orders.length && (
            <p className="emptyNote">Cuando recibas un pedido, vas a poder seguirlo desde acá.</p>
          )}
          {data.orders.slice(0, 4).map((o) => (
            <button key={o.ref} className="miniRow" onClick={() => go('Pedidos')}>
              #{o.ref.slice(0, 8).toUpperCase()} <small>{o.status}</small>
              <b>{money(o.total)}</b>
            </button>
          ))}
        </section>
        <section className="box">
          <div className="cap">
            <h2>Más vendidos</h2>
            <small>Últimos {days} días</small>
          </div>
          {!best.length && (
            <p className="emptyNote">
              <PackageOpen size={28} />
              Todavía no hay ventas en este período.
            </p>
          )}
          {best.map(([id, item]) => {
            const photo = data.products.find((p) => p.id === id)?.image
            return (
              <div key={id} className="miniRow">
                {photo && <ProductPhoto productId={id} src={photo} alt="" />}
                {item.name}
                <b>{item.qty} u.</b>
              </div>
            )
          })}
        </section>
      </div>
    </>
  )
}

export function BrandPreview({ brand: b }: { brand: Brand }) {
  return (
    <section className="brandSample" aria-label="Vista previa de marca">
      <div className="cap">
        <h2>Vista previa</h2>
        <Brush size={18} />
      </div>
      <div className="samplePage" style={{ backgroundColor: b.accent }}>
        <div>
          <img alt="" src={b.logo} />
          {b.name.toUpperCase()}
          <ShoppingBag size={18} />
        </div>
        <strong>
          {b.first}
          <br />
          {b.second}
        </strong>
        <div>
          {b.label} <ArrowRight size={18} />
        </div>
        {(b.cover || demo.on) && (
          <img alt="Portada de la tienda" src={b.cover || '/media/sala-thumb.webp'} />
        )}
      </div>
      <p className="hint">Los cambios se ven en la tienda cuando los publicás.</p>
    </section>
  )
}

export function QuickEdit({
  p,
  busy,
  error,
  save,
}: {
  p: Product
  busy: boolean
  error: string
  save: (next: Product) => Promise<void>
}) {
  const [variants, setVariants] = useState(p.variants ?? [])
  const [price, setPrice] = useState(String(p.price))
  const [stock, setStock] = useState(String(p.stock))
  return (
    <form
      className="editor"
      onSubmit={(e) => {
        e.preventDefault()
        void save({ ...p, price: Number(price), stock: Number(stock), variants })
      }}
    >
      <div className="quickItem">
        <ProductPhoto productId={p.id} alt="" src={p.image} />
        <div>
          <strong>{p.name}</strong>
          <p>{p.category}</p>
        </div>
      </div>
      <label>
        Precio en pesos
        <input
          autoFocus
          required
          min="1"
          max="999999999"
          type="number"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
        />
      </label>
      {variants.length ? (
        variants.map((v, i) => (
          <label key={i}>
            Stock · {v.label}
            <input
              required
              min="0"
              max="1000000"
              type="number"
              defaultValue={v.stock}
              onChange={(e) =>
                setVariants(
                  variants.map((x, n) => (n === i ? { ...x, stock: Number(e.target.value) } : x)),
                )
              }
            />
          </label>
        ))
      ) : (
        <label>
          Unidades disponibles
          <input
            required
            type="number"
            min="0"
            max="1000000"
            value={stock}
            onChange={(e) => setStock(e.target.value)}
          />
        </label>
      )}
      {error && (
        <p className="error" role="alert">
          <AlertCircle size={16} /> {error}
        </p>
      )}
      <button disabled={busy} className="primary">
        Guardar cambios <ChevronRight size={16} />
      </button>
    </form>
  )
}
