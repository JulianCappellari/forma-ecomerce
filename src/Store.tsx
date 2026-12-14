import { ProductPhoto } from './ProductPhoto.tsx'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  Heart,
  Menu,
  Search,
  ShoppingBag,
  X,
  Truck,
  User,
  MessageCircle,
  RefreshCcw,
  Store,
} from 'lucide-react'
import { gsap } from 'gsap'
import { Flip } from 'gsap/Flip'
import { wall } from './walls.ts'
import { brand, byId, settings, loadStore, money, products, demo, type StoreData } from './catalog.ts'
import { request } from './api.ts'
import { useShop } from './useShop.ts'
import { Bag } from './Bag.tsx'
import { Hero, Collections } from './Showroom.tsx'
import { Catalog, Detail, Finder } from './Products.tsx'
import { Corner, canCompose } from './Corner.tsx'
import { Account, Legal, Reset, Track, Withdraw } from './Help.tsx'

type Panel =
  | 'Bolsa'
  | 'Buscar'
  | 'Favoritos'
  | 'Menú'
  | 'Nosotros'
  | 'Ayuda'
  | 'Producto'
  | 'Cuenta'
  | 'Seguimiento'
  | 'Arrepentimiento'
  | 'Términos'
  | 'Privacidad'
  | 'Contraseña'
const rooms = () => settings.categories.map((c) => c.name)
function getRoute() {
  const routes = ['inicio', 'tienda', ...rooms(), 'Novedades', 'Colecciones', 'Rincón']
  try {
    const value = decodeURIComponent(location.hash.slice(1))
    return routes.includes(value) ? value : 'inicio'
  } catch {
    return 'inicio'
  }
}

function Brand() {
  return (
    <a className="brand" href="#inicio" aria-label={brand.name + ' · Inicio'}>
      <img src={brand.logo} width="37" height="34" alt="" />
      {brand.name.toLocaleUpperCase('es-AR')}
    </a>
  )
}

const present = () => rooms().filter((c) => products.some((p) => p.category === c))
/** The reset link sent by email carries its token in the fragment, which never reaches the server. */
const resetToken = () => /^#clave=([\w-]{20,60})$/.exec(location.hash)?.[1] ?? ''

function Departments() {
  const list = present()
  const [active, setActive] = useState(list[0])
  const cover = (c: string) => products.find((p) => p.category === c)!
  if (!active) return null
  return (
    <section
      className="index"
      aria-labelledby="departments"
      ref={(el) => el?.style.setProperty('--room', wall(active))}
    >
      <h2 id="departments">Recorré la casa</h2>
      <ul>
        {list.map((c) => (
          <li key={c} className={c === active ? 'on' : undefined}>
            <a href={'#' + c} onPointerEnter={() => setActive(c)} onFocus={() => setActive(c)}>
              {c}
              <small>{products.filter((p) => p.category === c).length} piezas</small>
              <ProductPhoto
                loading="lazy"
                alt=""
                productId={cover(c).id}
                src={cover(c).image}
                width="64"
                height="64"
              />
            </a>
          </li>
        ))}
      </ul>
      <figure aria-hidden="true">
        <ProductPhoto
          key={active}
          loading="lazy"
          alt=""
          productId={cover(active).id}
          src={cover(active).image}
          width="617"
          height="772"
        />
      </figure>
    </section>
  )
}

export default function StorePage({ slug }: { slug: string }) {
  const [version, setVersion] = useState(0)
  const [error, setError] = useState('')
  async function load() {
    const data = await request<StoreData>('/api/store/' + slug)
    loadStore(data)
    document.title = data.brand.name + ' — Tienda'
    document.documentElement.style.setProperty('--accent', data.brand.accent)
    setVersion((n) => n + 1)
  }
  useEffect(() => {
    load().catch((e: Error) => setError(e.message))
  }, [])
  if (error && !version)
    return (
      <main className="loading">
        <p role="alert">{error}</p>
        <a className="primary" href="/">
          Ir a la tienda principal
        </a>
      </main>
    )
  if (!version) return <p className="loading">Cargando…</p>
  return <App slug={slug} reload={load} />
}

function Links({ open }: { open: (p: Panel) => void }) {
  return (
    <>
      <a href="#Novedades">Novedades</a>
      <a href="#Colecciones">Colecciones</a>
      {canCompose() && <a href="#Rincón">Armá tu rincón</a>}
      <button onClick={() => open('Nosotros')}>Nosotros</button>
    </>
  )
}

function Drawer({
  panel,
  back,
  close,
  busy,
  room,
  children,
}: {
  room?: string
  panel: Panel
  back?: () => void
  close: () => void
  busy: boolean
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  useLayoutEffect(() => {
    const el = ref.current!
    el.scrollTop = 0
    el.querySelector<HTMLElement>(panel === 'Buscar' ? '[data-search]' : '.close')?.focus()
  }, [panel])
  return (
    <dialog
      ref={ref}
      aria-label={panel}
      className={panel === 'Producto' ? 'ficha' : undefined}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
      onClick={(e) => {
        if (e.target === ref.current && !busy) close()
      }}
    >
      <div className="sheet">
        <div className="sheetTop">
          {back ? (
            <button className="icon" aria-label="Volver" onClick={back}>
              <ArrowLeft />
            </button>
          ) : (
            <span />
          )}
          <button className="icon close" aria-label="Cerrar" disabled={busy} onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

function App({ slug, reload }: { slug: string; reload: () => Promise<void> }) {
  const shop = useShop(slug)
  const [route, setRoute] = useState(getRoute)
  const [token] = useState(resetToken)
  const linked = /\/p\/([\w-]+)$/.exec(location.pathname)?.[1] ?? ''
  const [panel, setPanel] = useState<Panel | undefined>(
    token ? 'Contraseña' : byId.has(linked) ? 'Producto' : undefined,
  )
  const [item, setItem] = useState(linked)
  const [previous, setPrevious] = useState<Panel>()
  const [busy, setBusy] = useState(false)
  const menu = useRef<HTMLDetailsElement>(null)
  const flight = useRef<Flip.FlipState | null>(null)
  const count = shop.bag.lines.reduce((n, l) => n + l.qty, 0)
  function close() {
    setPanel(undefined)
    setPrevious(undefined)
  }
  function show(id: string) {
    const source = panel ? null : document.querySelector(`.card img[data-flip-id="${id}"]`)
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    flight.current = source && !still ? Flip.getState(source) : null
    setPrevious(panel)
    setItem(id)
    setPanel('Producto')
  }
  const home = slug === 'forma' ? '/' : '/t/' + slug
  const productPath = (slug === 'forma' ? '' : '/t/' + slug) + '/p/' + item
  // Each open piece has its own address, so it can be shared.
  useEffect(() => {
    const path = panel === 'Producto' ? productPath : home
    if (location.pathname !== path || token)
      history.replaceState(null, '', path + (resetToken() ? '' : location.hash))
  }, [panel, item])
  useEffect(() => {
    function navigate() {
      setRoute(getRoute())
      if (!busy) close()
      window.scrollTo(0, 0)
      document.querySelector('main')?.focus({ preventScroll: true })
    }
    function click(e: MouseEvent) {
      const target = e.target as Element
      if (!menu.current?.contains(target) || target.closest('a')) menu.current?.removeAttribute('open')
      if (target.closest('a')?.hash === location.hash && location.hash) navigate()
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape' && menu.current?.open) {
        menu.current.open = false
        menu.current.querySelector('summary')?.focus()
      }
    }
    window.addEventListener('hashchange', navigate)
    document.addEventListener('click', click)
    document.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('hashchange', navigate)
      document.removeEventListener('click', click)
      document.removeEventListener('keydown', key)
    }
  }, [busy])

  // Category pages are painted with that room's colour; the hero sets its own on the home page.
  useEffect(() => {
    const root = document.documentElement.style
    if (rooms().includes(route)) root.setProperty('--wall', wall(route))
    else if (route !== 'inicio') root.removeProperty('--wall')
  }, [route])

  return (
    <>
      <a
        className="skip"
        href="#contenido"
        onClick={(e) => {
          e.preventDefault()
          document.querySelector('main')?.focus()
        }}
      >
        Saltar al contenido
      </a>
      <header className="storeBar">
        <button className="icon mobile" aria-label="Menú" onClick={() => setPanel('Menú')}>
          <Menu />
        </button>
        <Brand />
        <nav aria-label="Principal">
          <details
            ref={menu}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false
            }}
          >
            <summary>
              Tienda <ChevronDown size={15} />
            </summary>
            <div>
              <a href="#tienda">
                Ver todo <ArrowUpRight size={17} />
              </a>
              {present().map((c) => (
                <a key={c} href={'#' + c}>
                  {c}
                </a>
              ))}
            </div>
          </details>
          <Links open={setPanel} />
        </nav>
        <div className="actions">
          <button className="icon wide" aria-label="Mi cuenta" onClick={() => setPanel('Cuenta')}>
            <User />
          </button>
          <button className="icon" aria-label="Buscar" onClick={() => setPanel('Buscar')}>
            <Search />
          </button>
          <button className="icon" aria-label="Favoritos" onClick={() => setPanel('Favoritos')}>
            <Heart fill={shop.favorites.length ? 'currentColor' : 'none'} />
          </button>
          <button
            className="icon cart"
            aria-label={'Bolsa, ' + count + ' productos'}
            onClick={() => setPanel('Bolsa')}
          >
            <ShoppingBag />
            <span>{count}</span>
          </button>
        </div>
      </header>
      <main id="contenido" tabIndex={-1}>
        {route === 'inicio' && <Hero show={show} />}
        {route === 'Rincón' && canCompose() ? (
          <Corner page slug={slug} shop={shop} show={show} />
        ) : route === 'Colecciones' ? (
          <Collections />
        ) : (
          <Catalog key={route} route={route} show={show} shop={shop} />
        )}
        {route === 'inicio' && canCompose() && <Corner slug={slug} shop={shop} show={show} />}
        {route === 'inicio' && <Departments />}
        <section className="benefits" aria-label="Servicios">
          {settings.shipping.delivery && (
            <button onClick={() => setPanel('Ayuda')}>
              <Truck />
              {settings.shipping.freeFrom
                ? 'Envío gratis desde ' + money(settings.shipping.freeFrom)
                : 'Envíos a domicilio'}
            </button>
          )}
          {settings.shipping.pickup && (
            <button onClick={() => setPanel('Ayuda')}>
              <Store />
              {settings.shipping.pickupLabel}
            </button>
          )}
          <button onClick={() => setPanel('Ayuda')}>
            <RefreshCcw />
            Cambios y devoluciones
          </button>
        </section>
      </main>
      <footer>
        <div className="wordmark" aria-hidden="true">
          {brand.name.toLocaleUpperCase('es-AR')}
        </div>
        <Brand />
        <a href="#tienda">Tienda</a>
        <button onClick={() => setPanel('Nosotros')}>Nosotros</button>
        <button onClick={() => setPanel('Ayuda')}>Envíos y cambios</button>
        <button onClick={() => setPanel('Seguimiento')}>Seguir mi pedido</button>
        <button onClick={() => setPanel('Cuenta')}>Mi cuenta</button>
        <button onClick={() => setPanel('Términos')}>Términos</button>
        <button onClick={() => setPanel('Privacidad')}>Privacidad</button>
        <button className="regret" onClick={() => setPanel('Arrepentimiento')}>
          Botón de arrepentimiento
        </button>
        {settings.contact.email && (
          <a href={'mailto:' + settings.contact.email}>{settings.contact.email}</a>
        )}
        {demo.on && <a href="/estudio">Quiero una tienda así</a>}
        <span>
          © {brand.name} {new Date().getFullYear()}
          {demo.on && ' · Tienda de demostración'}
        </span>
      </footer>
      {settings.contact.whatsapp && (
        <a
          className="whatsapp"
          href={'https://wa.me/' + settings.contact.whatsapp}
          target="_blank"
          rel="noreferrer"
          aria-label="Escribir por WhatsApp"
        >
          <MessageCircle />
        </a>
      )}
      {panel && (
        <Drawer
          panel={panel}
          busy={busy}
          close={close}
          back={panel === 'Producto' && previous ? () => setPanel(previous) : undefined}
        >
          {panel === 'Menú' && (
            <nav className="mobileNav">
              <a href="#tienda">Toda la tienda</a>
              {present().map((c) => (
                <a key={c} href={'#' + c}>
                  {c}
                </a>
              ))}
              <Links open={setPanel} />
              <button onClick={() => setPanel('Cuenta')}>Mi cuenta</button>
              <button onClick={() => setPanel('Seguimiento')}>Seguir mi pedido</button>
            </nav>
          )}
          {(panel === 'Buscar' || panel === 'Favoritos') && (
            <Finder shop={shop} saved={panel === 'Favoritos'} show={show} close={close} />
          )}
          {panel === 'Producto' && byId.has(item) && (
            <Detail
              key={item}
              shop={shop}
              p={byId.get(item)!}
              from={flight}
              show={setItem}
              url={location.origin + productPath}
              added={() => setPanel('Bolsa')}
            />
          )}
          {panel === 'Bolsa' && (
            <Bag slug={slug} reload={reload} shop={shop} close={close} busy={busy} setBusy={setBusy} />
          )}
          {panel === 'Cuenta' && <Account slug={slug} />}
          {panel === 'Seguimiento' && <Track slug={slug} />}
          {panel === 'Arrepentimiento' && <Withdraw slug={slug} />}
          {panel === 'Contraseña' && <Reset slug={slug} token={token} />}
          {panel === 'Términos' && <Legal title="Términos y condiciones" text="terms" />}
          {panel === 'Privacidad' && <Legal title="Política de privacidad" text="privacy" />}
          {panel === 'Nosotros' && (
            <>
              <h2>Somos {brand.name}</h2>
              {(demo.on || brand.cover) && (
                <img
                  className="about"
                  src={demo.on ? '/media/objetos-thumb.webp' : brand.cover}
                  alt={demo.on ? 'Cerámica y travertino' : brand.name}
                />
              )}
              <p className="about-text">{brand.about}</p>
              <a className="primary" href="#Colecciones" onClick={close}>
                Ver colecciones <ArrowRight />
              </a>
            </>
          )}
          {panel === 'Ayuda' && (
            <>
              <h2>Envíos y cambios</h2>
              {demo.on && (
                <p className="notice">
                  Condiciones de ejemplo. Esta tienda de demostración no realiza cobros ni envíos reales.
                </p>
              )}
              {settings.shipping.delivery && (
                <>
                  <h3>Envío a domicilio</h3>
                  <p>
                    Tarifa general {money(settings.shipping.price)}
                    {settings.shipping.freeFrom
                      ? ', sin cargo desde ' + money(settings.shipping.freeFrom)
                      : ''}
                    .
                  </p>
                  {settings.shipping.zones.map((z) => (
                    <p key={z.name}>
                      {z.name} (CP {z.from} a {z.to}): {money(z.price)}
                    </p>
                  ))}
                </>
              )}
              {settings.shipping.pickup && (
                <>
                  <h3>{settings.shipping.pickupLabel}</h3>
                  <p>Sin costo. {settings.contact.address}</p>
                </>
              )}
              <h3>Cambios y devoluciones</h3>
              <p className="about-text">{settings.legal.returns}</p>
            </>
          )}
        </Drawer>
      )}
    </>
  )
}
