import { useEffect, useRef, useState } from 'react'
import { gsap } from 'gsap'
import { Flip } from 'gsap/Flip'
import { ProductPhoto } from './ProductPhoto.tsx'
import { wall } from './walls.ts'
import { rooms, sceneUrl } from './collections.ts'
import { Heart, ArrowUpRight, ShoppingBag, Plus, Search } from 'lucide-react'
import {
  products,
  product,
  money,
  brand,
  settings,
  byId,
  maxQty,
  stockOf,
  type Product,
} from './catalog.ts'
import type { Shop } from './useShop'
import { Quantity } from './Bag.tsx'

gsap.registerPlugin(Flip)

type Props = { shop: Shop; show: (id: string) => void }
function Save({ p, shop }: { p: Product; shop: Shop }) {
  const saved = shop.favorites.includes(p.id)
  return (
    <button
      className="save icon"
      onClick={() => shop.favorite(p.id)}
      aria-pressed={saved}
      aria-label={'Favorito · ' + p.name}
    >
      <Heart fill={saved ? 'currentColor' : 'none'} size={21} />
    </button>
  )
}

function Price({ p }: { p: Product }) {
  return (
    <>
      {p.compareAt && p.compareAt > p.price ? (
        <>
          <s>
            <span className="sr">Antes </span>
            {money(p.compareAt)}
          </s>{' '}
        </>
      ) : null}
      {money(p.price)}
    </>
  )
}

function Card({ p, shop, show, complete }: { p: Product; complete: boolean } & Props) {
  return (
    <article className="card">
      <button className="piece" onClick={() => show(p.id)}>
        <div className="photo">
          <ProductPhoto
            productId={p.id}
            loading={complete && p.image.startsWith('/media/') ? 'eager' : 'lazy'}
            width="617"
            height="617"
            alt={p.name + ' · ' + p.material}
            src={p.image}
            data-flip-id={p.id}
          />
          {(p.fresh || !p.stock) && <span className="tag">{p.stock ? 'Nuevo' : 'Sin stock'}</span>}
          <span className="quick">
            <Plus size={19} />
          </span>
        </div>
        <div className="name">{p.name}</div>
        <span className="size">{p.size}</span>
        <span className="cost">
          <Price p={p} />
        </span>
      </button>
      <Save p={p} shop={shop} />
    </article>
  )
}
const normal = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
const matches = (p: Product, s: string) =>
  normal([p.name, p.category, p.material].join(' ')).includes(normal(s))

export function Catalog({ shop, show, route }: { route: string } & Props) {
  const [sort, setSort] = useState('')
  const [search, setSearch] = useState('')
  const home = route === 'inicio'
  const banner = rooms.find(
    (room) =>
      room.name === (route === 'tienda' ? 'Deco' : route) &&
      products.some(
        (p) =>
          room.items.includes(p.id) &&
          p.image === '/media/' + p.id + '.webp' &&
          (route === 'tienda' || p.category === route),
      ),
  )
  const featured = products.filter((p) => p.featured)
  const list = home
    ? (featured.length ? featured : products).slice(0, 8)
    : products.filter(
        (p) =>
          (route === 'tienda' || route === p.category || (route === 'Novedades' && p.fresh)) &&
          matches(p, search),
      )
  if (sort) list.sort((a, b) => (a.price - b.price) * (sort === 'asc' ? 1 : -1))
  return (
    <section className={'catalog ' + (home ? 'featured' : '')}>
      {home ? (
        <div className="between title">
          <h2>Piezas destacadas</h2>
          <a className="link" href="#tienda">
            Ver todo <ArrowUpRight size={19} />
          </a>
        </div>
      ) : (
        <div className={'roomHead' + (banner ? ' withScene' : '')}>
          {banner && <img src={sceneUrl(banner)} alt={banner.alt} className="roomArt" />}
          <h1 key={route}>{route === 'tienda' ? 'Tienda' : route}</h1>
          <p className="total" role="status">
            {list.length} {list.length === 1 ? 'pieza' : 'piezas'}
          </p>
        </div>
      )}
      <div className="wrap">
        {!home && (
          <div className="tools">
            <nav
              aria-label="Categorías"
              ref={(bar) => {
                if (!bar) return
                const link = bar.querySelector<HTMLElement>('[aria-current]')
                if (link && bar.scrollWidth > bar.clientWidth) {
                  bar.scrollLeft =
                    link.offsetLeft - bar.offsetLeft - (bar.clientWidth - link.offsetWidth) / 2
                }
              }}
            >
              {[
                'tienda',
                ...settings.categories
                  .map((c) => c.name)
                  .filter((c) => products.some((p) => p.category === c)),
                'Novedades',
              ].map((x) => (
                <a key={x} href={'#' + x} aria-current={route === x ? 'page' : undefined}>
                  {x === 'tienda' ? 'Todo' : x}
                </a>
              ))}
            </nav>
            <label className="field">
              <Search size={18} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Filtrar piezas"
                placeholder="Buscar"
                type="search"
              />
            </label>
            <select aria-label="Ordenar piezas" value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="">Recomendados</option>
              <option value="asc">Menor precio</option>
              <option value="desc">Mayor precio</option>
            </select>
          </div>
        )}
        <div className="grid">
          {list.map((p) => (
            <Card complete={!home} key={p.id} p={p} shop={shop} show={show} />
          ))}
        </div>
        {!list.length && (
          <div className="empty">
            <p>
              {products.length
                ? 'Sin resultados en esta categoría.'
                : 'Todavía no hay productos publicados.'}
            </p>
            <button className="link" onClick={() => setSearch('')}>
              Limpiar búsqueda
            </button>
          </div>
        )}
      </div>
    </section>
  )
}

export function Finder({ shop, show, saved, close }: { saved: boolean; close: () => void } & Props) {
  const [query, setQuery] = useState('')
  const list = saved
    ? shop.favorites.filter((id) => byId.has(id)).map(product)
    : products.filter((p) => matches(p, query))
  return (
    <>
      <h2>{saved ? 'Favoritos' : 'Buscar'}</h2>
      {!saved && (
        <label className="field">
          <Search />
          <input
            data-search=""
            type="search"
            aria-label="Buscar en la tienda"
            placeholder="Nombre, categoría o material"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      )}
      {!list.length && (
        <div className="empty">
          <p>{saved ? 'Todavía no guardaste piezas.' : 'No encontramos piezas con esa búsqueda.'}</p>
          <a className="link" onClick={close} href="#tienda">
            Ver toda la tienda <ArrowUpRight size={18} />
          </a>
        </div>
      )}
      {list.map((p) => (
        <div key={p.id} className="line">
          <button className="result" onClick={() => show(p.id)}>
            <ProductPhoto productId={p.id} alt="" loading="lazy" src={p.image} />
            <div>
              <strong>{p.name}</strong>
              <p>{money(p.price)}</p>
            </div>
          </button>
          <Save p={p} shop={shop} />
        </div>
      ))}
    </>
  )
}

export function Detail({
  shop,
  p,
  added,
  show,
  url,
  from,
}: {
  shop: Shop
  p: Product
  added: () => void
  show: (id: string) => void
  url: string
  from?: { current: Flip.FlipState | null }
}) {
  const [qty, setQty] = useState(1)
  const [picked, setPicked] = useState(() => p.variants?.find((v) => v.stock)?.id ?? p.variants?.[0]?.id)
  const [shown, setShown] = useState(p.image)
  const [copied, setCopied] = useState(false)
  const photo = useRef<HTMLImageElement>(null)
  // The photo travels from its place in the grid. Passive effect: the dialog is already open here.
  useEffect(() => {
    const state = from?.current
    if (!state) return
    from.current = null
    const tween = Flip.from(state, {
      targets: photo.current,
      duration: 0.8,
      ease: 'expo.inOut',
      scale: true,
    })
    return () => void tween.progress(1).kill()
  }, [])
  const current = shop.bag.lines.find((l) => l.id === p.id && l.variant === picked)?.qty || 0
  const stock = stockOf(p, picked)
  const max = maxQty(p.id, picked)
  const room =
    p.image === '/media/' + p.id + '.webp' && !p.images?.length
      ? rooms.find((r) => r.items.includes(p.id))
      : undefined
  const scene = room && sceneUrl(room)
  const photos = [p.image, ...(p.images ?? []), ...(scene ? [scene] : [])]
  const related = products.filter((x) => x.category === p.category && x.id !== p.id).slice(0, 3)
  const { shipping, contact } = settings
  const option = p.variants?.find((v) => v.id === picked)?.label
  const question = `Hola, quiero consultar por ${p.name}${option ? ` (${option})` : ''}: ${url}`
  return (
    <div className="fichaGrid" ref={(el) => el?.style.setProperty('--room', wall(p.category))}>
      <div className="detailPhoto">
        <ProductPhoto
          productId={p.id}
          ref={photo}
          src={shown}
          alt={shown === scene && room ? room.alt : p.name + ' · ' + p.material}
          className={shown === scene ? 'roomPhoto' : undefined}
          data-flip-id={p.id}
        />
        <Save p={p} shop={shop} />
        {photos.length > 1 && (
          <div className="thumbs" role="group" aria-label="Fotos">
            {photos.map((src, i) => (
              <button
                key={src}
                aria-label={src === scene ? 'Ver en ambiente' : 'Foto ' + (i + 1)}
                aria-pressed={src === shown}
                onClick={() => {
                  // Complete the opening flight before replacing the image under the pointer.
                  if (photo.current) Flip.getByTarget(photo.current)?.progress(1)
                  setShown(src)
                }}
              >
                <ProductPhoto productId={p.id} src={src} alt="" width="56" height="56" />
                {src === scene && <span>Ambiente</span>}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="detailInfo">
        <h2>{p.name}</h2>
        <strong className="price">
          <Price p={p} />
        </strong>
        <p>{p.description}</p>
        <dl>
          <div className="between">
            <dt>Material</dt>
            <dd>{p.material}</dd>
          </div>
          <div className="between">
            <dt>Medidas</dt>
            <dd>{p.size}</dd>
          </div>
        </dl>
        {p.variants?.length ? (
          <fieldset className="options">
            <legend>Opciones</legend>
            {p.variants.map((v) => (
              <label key={v.id} className={v.stock ? undefined : 'out'}>
                <input
                  type="radio"
                  name="variant"
                  checked={picked === v.id}
                  onChange={() => {
                    setPicked(v.id)
                    setQty(1)
                  }}
                />
                {v.label}
                {!v.stock && <span className="sr"> (sin stock)</span>}
              </label>
            ))}
          </fieldset>
        ) : null}
        {stock > 0 && stock <= 3 && <p className="low">Quedan {stock}.</p>}
        {!stock ? (
          <button className="primary" disabled>
            Sin stock por ahora
          </button>
        ) : current < max ? (
          <div className="purchase">
            <Quantity value={qty} max={max - current} set={setQty} />
            <button
              className="primary"
              onClick={() => {
                shop.change(p.id, current + qty, picked)
                added()
              }}
            >
              Agregar a la bolsa <ShoppingBag size={19} />
            </button>
          </div>
        ) : (
          <button className="primary" onClick={added}>
            Máximo en bolsa · Ver bolsa
          </button>
        )}
        <div className="shareRow">
          {contact.whatsapp && (
            <a
              className="under"
              href={`https://wa.me/${contact.whatsapp}?text=${encodeURIComponent(question)}`}
              target="_blank"
              rel="noreferrer"
            >
              Consultar por WhatsApp
            </a>
          )}
          <button
            className="under"
            onClick={() => navigator.clipboard?.writeText(url).then(() => setCopied(true))}
          >
            {copied ? 'Enlace copiado' : 'Copiar enlace'}
          </button>
        </div>
        <details>
          <summary>Envíos y cambios</summary>
          <p>
            {shipping.pickup && shipping.pickupLabel + ' sin cargo. '}
            {shipping.delivery &&
              `Envío a domicilio desde ${money(Math.min(shipping.price, ...shipping.zones.map((z) => z.price)))}` +
                (shipping.freeFrom ? `, gratis desde ${money(shipping.freeFrom)}.` : '.')}
          </p>
          <p className="about-text">{settings.legal.returns}</p>
        </details>
        {related.length > 0 && (
          <section className="related" aria-label={'Más piezas de ' + brand.name}>
            <h3>También en {p.category}</h3>
            <div>
              {related.map((x) => (
                <button key={x.id} onClick={() => show(x.id)}>
                  <ProductPhoto
                    productId={x.id}
                    src={x.image}
                    alt=""
                    loading="lazy"
                    width="120"
                    height="120"
                  />
                  <span>{x.name}</span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
