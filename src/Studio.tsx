import { ProductPhoto } from './ProductPhoto.tsx'
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { rooms, sceneUrl } from './collections.ts'
import type { StoreData } from './catalog.ts'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Menu,
  PencilLine,
  ShoppingBag,
} from 'lucide-react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { SplitText } from 'gsap/SplitText'
import Lenis from 'lenis'
import { request } from './api.ts'
import 'lenis/dist/lenis.css'
import './studio.css'

gsap.registerPlugin(ScrollTrigger, SplitText)

const accents = [
  ['Borravino', '#4a151b'],
  ['Petróleo', '#10414a'],
  ['Bosque', '#1f3a2a'],
  ['Cobalto', '#1c2f73'],
  ['Tinta', '#22221e'],
]
const views = [
  {
    image: 'tienda',
    title: 'La tienda por dentro',
    text: 'Portadas de ambiente donde cada pieza se toca y se compra. Catálogo con categorías, búsqueda, orden, favoritos y bolsa.',
    alt: 'Portada de la tienda de demostración con un sillón en un ambiente cálido',
  },
  {
    image: 'panel',
    title: 'Tu panel de control',
    text: 'Cargás productos con su foto, cambiás precios y stock, y seguís cada pedido hasta la entrega.',
    alt: 'Panel de administración con la lista de productos, precios y stock',
  },
  {
    image: 'marca',
    title: 'Tu identidad visual',
    text: 'Nombre, logo, color, textos y foto de portada se publican desde el panel.',
    alt: 'Formulario de identidad de marca en el panel',
  },
]

function useMotion() {
  const root = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const media = gsap.matchMedia(root)
    media.add('(prefers-reduced-motion: no-preference)', () => {
      const lenis = new Lenis({ anchors: true })
      lenis.on('scroll', ScrollTrigger.update)
      const tick = (time: number) => lenis.raf(time * 1000)
      gsap.ticker.add(tick)

      // autoSplit re-measures the lines when fonts load or the window changes width.
      const title = SplitText.create('.opening h1', {
        type: 'lines',
        mask: 'lines',
        autoSplit: true,
        onSplit: (split) =>
          gsap.from(split.lines, { yPercent: 105, duration: 1, ease: 'expo.out', stagger: 0.1 }),
      })
      return () => {
        gsap.ticker.remove(tick)
        lenis.destroy()
        title.revert()
      }
    })
    return () => media.revert()
  }, [])
  return root
}

export default function Studio() {
  const root = useMotion()
  const [name, setName] = useState('')
  const [accent, setAccent] = useState(accents[0][1])
  const [room, setRoom] = useState(rooms[0])
  const [screen, setScreen] = useState(0)
  const view = views[screen]
  const [catalog, setCatalog] = useState<StoreData | null | undefined>(null)
  const [offset, setOffset] = useState(0)
  function load() {
    setCatalog(null)
    request<StoreData>('/api/store/forma')
      .then(setCatalog)
      .catch(() => setCatalog(undefined))
  }
  useEffect(load, [])
  const all = room === rooms[0]
  const priority = all ? ['nube', 'ambar', 'torno'] : room.items
  const rank = (id: string) => (priority.includes(id) ? priority.indexOf(id) : priority.length)
  const items = (catalog?.products ?? [])
    .filter((p) => all || p.category === room.name)
    .sort((a, b) => rank(a.id) - rank(b.id))
  const destination = '/#' + (all || !items.length ? 'tienda' : room.name)
  const shown = name.trim() || 'Tu marca'
  useEffect(() => {
    document.title = 'Estudio Forma — Tiendas online a medida'
  }, [])
  return (
    <div
      className="studio"
      ref={(el) => {
        root.current = el
        el?.style.setProperty('--accent', accent)
      }}
    >
      <header className="studioBar">
        <a className="brand" href="/estudio">
          <img src="/marca.svg" alt="" width="34" height="31" />
          ESTUDIO FORMA
        </a>
        <a href="#recorrido">Cómo funciona</a>
        <a href="/">Tienda de muestra</a>
        <a className="pill" href="#contacto">
          Quiero mi tienda
        </a>
      </header>
      <main>
        <section className="opening" id="probar" aria-labelledby="openingTitle">
          <div className="controls">
            <h1 id="openingTitle">
              La tienda online de<span className="sr"> tu marca</span>
            </h1>
            <label className="nameLine">
              <input
                className="bigName"
                aria-label="Nombre de tu negocio"
                maxLength={24}
                value={name}
                ref={(el) =>
                  el?.style.setProperty('--fit', Math.min(21, 155 / Math.max(1, name.length)) + 'cqw')
                }
                onChange={(e) => setName(e.target.value)}
                placeholder="tu marca"
                autoComplete="organization"
                spellCheck={false}
              />
              <PencilLine aria-hidden="true" />
            </label>
            <p className="lead">
              Escribí el nombre de tu negocio y elegí un color y un rubro para ver tu tienda en vivo.
            </p>
            <div className="settingsRow">
              <fieldset>
                <legend>
                  Color <span>{accents.find(([, v]) => v === accent)?.[0]}</span>
                </legend>
                {accents.map(([label, color]) => (
                  <label key={color} className="swatch" title={label}>
                    <input
                      type="radio"
                      name="accent"
                      aria-label={label}
                      checked={accent === color}
                      onChange={() => setAccent(color)}
                    />
                    <span ref={(el) => el?.style.setProperty('--swatch', color)}>
                      {accent === color && <Check size={17} aria-hidden="true" />}
                    </span>
                  </label>
                ))}
              </fieldset>
              <label className="sector">
                Rubro
                <select
                  value={room.name}
                  onChange={(e) => {
                    setRoom(rooms.find((r) => r.name === e.target.value)!)
                    setOffset(0)
                  }}
                >
                  {rooms.map((r) => (
                    <option key={r.name}>{r.name}</option>
                  ))}
                </select>
                <ChevronDown size={18} aria-hidden="true" />
              </label>
            </div>
            <div className="cta">
              <a className="pill" href="#contacto">
                Quiero mi tienda <ArrowRight size={18} />
              </a>
              <a className="storeLink" href="/">
                Ver tienda de muestra <ArrowUpRight size={16} />
              </a>
            </div>
          </div>
          <div className="preview" role="region" aria-label="Vista previa">
            <div className="previewBar">
              <a href="/#Colecciones" aria-label="Ver colecciones de la tienda de muestra">
                <Menu size={19} aria-hidden="true" />
              </a>
              <strong>{shown.toLocaleUpperCase('es-AR')}</strong>
              <a href="/#tienda" aria-label="Comprar en la tienda de muestra">
                <ShoppingBag size={18} aria-hidden="true" />
              </a>
            </div>
            <a
              className="previewScene"
              href={destination}
              aria-label={
                'Lo nuevo en ' + room.name.toLocaleLowerCase('es-AR') + ' en la tienda de muestra'
              }
            >
              <img key={room.file} src={sceneUrl(room)} alt={room.alt} fetchPriority="high" />
              <span>
                Lo nuevo
                <br />
                en {room.name.toLocaleLowerCase('es-AR')}
              </span>
              <ArrowUpRight size={23} aria-hidden="true" />
            </a>
            <div className="previewGrid" aria-live="polite">
              {catalog === null ? (
                <p role="status">Cargando piezas…</p>
              ) : !catalog ? (
                <button onClick={load}>Volver a cargar las piezas</button>
              ) : !items.length ? (
                <a href="/#tienda">Ver el catálogo completo</a>
              ) : (
                <>
                  {items.length > 3 && (
                    <button
                      className="prevSample"
                      aria-label="Productos anteriores"
                      onClick={() => setOffset((offset + items.length - 3) % items.length)}
                    >
                      <ChevronLeft />
                    </button>
                  )}
                  {[...items.slice(offset), ...items.slice(0, offset)]
                    .slice(0, 3)
                    .map(({ id, name: label, image }) => (
                      <a
                        key={id}
                        href={'/p/' + id}
                        aria-label={'Ver ' + label + ' en la tienda de muestra'}
                      >
                        <ProductPhoto productId={id} src={image} alt="" width="168" height="168" />
                        <span>{label}</span>
                      </a>
                    ))}
                  {items.length > 3 && (
                    <button
                      className="nextSample"
                      aria-label="Productos siguientes"
                      onClick={() => setOffset((offset + 3) % items.length)}
                    >
                      <ChevronRight />
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </section>

        <section className="views" id="recorrido" aria-label="Qué incluye">
          <div className="tour">
            {views.map((v, i) => (
              <div key={v.image}>
                <h2>
                  <button aria-pressed={i === screen} onClick={() => setScreen(i)}>
                    {v.title} <ArrowRight size={22} aria-hidden="true" />
                  </button>
                </h2>
                {screen === i && <p>{v.text}</p>}
              </div>
            ))}
          </div>
          <a
            className="tourImage"
            href={'/media/estudio/' + view.image + '.webp'}
            target="_blank"
            rel="noreferrer"
            aria-label={'Ampliar en otra pestaña. ' + view.alt}
          >
            <img
              key={view.image}
              loading="lazy"
              src={'/media/estudio/' + view.image + '.webp'}
              alt={view.alt}
              width="1440"
              height="900"
            />
            <span>
              <Maximize2 size={17} /> Ampliar
            </span>
          </a>
        </section>

        <section className="scope">
          <h2>Claro desde el primer día</h2>
          <div>
            <h3>Ya funciona en la muestra</h3>
            <ul>
              {[
                'Diseño adaptado a celular, tablet y escritorio',
                'Catálogo, búsqueda, favoritos y bolsa',
                'Pedidos con control de stock',
                'Panel privado por tienda',
                'Identidad, categorías, envíos, cupones y textos editables',
                'Variantes con stock, seguimiento y cuentas de comprador',
                'Transferencia o efectivo, y métricas de ventas',
              ].map((x) => (
                <li key={x}>
                  <Check size={18} /> {x}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3>Se configura en tu proyecto</h3>
            <ul>
              {[
                'Cuenta de Mercado Pago y facturación',
                'Operador de envíos y tus tarifas por zona',
                'Dominio, hosting y servicio de correo',
                'Fotos de tus productos',
                'Textos legales revisados para tu negocio',
              ].map((x) => (
                <li key={x}>
                  <ArrowRight size={18} /> {x}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="steps">
          <h2>Cómo trabajamos</h2>
          <ol>
            <li>
              <h3>Conversamos</h3>
              <p>Qué vendés, a quién, y cómo cobrás y enviás hoy.</p>
            </li>
            <li>
              <h3>Ves tu tienda armada</h3>
              <p>
                Una versión con tu marca y tus productos para recorrer antes de decidir los detalles.
              </p>
            </li>
            <li>
              <h3>Publicamos</h3>
              <p>Conectamos pagos y envíos, probamos un pedido completo y te mostramos el panel.</p>
            </li>
          </ol>
        </section>

        <Contact business={name} />
      </main>
      <footer className="studioFoot">
        <div className="wordmark" aria-hidden="true">
          ESTUDIO FORMA
        </div>
        <span>Estudio Forma, demostración</span>
        <a href="/">Tienda de muestra</a>
        <a href="/admin/forma">Panel de muestra</a>
      </footer>
    </div>
  )
}

function Contact({ business }: { business: string }) {
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle')
  const [error, setError] = useState('')
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setState('busy')
    setError('')
    try {
      await request('/api/lead', 'POST', {
        name: form.get('name'),
        contact: form.get('contact'),
        business: form.get('business'),
        message: form.get('message'),
        consent: form.get('consent') === 'on',
      })
      setState('sent')
    } catch (failure) {
      setError((failure as Error).message)
      setState('idle')
    }
  }
  return (
    <section className="contact" id="contacto">
      <div>
        <h2>Contanos qué vendés</h2>
        <p>Dejá un correo o teléfono y te respondemos con una propuesta para tu rubro.</p>
      </div>
      {state === 'sent' ? (
        <p className="sent" role="status">
          <Check /> Recibimos tu consulta.
        </p>
      ) : (
        <form onSubmit={send}>
          <label>
            Tu nombre
            <input name="name" required minLength={2} maxLength={70} autoComplete="name" />
          </label>
          <label>
            Correo o teléfono
            <input name="contact" required minLength={5} maxLength={120} />
          </label>
          <label>
            Tu negocio
            <input
              key={business}
              name="business"
              required
              minLength={2}
              maxLength={80}
              defaultValue={business}
            />
          </label>
          <label>
            Qué necesitás (opcional)
            <textarea name="message" rows={3} maxLength={600} />
          </label>
          <label className="agree">
            <input type="checkbox" name="consent" required />
            Acepto que guarden estos datos para responder mi consulta.
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="pill" disabled={state === 'busy'}>
            {state === 'busy' ? 'Enviando…' : 'Enviar consulta'} <ArrowRight size={18} />
          </button>
        </form>
      )}
    </section>
  )
}
