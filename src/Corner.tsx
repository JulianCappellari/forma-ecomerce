import { useEffect, useRef, useState, type PointerEvent as Press, type KeyboardEvent } from 'react'
import { ShoppingBag, Trash2, ArrowUpRight, Plus } from 'lucide-react'
import { products, byId, money, stockOf, maxQty, settings, type Product } from './catalog.ts'
import { wall } from './walls.ts'
import type { Shop } from './useShop'
import './corner.css'

type Piece = { key: string; id: string; x: number; y: number; z: number }
/** Visible part of a cutout, as fractions of its square file. */
type Box = { x: number; y: number; w: number; h: number }

/** Only the bundled sample photos have a transparent cutout with known proportions. */
const cut = (p: Product) => p.image === '/media/' + p.id + '.webp'
export const canCompose = () => products.filter(cut).length >= 4

/** Longest real measure in centimetres; capacities and paper formats get a typical size. */
export function longest(size: string) {
  if (/\bcm\b/.test(size)) return Math.max(...(size.match(/\d+/g) ?? ['30']).map(Number))
  if (/pocillos/.test(size)) return 24
  if (/\d\s*ml\b/.test(size)) return 14
  if (/\d\s*L\b/.test(size)) return 30
  return 22
}

const boxes = new Map<string, Promise<Box>>()
function measure(id: string) {
  let found = boxes.get(id)
  if (!found) {
    found = new Promise<Box>((resolve, reject) => {
      const img = new Image()
      img.onerror = () => {
        boxes.delete(id)
        reject(new Error(id))
      }
      img.onload = () => {
        const n = 128
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = n
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!
        ctx.drawImage(img, 0, 0, n, n)
        const { data } = ctx.getImageData(0, 0, n, n)
        let left = n,
          top = n,
          right = 0,
          bottom = 0
        for (let i = 0; i < n * n; i++) {
          if (data[i * 4 + 3] < 40) continue
          const x = i % n,
            y = Math.floor(i / n)
          left = Math.min(left, x)
          right = Math.max(right, x + 1)
          top = Math.min(top, y)
          bottom = Math.max(bottom, y + 1)
        }
        resolve({ x: left / n, y: top / n, w: (right - left) / n, h: (bottom - top) / n })
      }
      img.src = '/media/recortes/' + id + '.webp'
    })
    boxes.set(id, found)
  }
  return found
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
const place = (x: number, y: number) => ({ x: clamp(x, 0.04, 0.96), y: clamp(y, 0.14, 0.97) })

function sample(): Piece[] {
  const narrow = matchMedia('(max-width: 700px)').matches
  // The lamp rests on the side table: its height in the scene depends on the stage proportions.
  const table = narrow ? 0.155 : 0.215
  return [
    ['arco', narrow ? 0.73 : 0.66, 0.5],
    ['nube', narrow ? 0.33 : 0.36, 0.87],
    ['monstera', narrow ? 0.85 : 0.86, 0.84],
    ['torno', narrow ? 0.68 : 0.57, 0.89],
    ['ambar', narrow ? 0.68 : 0.57, 0.89 - table],
  ]
    .filter(([id]) => byId.has(id as string) && cut(byId.get(id as string)!))
    .map(([id, x, y], z) => ({ key: id as string, id: id as string, x: x as number, y: y as number, z }))
}

function stored(name: string): { pieces: Piece[]; paint: string } {
  try {
    const value = JSON.parse(localStorage.getItem(name) || 'null')
    if (value && Array.isArray(value.pieces))
      return {
        paint: typeof value.paint === 'string' ? value.paint : '',
        pieces: (value.pieces as Piece[])
          .filter(
            (p) => byId.has(p?.id) && cut(byId.get(p.id)!) && [p.x, p.y, p.z].every(Number.isFinite),
          )
          .slice(0, 12),
      }
  } catch {
    /* A damaged or unavailable store starts from the sample. */
  }
  return { pieces: sample(), paint: '' }
}

function SceneObject({
  piece,
  selected,
  pick,
  move,
  remove,
}: {
  piece: Piece
  selected: boolean
  pick: () => void
  move: (x: number, y: number) => void
  remove: () => void
}) {
  const p = byId.get(piece.id)!
  const [box, setBox] = useState<Box>()
  const grip = useRef<{ dx: number; dy: number } | null>(null)
  useEffect(() => {
    let live = true
    measure(piece.id).then(
      (b) => live && setBox(b),
      () => {},
    )
    return () => void (live = false)
  }, [piece.id])
  if (!box) return null
  const cm = longest(p.size)
  const big = Math.max(box.w, box.h)
  function at(e: Press<HTMLElement>) {
    const r = e.currentTarget.parentElement!.getBoundingClientRect()
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }
  }
  function keys(e: KeyboardEvent) {
    const step = e.shiftKey ? 0.08 : 0.02
    const by: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }
    if (by[e.key]) {
      e.preventDefault()
      move(piece.x + by[e.key][0], piece.y + by[e.key][1])
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      remove()
    }
  }
  return (
    <button
      className={'thing' + (piece.y > 0.7 ? ' onFloor' : '')}
      aria-label={p.name + ', en la escena'}
      aria-pressed={selected}
      ref={(el) => {
        if (!el) return
        el.style.left = piece.x * 100 + '%'
        el.style.top = piece.y * 100 + '%'
        el.style.zIndex = String(piece.z + 1)
        el.style.setProperty('--w', String((cm * box.w) / big))
        el.style.aspectRatio = box.w + ' / ' + box.h
      }}
      onFocus={pick}
      onKeyDown={keys}
      onPointerDown={(e) => {
        const from = at(e)
        grip.current = { dx: piece.x - from.x, dy: piece.y - from.y }
        e.currentTarget.setPointerCapture(e.pointerId)
        pick()
      }}
      onPointerMove={(e) => {
        if (!grip.current) return
        const to = at(e)
        move(to.x + grip.current.dx, to.y + grip.current.dy)
      }}
      onPointerUp={() => (grip.current = null)}
      onPointerCancel={() => (grip.current = null)}
    >
      <img
        src={'/media/recortes/' + p.id + '.webp'}
        alt=""
        draggable={false}
        ref={(el) => {
          if (!el) return
          el.style.width = 100 / box.w + '%'
          el.style.left = (-box.x / box.w) * 100 + '%'
          el.style.top = (-box.y / box.h) * 100 + '%'
        }}
      />
    </button>
  )
}

export function Corner({
  slug,
  shop,
  show,
  page,
}: {
  slug: string
  shop: Shop
  show: (id: string) => void
  page?: boolean
}) {
  const name = slug + '.rincon'
  const [{ pieces, paint }, setScene] = useState(() => stored(name))
  const [selected, setSelected] = useState('')
  const [room, setRoom] = useState('')
  const [notice, setNotice] = useState('')
  useEffect(() => {
    try {
      localStorage.setItem(name, JSON.stringify({ pieces, paint }))
    } catch {
      /* The scene still works without storage. */
    }
  }, [pieces, paint])
  const rooms = settings.categories.filter((c) => products.some((p) => p.category === c.name && cut(p)))
  const current = rooms.some((c) => c.name === room) ? room : (rooms[0]?.name ?? '')
  const color = wall(rooms.some((c) => c.name === paint) ? paint : (rooms[0]?.name ?? ''))
  const chosen = pieces.find((p) => p.key === selected)
  const total = pieces.reduce((sum, p) => sum + byId.get(p.id)!.price, 0)
  const top = () => pieces.reduce((n, p) => Math.max(n, p.z), 0) + 1
  function change(next: (list: Piece[]) => Piece[]) {
    setNotice('')
    setScene((s) => ({ ...s, pieces: next(s.pieces) }))
  }
  function add(p: Product) {
    if (pieces.length >= 12)
      return setNotice('La escena admite hasta 12 piezas. Quitá una para sumar otra.')
    const key = crypto.randomUUID()
    const spot = 0.18 + ((pieces.length * 0.23) % 0.68)
    change((list) => [...list, { key, id: p.id, x: spot, y: 0.9, z: top() }])
    setSelected(key)
  }
  function remove(key: string) {
    change((list) => list.filter((p) => p.key !== key))
    setSelected('')
  }
  function buy() {
    const wanted = new Map<string, number>()
    for (const p of pieces) wanted.set(p.id, (wanted.get(p.id) ?? 0) + 1)
    const extra: { id: string; qty: number; variant?: string }[] = []
    const missing: string[] = []
    const options: string[] = []
    for (const [id, qty] of wanted) {
      const p = byId.get(id)!
      const variant = p.variants?.find((v) => v.stock)
      if (!stockOf(p, variant?.id)) missing.push(p.name)
      else {
        extra.push({ id, qty: Math.min(qty, maxQty(id, variant?.id)), variant: variant?.id })
        if (variant) options.push(`${p.name}: ${variant.label}`)
      }
    }
    shop.add(extra)
    const units = extra.reduce((n, l) => n + l.qty, 0)
    setNotice(
      [
        units === 1 ? '1 pieza está en tu bolsa.' : `${units} piezas están en tu bolsa.`,
        options.length ? `Opción elegida: ${options.join(', ')}.` : '',
        missing.length ? `Sin stock: ${missing.join(', ')}.` : '',
      ]
        .filter(Boolean)
        .join(' '),
    )
  }
  const Title = page ? 'h1' : 'h2'
  return (
    <section className={'corner' + (page ? ' cornerPage' : '')} aria-labelledby="cornerTitle">
      <div className="cornerHead">
        <Title id="cornerTitle">Armá tu rincón</Title>
        <p>Arrastrá las piezas sobre la pared. Están a escala según sus medidas.</p>
      </div>
      <div
        className="set"
        ref={(el) => el?.style.setProperty('--paint', color)}
        onPointerDown={(e) => e.target === e.currentTarget && setSelected('')}
      >
        {pieces.map((piece) => (
          <SceneObject
            key={piece.key}
            piece={piece}
            selected={selected === piece.key}
            pick={() => {
              setSelected(piece.key)
              if (piece.z < top() - 1)
                change((l) => l.map((p) => (p.key === piece.key ? { ...p, z: top() } : p)))
            }}
            move={(x, y) =>
              change((l) => l.map((p) => (p.key === piece.key ? { ...p, ...place(x, y) } : p)))
            }
            remove={() => remove(piece.key)}
          />
        ))}
        {!pieces.length && <p className="setEmpty">La pared está lista. Elegí una pieza de abajo.</p>}
      </div>
      <div className="setBar">
        <div className="paints" role="group" aria-label="Color de pared">
          {rooms.map((c) => (
            <button
              key={c.name}
              aria-label={'Pared ' + c.name}
              aria-pressed={wall(c.name) === color}
              ref={(el) => el?.style.setProperty('background-color', wall(c.name))}
              onClick={() => setScene((s) => ({ ...s, paint: c.name }))}
            />
          ))}
        </div>
        {chosen ? (
          <div className="chosen">
            <strong>{byId.get(chosen.id)!.name}</strong>
            <span>{money(byId.get(chosen.id)!.price)}</span>
            <button className="link" onClick={() => show(chosen.id)}>
              Ver ficha <ArrowUpRight size={17} />
            </button>
            <button className="icon" aria-label="Quitar de la escena" onClick={() => remove(chosen.key)}>
              <Trash2 size={19} />
            </button>
          </div>
        ) : (
          pieces.length > 0 && (
            <button className="link" onClick={() => change(() => [])}>
              Vaciar la escena
            </button>
          )
        )}
        <button className="primary" disabled={!pieces.length} onClick={buy}>
          Sumar el rincón · {money(total)} <ShoppingBag size={19} />
        </button>
      </div>
      <p className="setNotice" role="status">
        {notice}
      </p>
      <div className="tray">
        <div className="trayRooms" role="group" aria-label="Piezas por ambiente">
          {rooms.map((c) => (
            <button key={c.name} aria-pressed={c.name === current} onClick={() => setRoom(c.name)}>
              {c.name}
            </button>
          ))}
        </div>
        <ul>
          {products
            .filter((p) => p.category === current && cut(p))
            .map((p) => (
              <li key={p.id}>
                <button onClick={() => add(p)}>
                  <span className="sr">Sumar a la escena: </span>
                  <img
                    src={'/media/recortes/' + p.id + '.webp'}
                    alt=""
                    loading="lazy"
                    width="120"
                    height="120"
                  />
                  <span>{p.name}</span>
                  <small>
                    {money(p.price)} <Plus size={14} />
                  </small>
                </button>
              </li>
            ))}
        </ul>
      </div>
    </section>
  )
}
