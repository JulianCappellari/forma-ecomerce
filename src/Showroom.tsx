import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Plus } from 'lucide-react'
import { brand, byId, settings, products, demo } from './catalog.ts'
import { rooms, sceneUrl } from './collections.ts'
import { wall } from './walls.ts'

const scenes = [
  {
    image: 'sala',
    first: 'Habitar con',
    second: 'intención.',
    label: 'Nueva colección',
    group: 'Muebles',
    id: 'nube',
    alt: 'Sillón Nube en bouclé marfil junto a la mesa Torno',
  },
  {
    image: 'luz',
    first: 'Luz en',
    second: 'equilibrio.',
    label: 'Iluminación',
    group: 'Iluminación',
    id: 'ambar',
    alt: 'Lámpara Ámbar encendida sobre un aparador de nogal',
  },
  {
    image: 'objetos',
    first: 'Formas',
    second: 'orgánicas.',
    label: 'Objetos',
    group: 'Objetos',
    id: 'lava',
    alt: 'Jarrón Lava y cuenco Alba sobre una consola de piedra',
  },
]
/** A scene whose room was renamed or removed by the merchant is not offered. */
const available = () => scenes.filter((s) => settings.categories.some((c) => c.name === s.group))
export function Hero({ show }: { show: (id: string) => void }) {
  const [index, setIndex] = useState(0)
  // A client store has one scene, with its own words and photo and nothing from the sample.
  const list = demo.on ? [scenes[0], ...available().filter((s) => s !== scenes[0])] : [scenes[0]]
  const touch = useRef<{ x: number; y: number } | null>(null)
  // The first scene carries the merchant's own words and cover photo.
  const own = index === 0
  const scene = own
    ? { ...scenes[0], first: brand.first, second: brand.second, label: brand.label }
    : list[index]
  const cover = own ? brand.cover : ''
  const photo = cover || (demo.on ? '/media/' + scene.image + '.webp' : '')
  const item = cover || !demo.on ? undefined : byId.get(scene.id)
  const color = own ? '' : wall(scene.group)
  // The header shares the hero's wall, so the colour lives on the root element.
  useLayoutEffect(() => {
    const root = document.documentElement.style
    if (color) root.setProperty('--wall', color)
    else root.removeProperty('--wall')
    return () => void root.removeProperty('--wall')
  }, [color])
  function step(n: number) {
    setIndex((i) => (i + n + list.length) % list.length)
  }
  return (
    <section
      aria-label="Colecciones"
      className={'hero ' + scene.image}
      onTouchStart={(e) => {
        const t = e.touches[0]
        touch.current = { x: t.clientX, y: t.clientY }
      }}
      onTouchEnd={(e) => {
        if (!touch.current) return
        const dx = e.changedTouches[0].clientX - touch.current.x
        if (
          Math.abs(dx) > 60 &&
          Math.abs(dx) > Math.abs(e.changedTouches[0].clientY - touch.current.y) * 1.5
        )
          step(dx < 0 ? 1 : -1)
        touch.current = null
      }}
    >
      <div className="heroHead">
        <h1 key={index}>
          {scene.first} <br />
          {scene.second}
        </h1>
        <div className="heroSide">
          <p aria-live="polite">{scene.label}</p>
          <a className="primary" href={own ? '#tienda' : '#' + scene.group}>
            Explorar colección
          </a>
        </div>
      </div>
      {photo && (
        <div className="stage">
          <picture key={scene.image}>
            {!cover && (
              <source media="(max-width: 700px)" srcSet={'/media/' + scene.image + '-sm.webp'} />
            )}
            <img fetchPriority="high" src={photo} alt={cover ? 'Portada de ' + brand.name : scene.alt} />
          </picture>
          {item && (
            <button className="spot" aria-label={'Ver ' + item.name} onClick={() => show(item.id)}>
              <Plus size={20} />
              <span>{item.name}</span>
            </button>
          )}
          {list.length > 1 && (
            <div className="arrows">
              <button className="circle" aria-label="Colección anterior" onClick={() => step(-1)}>
                <ArrowLeft />
              </button>
              <button className="circle" aria-label="Colección siguiente" onClick={() => step(1)}>
                <ArrowRight />
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

export function Collections() {
  return (
    <section className="wrap collections">
      <h1>Colecciones</h1>
      {settings.categories.map(({ name }) => {
        const group = products.filter((p) => p.category === name)
        if (!group.length) return null
        const room = rooms.find(
          (r) =>
            r.name === name &&
            group.some((p) => r.items.includes(p.id) && p.image === '/media/' + p.id + '.webp'),
        )
        return (
          <a key={name} href={'#' + name} ref={(el) => el?.style.setProperty('--room', wall(name))}>
            <h2>{name}</h2>
            <img
              loading="lazy"
              alt={room?.alt ?? group[0].name}
              src={room ? sceneUrl(room) : group[0].image}
            />
          </a>
        )
      })}
    </section>
  )
}
