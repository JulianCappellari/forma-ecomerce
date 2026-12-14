import { useState } from 'react'
import { byId, lineKey, maxQty, validLines, type Delivery, type Line } from './catalog.ts'

function load(key: string) {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null')
  } catch {
    return null
  }
}
function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* Private browsing may only allow in-memory state. */
  }
}
function readBag(name: string) {
  const saved = load(name)
  // Keep what can still be bought: a sold out or removed piece must not empty the whole bag.
  const lines: Line[] = (Array.isArray(saved?.lines) ? (saved.lines as Line[]) : [])
    .filter((l) => byId.has(l?.id))
    .map((l) => ({
      id: l.id,
      qty: Math.min(l.qty, maxQty(l.id, l.variant)),
      ...(l.variant ? { variant: l.variant } : {}),
    }))
    .filter((l) => l.qty > 0)
  const key: string =
    typeof saved?.key === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(saved.key)
      ? saved.key
      : crypto.randomUUID()
  if (!validLines(lines)) return { lines: [] as Line[], key, delivery: 'pickup' as Delivery }
  const delivery: Delivery = saved?.delivery === 'shipping' ? 'shipping' : 'pickup'
  return { lines, key, delivery }
}

export function useShop(slug: string) {
  const bagName = slug + '.bag'
  const savedName = slug + '.saved'
  const [bag, setBag] = useState(() => readBag(bagName))
  const [favorites, setFavorites] = useState<string[]>(() => {
    const ids = load(savedName)
    return Array.isArray(ids) ? Array.from(new Set(ids.filter((id) => byId.has(id)))) : []
  })
  function update(lines: Line[], delivery = bag.delivery) {
    if (!validLines(lines)) return
    const next = { lines, delivery, key: crypto.randomUUID() }
    setBag(next)
    save(bagName, next)
  }
  function change(id: string, qty: number, variant?: string) {
    const target = lineKey({ id, variant })
    const lines = bag.lines.filter((l) => lineKey(l) !== target)
    if (qty) lines.push({ id, qty, ...(variant ? { variant } : {}) })
    update(lines.sort((a, b) => lineKey(a).localeCompare(lineKey(b))))
  }
  /** Adds several pieces at once, never beyond what can be bought of each. */
  function add(extra: Line[]) {
    let lines = [...bag.lines]
    for (const item of extra) {
      const target = lineKey(item)
      const had = lines.find((l) => lineKey(l) === target)?.qty ?? 0
      const qty = Math.min(had + item.qty, maxQty(item.id, item.variant))
      lines = lines.filter((l) => lineKey(l) !== target)
      if (qty) lines.push({ id: item.id, qty, ...(item.variant ? { variant: item.variant } : {}) })
    }
    update(lines.sort((a, b) => lineKey(a).localeCompare(lineKey(b))))
  }
  function favorite(id: string) {
    const next = favorites.includes(id) ? favorites.filter((x) => x !== id) : [id, ...favorites]
    setFavorites(next)
    save(savedName, next)
  }
  function refresh() {
    setBag(readBag(bagName))
  }
  return { bag, add, change, update, favorite, favorites, refresh }
}
export type Shop = ReturnType<typeof useShop>
