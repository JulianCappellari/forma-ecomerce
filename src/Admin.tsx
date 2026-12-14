import { ProductPhoto } from './ProductPhoto.tsx'
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ExternalLink, ImagePlus, LogOut, Plus, Search, X } from 'lucide-react'
import {
  demo,
  money,
  nextStages,
  payMethods,
  type AdminData,
  type Brand,
  type CategoryDef,
  type Order,
  type Product,
  type Variant,
} from './catalog.ts'
import { Categories, Coupons, Password, StoreSettings } from './AdminSettings.tsx'
import { ApiError, request } from './api.ts'
import { Import } from './Import.tsx'
import { shrink } from './photo.ts'
import {
  LayoutDashboard,
  Boxes,
  Shapes,
  ShoppingBag,
  Inbox,
  Ticket,
  Mail,
  SwatchBook,
  Settings,
  Menu,
  RotateCw,
  SlidersHorizontal,
  ArrowUpRight,
  LockKeyhole,
  Eye,
  EyeOff,
  Download,
} from 'lucide-react'
import { Summary, BrandPreview, QuickEdit } from './PanelWidgets.tsx'
import './admin.css'
const icons = [LayoutDashboard, Boxes, Shapes, ShoppingBag, Inbox, Ticket, Mail, SwatchBook, Settings]
const normal = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()

const tabs = [
  'Resumen',
  'Productos',
  'Categorías',
  'Pedidos',
  'Solicitudes',
  'Cupones',
  'Correos',
  'Identidad',
  'Ajustes',
] as const
type Tab = (typeof tabs)[number]
const lowStock = 3

type Save = (path: string, method: string, body: unknown, done: string) => Promise<boolean>

export default function Admin({ slug }: { slug: string }) {
  const [data, setData] = useState<AdminData>()
  const [setup, setSetup] = useState(false)
  const [menu, setMenu] = useState(false)
  const [low, setLow] = useState(false)
  const [signedOut, setSignedOut] = useState(false)
  const [tab, setTab] = useState<Tab>('Resumen')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const base = `/api/store/${slug}`
  demo.on = slug === 'forma'

  function fail(e: unknown) {
    const failure = e as ApiError
    if (failure.status === 401) {
      setData(undefined)
      setSignedOut(true)
    }
    setError(failure.message)
  }
  async function load() {
    try {
      const next = await request<AdminData | { setup: true }>(base + '/admin')
      if ('setup' in next) {
        setSetup(true)
        setSignedOut(true)
        return
      }
      setSetup(false)
      setData(next)
      setSignedOut(false)
      setError('')
    } catch (e) {
      // A first visit without a session is not an error worth announcing.
      if ((e as ApiError).status === 401 && !data) setSignedOut(true)
      else fail(e)
    }
  }
  useEffect(() => {
    document.title = 'Panel — ' + slug
    load()
  }, [])

  const save: Save = async (path, method, body, done) => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      setData(await request<AdminData>(base + path, method, body))
      setNotice(done)
      return true
    } catch (e) {
      if ((e as ApiError).status === 409) await load()
      fail(e)
      return false
    } finally {
      setBusy(false)
    }
  }

  const publish = (next: unknown, done: string) => save('/admin/settings', 'PUT', next, done)
  const [token] = useState(() => /^#clave=([\w-]{20,60})$/.exec(location.hash)?.[1])

  if (token) return <NewKey slug={slug} token={token} />
  if (signedOut) return <Login slug={slug} entered={load} setup={setup} />
  if (!data)
    return (
      <p className="loading" role="status">
        {error || 'Cargando panel…'}
      </p>
    )
  function navigate(t: Tab, alert = false) {
    setTab(t)
    setMenu(false)
    setLow(alert)
    setNotice('')
    setError('')
    window.scrollTo(0, 0)
  }
  return (
    <div className={'admin' + (menu ? ' expanded' : '')}>
      <aside>
        <div className="shopOwner">
          <img src={data.brand.logo} alt="" />
          <div>
            <strong>{data.brand.name}</strong>
            <small>Administración</small>
          </div>
          <button
            className="panelMenu"
            aria-label="Menú del panel"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
        </div>
        <nav aria-label="Panel">
          {tabs.map((t, i) => {
            const Icon = icons[i]
            return (
              <button key={t} aria-current={tab === t ? 'page' : undefined} onClick={() => navigate(t)}>
                <Icon size={18} />
                {t}
                {t === 'Pedidos' && data.orders.some((o) => o.status === 'Pendiente') && (
                  <span>{data.orders.filter((o) => o.status === 'Pendiente').length}</span>
                )}
              </button>
            )
          })}
        </nav>
        <a href={slug === 'forma' ? '/' : '/t/' + slug} target="_blank" rel="noreferrer">
          <ExternalLink size={17} /> Ver tienda
        </a>
        <button
          onClick={() =>
            request(base + '/logout', 'POST').then(() => {
              setData(undefined)
              setSignedOut(true)
              setError('')
            }, fail)
          }
        >
          <LogOut size={17} /> Salir
        </button>
      </aside>
      <main>
        <div className="headingRow">
          <div>
            <small>{tab === 'Resumen' ? 'Panel de control' : data.brand.name}</small>
            <h1>{tab}</h1>
          </div>
          <div className="adminActions">
            {['Resumen', 'Pedidos', 'Productos', 'Solicitudes', 'Correos'].includes(tab) && (
              <button
                className="refresh"
                title="Actualizar datos"
                aria-label="Actualizar datos"
                disabled={busy}
                onClick={async () => {
                  setBusy(true)
                  setNotice('')
                  await load()
                  setBusy(false)
                }}
              >
                <RotateCw size={18} />
              </button>
            )}
            <a
              className="viewStore"
              href={slug === 'forma' ? '/' : '/t/' + slug}
              target="_blank"
              rel="noreferrer"
            >
              Ver tienda <ArrowUpRight size={16} />
            </a>
          </div>
        </div>
        <p className="status" role="status">
          {notice}
        </p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {tab === 'Resumen' && (
          <Summary data={data} go={navigate} restock={() => navigate('Productos', true)} />
        )}
        {tab === 'Productos' && (
          <Products initialLow={low} data={data} save={save} busy={busy} base={base} error={error} />
        )}
        {tab === 'Pedidos' && <Orders orders={data.orders} save={save} busy={busy} />}
        {tab === 'Categorías' && (
          <Categories
            key={data.settings.version}
            settings={data.settings}
            publish={publish}
            busy={busy}
          />
        )}
        {tab === 'Cupones' && (
          <Coupons key={data.settings.version} settings={data.settings} publish={publish} busy={busy} />
        )}
        {tab === 'Ajustes' && (
          <>
            <StoreSettings
              key={data.settings.version}
              settings={data.settings}
              publish={publish}
              busy={busy}
              ready={data.ready}
            />
            <Password base={base} />
          </>
        )}
        {tab === 'Solicitudes' && <Requests data={data} save={save} busy={busy} />}
        {tab === 'Correos' && <Mails data={data} />}
        {tab === 'Identidad' && (
          <Identity key={data.brand.version} brand={data.brand} save={save} busy={busy} base={base} />
        )}
      </main>
    </div>
  )
}

function Login({ slug, entered, setup }: { setup: boolean; slug: string; entered: () => void }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [visible, setVisible] = useState(false)
  const [sent, setSent] = useState('')
  async function recover(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    try {
      const data = Object.fromEntries(new FormData(e.currentTarget))
      await request(`/api/store/${slug}/forgot`, 'POST', data)
      setSent('Si es el correo del comercio, enviamos un enlace que dura 30 minutos.')
    } catch (failure) {
      setSent((failure as Error).message)
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const fields = new FormData(e.currentTarget)
      const key = fields.get('key')
      if (setup && key !== fields.get('confirm')) {
        setError('Las claves no coinciden.')
        return
      }
      await request('/api/store/' + slug + (setup ? '/setup' : '/login'), 'POST', { key })
      entered()
    } catch (failure) {
      setError((failure as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="login signIn">
      <section className="loginPhoto">{demo.on && <img alt="" src="/media/sala.webp" />}</section>
      <div className="signInner">
        <a className="backStore" href={slug === 'forma' ? '/' : '/t/' + slug}>
          Ver tienda <ArrowUpRight size={16} />
        </a>
        <form onSubmit={submit}>
          <div className="access">
            <LockKeyhole size={16} /> Administración · {slug}
          </div>
          <h1>{setup ? 'Creá tu acceso' : 'Panel de tu tienda'}</h1>
          <p>
            {setup
              ? 'Definí la primera clave de Forma en este equipo. Guardala para volver a ingresar.'
              : 'Ingresá tu clave para administrar la tienda.'}
          </p>
          <div>
            <label htmlFor="access-key">{setup ? 'Nueva clave' : 'Clave de acceso'}</label>
            <div className="passField">
              <input
                id="access-key"
                name="key"
                minLength={setup ? 10 : undefined}
                maxLength={100}
                type={visible ? 'text' : 'password'}
                required
                autoComplete={setup ? 'new-password' : 'current-password'}
                autoFocus
              />
              <button
                type="button"
                aria-label={visible ? 'Ocultar clave' : 'Mostrar clave'}
                onClick={() => setVisible(!visible)}
              >
                {visible ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>
          {setup && (
            <label>
              Repetí la clave
              <input
                required
                name="confirm"
                type="password"
                minLength={10}
                maxLength={100}
                autoComplete="new-password"
              />
              <span className="hint">Usá al menos 10 caracteres.</span>
            </label>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="primary" disabled={busy}>
            {busy ? 'Verificando…' : setup ? 'Crear clave y entrar' : 'Entrar'}
          </button>
        </form>
        {!setup && (
          <details>
            <summary>Olvidé la clave</summary>
            <form onSubmit={recover}>
              <label>
                Correo del comercio
                <input name="email" type="email" required />
              </label>
              <button className="link">Enviar enlace</button>
              <p role="status">{sent}</p>
            </form>
          </details>
        )}
      </div>
    </main>
  )
}

function NewKey({ slug, token }: { slug: string; token: string }) {
  const [state, setState] = useState('')
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    try {
      const data = { ...Object.fromEntries(new FormData(e.currentTarget)), token }
      await request(`/api/store/${slug}/reset`, 'POST', data)
      location.replace('/admin/' + slug)
    } catch (failure) {
      setState((failure as Error).message)
    }
  }
  return (
    <main className="login">
      <form onSubmit={submit}>
        <h1>Nueva clave</h1>
        <label>
          Clave nueva (10 caracteres o más)
          <input name="password" type="password" required minLength={10} autoComplete="new-password" />
        </label>
        <p role="alert">{state}</p>
        <button className="primary">Guardar clave</button>
      </form>
    </main>
  )
}

/** A leading quote stops spreadsheets from running buyer text as a formula. */
const cell = (value: unknown) => {
  const text = String(value ?? '')
  return '"' + (/^[=+\-@\t\r]/.test(text) ? "'" + text : text).replaceAll('"', '""') + '"'
}
function exportOrders(orders: Order[]) {
  const head =
    'Pedido,Fecha,Estado,Entrega,Pago,Pagado,Total,Nombre,Correo,Teléfono,Dirección,CP,Detalle'
  const rows = orders.map((o) => {
    const c = o.customer
    return [
      o.ref.slice(0, 8).toUpperCase(),
      o.created,
      o.status,
      o.delivery === 'pickup' ? 'Retiro' : 'Envío',
      o.payment ? payMethods[o.payment.method] : '',
      o.payment?.paid ? 'Sí' : 'No',
      o.total,
      c?.name,
      c?.email,
      c?.phone,
      c ? [c.street, c.city].filter(Boolean).join(', ') : '',
      c?.zip,
      o.items.map((i) => `${i.qty} x ${i.name}${i.option ? ` (${i.option})` : ''}`).join('; '),
    ]
      .map(cell)
      .join(',')
  })
  const url = URL.createObjectURL(
    new Blob(['\ufeff' + [head, ...rows].join('\r\n')], { type: 'text/csv' }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = 'pedidos.csv'
  link.click()
  URL.revokeObjectURL(url)
}

function Requests({ data, save, busy }: { data: AdminData; save: Save; busy: boolean }) {
  if (!data.withdrawals.length) return <p>No hay solicitudes de arrepentimiento.</p>
  return (
    <ul className="orders">
      {data.withdrawals.map((w) => (
        <li key={w.code}>
          <header>
            <strong>{w.code}</strong>
            <span className="badge">{w.done ? 'Resuelta' : 'Pendiente'}</span>
          </header>
          <p>
            {w.name} · <a href={'mailto:' + w.email}>{w.email}</a> · pedido {w.order}
            <br />
            {w.message}
          </p>
          {!w.done && (
            <button
              disabled={busy}
              onClick={() => save('/admin/withdrawal', 'PATCH', { code: w.code }, 'Solicitud resuelta.')}
            >
              Marcar resuelta
            </button>
          )}
        </li>
      ))}
    </ul>
  )
}

function Mails({ data }: { data: AdminData }) {
  return (
    <>
      {!data.ready.mail && (
        <p className="hint">
          El envío automático no está conectado: los correos quedan en esta lista. Para enviarlos, el
          servidor necesita RESEND_API_KEY y MAIL_FROM.
        </p>
      )}
      {!data.mails.length && <p>Todavía no hay correos.</p>}
      <ul className="orders">
        {data.mails.map((m) => (
          <li key={m.id}>
            <header>
              <strong>{m.subject}</strong>
              <span className="badge">{m.sent ? 'Enviado' : 'En espera'}</span>
            </header>
            <p>{m.to}</p>
          </li>
        ))}
      </ul>
    </>
  )
}

const blank: Product = {
  id: '',
  name: '',
  category: '',
  image: '',
  description: '',
  material: '',
  size: '',
  price: 0,
  stock: 0,
  active: true,
  featured: false,
  fresh: true,
  version: 0,
}

function Products({
  initialLow,
  data,
  save,
  busy,
  base,
  error,
}: {
  initialLow: boolean
  data: AdminData
  save: Save
  busy: boolean
  base: string
  error: string
}) {
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Product>()
  const [stock, setStock] = useState(initialLow ? 'low' : '')
  const [category, setCategory] = useState('')
  const [sort, setSort] = useState('')
  const [quick, setQuick] = useState<Product>()
  const [importing, setImporting] = useState(false)
  const list = data.products.filter(
    (p) =>
      normal(p.name + ' ' + p.category + ' ' + p.material).includes(normal(query)) &&
      (!category || category === p.category) &&
      (!stock ||
        (stock === 'low' && p.active && p.stock <= lowStock) ||
        (stock === 'out' && p.stock === 0) ||
        (stock === 'hidden' && !p.active) ||
        (stock === 'featured' && p.featured && p.active)),
  )
  if (sort)
    list.sort((a, b) =>
      sort === 'stock'
        ? a.stock - b.stock
        : sort === 'desc'
          ? b.price - a.price
          : sort === 'asc'
            ? a.price - b.price
            : a.name.localeCompare(b.name, 'es'),
    )
  return (
    <>
      <div className="bar">
        <label className="field">
          <Search size={18} />
          <input
            type="search"
            aria-label="Buscar productos"
            placeholder="Buscar por nombre o categoría"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <button
          className="primary"
          onClick={() => setEditing({ ...blank, category: data.settings.categories[0].name })}
        >
          <Plus size={18} /> Nuevo producto
        </button>
        <button className="textBtn" onClick={() => setImporting(true)}>
          Cargar planilla
        </button>
      </div>
      <div className="filterRow">
        <select
          aria-label="Filtrar categoría"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">Todas las categorías</option>
          {data.settings.categories.map((c) => (
            <option key={c.name}>{c.name}</option>
          ))}
        </select>
        <select aria-label="Filtrar estado" value={stock} onChange={(e) => setStock(e.target.value)}>
          <option value="">Todos los estados</option>
          <option value="low">Para reponer</option>
          <option value="out">Sin stock</option>
          <option value="hidden">Ocultos</option>
          <option value="featured">Destacados</option>
        </select>
        <select aria-label="Ordenar productos" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="">Orden original</option>
          <option value="name">Nombre A–Z</option>
          <option value="asc">Menor precio</option>
          <option value="desc">Mayor precio</option>
          <option value="stock">Menor stock</option>
        </select>
        <small>
          {list.length} de {data.products.length}
        </small>
      </div>
      {importing && (
        <Modal title="Carga masiva" close={() => setImporting(false)}>
          <Import
            data={data}
            base={base}
            busy={busy}
            save={async (rows, done) => {
              const ok = await save('/admin/import', 'POST', { rows }, done)
              if (ok) setImporting(false)
              return ok
            }}
          />
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </Modal>
      )}
      {quick && (
        <Modal title="Precio y stock" close={() => setQuick(undefined)}>
          <QuickEdit
            p={quick}
            error={error}
            busy={busy}
            save={async (next) => {
              if (await save('/admin/product', 'PUT', next, 'Precio y stock actualizados.'))
                setQuick(undefined)
            }}
          />
        </Modal>
      )}
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Producto</th>
              <th>Categoría</th>
              <th>Precio</th>
              <th>Stock</th>
              <th>Estado</th>
              <th aria-label="Editar" />
            </tr>
          </thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id}>
                <td>
                  <button className="open" onClick={() => setEditing(p)}>
                    <ProductPhoto productId={p.id} src={p.image} alt="" loading="lazy" />
                    {p.name}
                  </button>
                </td>
                <td>{p.category}</td>
                <td>{money(p.price)}</td>
                <td className={p.stock <= lowStock ? 'warn' : ''}>{p.stock}</td>
                <td>
                  <span className={'pill ' + (!p.active ? 'hidden' : p.featured ? 'star' : '')}>
                    {p.active ? (p.featured ? 'Destacado' : 'Publicado') : 'Oculto'}
                  </span>
                </td>
                <td>
                  <button
                    title="Precio y stock"
                    className="quickChange"
                    aria-label={'Precio y stock · ' + p.id}
                    onClick={() => setQuick(p)}
                  >
                    <SlidersHorizontal size={17} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!list.length && <p>No hay productos con esa búsqueda.</p>}
      {editing && (
        <Modal
          title={editing.id ? 'Editar producto' : 'Nuevo producto'}
          close={() => setEditing(undefined)}
        >
          <ProductForm
            product={editing}
            categories={data.settings.categories}
            base={base}
            busy={busy}
            error={error}
            submit={async (p) => {
              const ok = await save('/admin/product', 'PUT', p, 'Producto guardado.')
              if (ok) setEditing(undefined)
            }}
            remove={async () => {
              if (!confirm(`¿Eliminar «${editing.name}»? No se puede deshacer.`)) return
              const gone = { id: editing.id, version: editing.version }
              if (await save('/admin/product', 'DELETE', gone, 'Producto eliminado.'))
                setEditing(undefined)
            }}
          />
        </Modal>
      )}
    </>
  )
}

function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div className="sheet">
        <div className="sheetTop">
          <span />
          <button className="icon" aria-label="Cerrar" onClick={close}>
            <X />
          </button>
        </div>
        <h2>{title}</h2>
        {children}
      </div>
    </dialog>
  )
}

function Upload({
  label,
  base,
  value,
  change,
}: {
  label: string
  base: string
  value: string
  change: (path: string) => void
}) {
  const [state, setState] = useState('')
  async function upload(file?: File) {
    if (!file) return
    if (file.size > 25 * 1024 * 1024) return setState('La imagen debe pesar menos de 25 MB.')
    setState('Optimizando y subiendo…')
    try {
      const small = await shrink(file)
      change((await request<{ image: string }>(base + '/admin/photo', 'POST', small)).image)
      setState('')
    } catch (e) {
      setState((e as Error).message)
    }
  }
  return (
    <div className="upload">
      {value ? <img src={value} alt="Vista previa" /> : <span className="placeholder" />}
      <label>
        <ImagePlus size={18} /> {label}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => upload(e.target.files?.[0])}
        />
      </label>
      <p role="status">{state}</p>
    </div>
  )
}

function ProductForm({
  product,
  categories,
  base,
  busy,
  error,
  submit,
  remove,
}: {
  remove: () => void
  product: Product
  categories: CategoryDef[]
  base: string
  busy: boolean
  error: string
  submit: (p: Product) => void
}) {
  const [draft, setDraft] = useState(product)
  const set = (change: Partial<Product>) => setDraft((d) => ({ ...d, ...change }))
  const variants = draft.variants ?? []
  const images = draft.images ?? []
  const option = (i: number, change: Partial<Variant>) =>
    set({ variants: variants.map((v, n) => (n === i ? { ...v, ...change } : v)) })
  const text = (key: 'name' | 'material' | 'size', label: string) => (
    <label>
      {label}
      <input
        required
        maxLength={80}
        value={draft[key]}
        onChange={(e) => set({ [key]: e.target.value })}
      />
    </label>
  )
  const flag = (key: 'active' | 'featured' | 'fresh', label: string) => (
    <label className="check">
      <input type="checkbox" checked={draft[key]} onChange={(e) => set({ [key]: e.target.checked })} />
      {label}
    </label>
  )
  return (
    <form
      className="editor"
      onSubmit={(e) => {
        e.preventDefault()
        submit(draft)
      }}
    >
      <Upload label="Subir foto" base={base} value={draft.image} change={(image) => set({ image })} />
      {text('name', 'Nombre')}
      <label>
        Categoría
        <select value={draft.category} onChange={(e) => set({ category: e.target.value })}>
          {categories.map((c) => (
            <option key={c.name}>{c.name}</option>
          ))}
        </select>
      </label>
      <div className="pair">
        <label>
          Precio en pesos
          <input
            type="number"
            required
            min={1}
            max={999999999}
            step={1}
            value={draft.price || ''}
            onChange={(e) => set({ price: Number(e.target.value) })}
          />
        </label>
        <label>
          Stock
          <input
            type="number"
            required
            min={0}
            max={1000000}
            step={1}
            disabled={variants.length > 0}
            value={variants.length ? variants.reduce((n, v) => n + v.stock, 0) : draft.stock}
            onChange={(e) => set({ stock: Number(e.target.value) })}
          />
        </label>
      </div>
      <label>
        Precio anterior, para mostrar la oferta (opcional)
        <input
          type="number"
          min={0}
          max={999999999}
          value={draft.compareAt || ''}
          onChange={(e) => set({ compareAt: Number(e.target.value) })}
        />
      </label>
      <fieldset>
        <legend>Talles, colores o medidas</legend>
        {variants.map((v, i) => (
          <div className="row" key={i}>
            <label>
              Opción
              <input
                required
                maxLength={30}
                value={v.label}
                onChange={(e) => option(i, { label: e.target.value })}
              />
            </label>
            <label>
              Unidades
              <input
                type="number"
                required
                min={0}
                value={v.stock}
                onChange={(e) => option(i, { stock: Number(e.target.value) })}
              />
            </label>
            <button
              type="button"
              className="link"
              aria-label={'Quitar opción ' + v.label}
              onClick={() => set({ variants: variants.filter((_, n) => n !== i) })}
            >
              Quitar
            </button>
          </div>
        ))}
        <button
          type="button"
          className="link"
          disabled={variants.length >= 30}
          onClick={() => set({ variants: [...variants, { id: '', label: '', stock: 0 }] })}
        >
          Agregar opción
        </button>
      </fieldset>
      <fieldset>
        <legend>Más fotos (hasta 6)</legend>
        {images.map((src, i) => (
          <div className="upload" key={src}>
            <img src={src} alt={'Foto adicional ' + (i + 1)} />
            <button
              type="button"
              className="link"
              onClick={() => set({ images: images.filter((x) => x !== src) })}
            >
              Quitar foto
            </button>
          </div>
        ))}
        {images.length < 6 && (
          <Upload
            label="Agregar foto"
            base={base}
            value=""
            change={(image) => set({ images: [...images, image] })}
          />
        )}
      </fieldset>
      {text('material', 'Material')}
      {text('size', 'Medidas')}
      <label>
        Descripción
        <textarea
          required
          maxLength={800}
          rows={4}
          value={draft.description}
          onChange={(e) => set({ description: e.target.value })}
        />
      </label>
      {flag('active', 'Publicado en la tienda')}
      {flag('featured', 'Destacado en la portada')}
      {flag('fresh', 'Marcado como nuevo')}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="primary" disabled={busy || !draft.image}>
        Guardar producto
      </button>
      {!draft.image && <p className="hint">Subí una foto para poder guardar.</p>}
      {product.id && (
        <button type="button" className="link" disabled={busy} onClick={remove}>
          Eliminar producto
        </button>
      )}
    </form>
  )
}

function Orders({ orders, save, busy }: { orders: Order[]; save: Save; busy: boolean }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const shown = orders.filter(
    (o) =>
      (!filter ||
        (filter === 'unpaid' ? o.status !== 'Cancelado' && !o.payment?.paid : filter === o.status)) &&
      normal(
        [o.ref, o.customer?.name, o.customer?.email, ...o.items.map((i) => i.name)].join(' '),
      ).includes(normal(query).replace(/^#/, '')),
  )
  if (!orders.length) return <p>Todavía no hay pedidos. Hacé una compra de prueba desde la tienda.</p>
  return (
    <>
      <div className="bar">
        <label className="field">
          <Search size={18} />
          <input
            aria-label="Buscar pedidos"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            type="search"
            placeholder="Pedido, cliente o producto"
          />
        </label>
        <select aria-label="Filtrar pedidos" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">Todos los estados</option>
          <option value="unpaid">Sin cobrar</option>
          {['Pendiente', 'En preparación', 'Enviado', 'Entregado', 'Cancelado'].map((x) => (
            <option key={x} value={x}>
              Estado · {x}
            </option>
          ))}
        </select>
        <button className="textBtn" disabled={!shown.length} onClick={() => exportOrders(shown)}>
          <Download size={17} />
          Exportar CSV ({shown.length})
        </button>
      </div>
      {!shown.length && <p>No hay pedidos con esos filtros.</p>}
      <ul className="orders">
        {shown.map((o) => {
          const c = o.customer
          return (
            <li key={o.ref}>
              <header>
                <strong>#{o.ref.slice(0, 8).toUpperCase()}</strong>
                <time dateTime={o.created}>
                  {new Date(o.created).toLocaleString('es-AR', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </time>
                <span className={'badge ' + (o.status === 'Cancelado' ? 'off' : '')}>{o.status}</span>
                <strong>{money(o.total)}</strong>
              </header>
              <p>
                {o.items
                  .map((i) => `${i.qty} × ${i.name}${i.option ? ` (${i.option})` : ''}`)
                  .join(' · ')}{' '}
                — {o.delivery === 'pickup' ? 'Retiro' : 'Envío'}
                {o.coupon && ` · cupón ${o.coupon}`}
              </p>
              {c && (
                <p>
                  {c.name} · <a href={'mailto:' + c.email}>{c.email}</a> · {c.phone}
                  {o.delivery === 'shipping' && (
                    <>
                      <br />
                      {c.street}, {c.city} (CP {c.zip})
                    </>
                  )}
                  {c.notes && (
                    <>
                      <br />
                      {c.notes}
                    </>
                  )}
                </p>
              )}
              {o.payment && (
                <p>
                  {payMethods[o.payment.method]}: {o.payment.paid ? 'pagado' : 'pendiente'}
                </p>
              )}
              <div>
                {o.payment && o.status !== 'Cancelado' && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      save(
                        '/admin/order',
                        'PATCH',
                        { ref: o.ref, paid: !o.payment!.paid },
                        'Pago actualizado.',
                      )
                    }
                  >
                    {o.payment.paid ? 'Quitar pago' : 'Registrar pago'}
                  </button>
                )}
                {nextStages(o.status, o.delivery).map((s) => (
                  <button
                    key={s}
                    disabled={busy}
                    aria-label={
                      (s === 'Cancelado' ? 'Cancelar' : 'Marcar ' + s) + ' · pedido ' + o.ref.slice(0, 8)
                    }
                    onClick={() =>
                      (s !== 'Cancelado' ||
                        confirm('¿Cancelar este pedido y devolver las piezas al stock?')) &&
                      save('/admin/order', 'PATCH', { ref: o.ref, status: s }, 'Pedido actualizado.')
                    }
                  >
                    {s === 'Cancelado' ? 'Cancelar pedido' : 'Marcar ' + s.toLocaleLowerCase('es')}
                  </button>
                ))}
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}

function Identity({
  brand,
  save,
  busy,
  base,
}: {
  brand: Brand
  save: Save
  busy: boolean
  base: string
}) {
  const [draft, setDraft] = useState(brand)
  const set = (change: Partial<Brand>) => setDraft((d) => ({ ...d, ...change }))
  const text = (key: 'name' | 'label' | 'first' | 'second', label: string, max: number) => (
    <label>
      {label}
      <input
        required
        maxLength={max}
        value={draft[key]}
        onChange={(e) => set({ [key]: e.target.value })}
      />
    </label>
  )
  return (
    <div className="identityGrid">
      <form
        className="editor identity"
        onSubmit={(e) => {
          e.preventDefault()
          save('/admin/brand', 'PUT', draft, 'Identidad publicada.')
        }}
      >
        {text('name', 'Nombre de la tienda', 24)}
        <label>
          Color de marca (tonos oscuros)
          <input type="color" value={draft.accent} onChange={(e) => set({ accent: e.target.value })} />
        </label>
        {text('label', 'Etiqueta de portada', 32)}
        {text('first', 'Título, primera línea', 18)}
        {text('second', 'Título, segunda línea', 18)}
        <label>
          Sobre la tienda
          <textarea
            required
            rows={5}
            maxLength={800}
            value={draft.about}
            onChange={(e) => set({ about: e.target.value })}
          />
        </label>
        <Upload label="Cambiar logo" base={base} value={draft.logo} change={(logo) => set({ logo })} />
        <Upload
          label="Foto de portada propia"
          base={base}
          value={draft.cover}
          change={(cover) => set({ cover })}
        />
        {draft.cover && (
          <button type="button" className="link" onClick={() => set({ cover: '' })}>
            Volver a la portada original
          </button>
        )}
        <button className="primary" disabled={busy}>
          Publicar cambios
        </button>
      </form>
      <BrandPreview brand={draft} />
    </div>
  )
}
