export interface CategoryDef {
  name: string
  color: string
}
export const defaultCategories: CategoryDef[] = [
  { name: 'Muebles', color: '#4a151b' },
  { name: 'Iluminación', color: '#5f3a06' },
  { name: 'Objetos', color: '#24242d' },
  { name: 'Textiles', color: '#4c2a57' },
  { name: 'Cocina', color: '#1f3a2a' },
  { name: 'Exterior', color: '#39441c' },
  { name: 'Escritorio', color: '#152f4b' },
  { name: 'Decoración', color: '#641c38' },
  { name: 'Plantas', color: '#0e3d35' },
  { name: 'Audio', color: '#232059' },
]
export type Category = string
export interface Seed {
  id: string
  name: string
  category: Category
  material: string
  size: string
  price: number
  description: string
  fresh?: boolean
}
export interface Variant {
  id: string
  label: string
  stock: number
}
export interface Product extends Seed {
  image: string
  stock: number
  active: boolean
  featured: boolean
  version: number
  /** Extra photos shown in the product sheet, after the main one. */
  images?: string[]
  /** Size, colour or measure options, each with its own stock. `stock` is their sum. */
  variants?: Variant[]
  /** Previous price, shown struck through while it is higher than `price`. */
  compareAt?: number
}
export interface Brand {
  name: string
  logo: string
  accent: string
  first: string
  second: string
  label: string
  about: string
  cover: string
  version: number
}
export const defaults: Brand = {
  name: 'Forma',
  logo: '/marca.svg',
  accent: '#4a151b',
  first: 'Habitar con',
  second: 'intención.',
  label: 'Nueva colección',
  about:
    'Elegimos muebles, luces y objetos pensando en los pequeños rituales de una casa. La lámpara que prendés al atardecer, la mesa junto al sillón, el cuenco que siempre está en el centro.',
  cover: '',
  version: 1,
}
export const stages = ['Pendiente', 'En preparación', 'Enviado', 'Entregado', 'Cancelado'] as const
export type Stage = (typeof stages)[number]
export const payMethods = {
  transfer: 'Transferencia bancaria',
  cash: 'Efectivo al retirar',
  mercadopago: 'Mercado Pago',
} as const
export type PayMethod = keyof typeof payMethods
export interface Customer {
  name: string
  email: string
  phone: string
  street: string
  city: string
  zip: string
  notes: string
}
export interface Quote {
  subtotal: number
  shipping: number
  discount: number
  total: number
}
export interface Order extends Quote {
  ref: string
  status: Stage
  created: string
  delivery: Delivery
  items: (Line & { price: number; name: string; option?: string })[]
  tracked: boolean
  coupon?: string
  customer?: Customer
  payment?: { method: PayMethod; paid: boolean }
}
export function nextStages(status: Stage, delivery: Delivery): Stage[] {
  switch (status) {
    case 'Pendiente':
      return ['En preparación', 'Cancelado']
    case 'En preparación':
      return [delivery === 'shipping' ? 'Enviado' : 'Entregado', 'Cancelado']
    case 'Enviado':
      return ['Entregado']
    default:
      return []
  }
}
export interface Zone {
  name: string
  from: number
  to: number
  price: number
}
export interface Coupon {
  code: string
  kind: 'percent' | 'amount'
  value: number
  min: number
  until: string
  active: boolean
}
export interface Settings {
  categories: CategoryDef[]
  contact: { email: string; whatsapp: string; address: string }
  payments: {
    transfer: boolean
    transferDetails: string
    cash: boolean
    mercadopago: boolean
    holdHours: number
  }
  shipping: {
    pickup: boolean
    pickupLabel: string
    delivery: boolean
    price: number
    freeFrom: number
    zones: Zone[]
  }
  legal: { terms: string; privacy: string; returns: string }
  coupons: Coupon[]
  version: number
}
export const defaultSettings: Settings = {
  categories: defaultCategories,
  contact: { email: '', whatsapp: '', address: 'Buenos Aires, con cita previa' },
  payments: {
    transfer: true,
    transferDetails: 'Te enviamos los datos para transferir por correo.',
    cash: true,
    mercadopago: false,
    holdHours: 72,
  },
  shipping: {
    pickup: true,
    pickupLabel: 'Retiro en estudio',
    delivery: true,
    price: 18000,
    freeFrom: 300000,
    zones: [],
  },
  legal: {
    terms:
      'Texto modelo, a completar por el comercio y revisar con asesoramiento legal.\n\nLos precios están en pesos argentinos e incluyen impuestos. El pedido queda confirmado cuando se acredita el pago. La disponibilidad se verifica al confirmar la compra.',
    privacy:
      'Texto modelo, a completar por el comercio y revisar con asesoramiento legal.\n\nUsamos tus datos solo para preparar, entregar y facturar tu pedido y para responder tus consultas. Podés pedir acceso, corrección o eliminación escribiéndonos.',
    returns:
      'Texto modelo, a completar por el comercio y revisar con asesoramiento legal.\n\nPodés cambiar o devolver dentro de los 30 días, con la pieza sin uso y su embalaje. En compras a distancia tenés 10 días corridos para arrepentirte, sin costo, desde el botón de arrepentimiento.',
  },
  coupons: [],
  version: 1,
}
export type PublicSettings = Omit<Settings, 'coupons'>
export interface StoreData {
  slug: string
  brand: Brand
  settings: PublicSettings
  products: Product[]
}
export interface Withdrawal {
  code: string
  order: string
  name: string
  email: string
  message: string
  created: string
  done: boolean
}
export interface Mail {
  id: number
  to: string
  subject: string
  created: string
  sent: boolean
}
export interface AdminData extends Omit<StoreData, 'settings'> {
  settings: Settings
  orders: Order[]
  withdrawals: Withdrawal[]
  mails: Mail[]
  ready: { mail: boolean; mercadopago: boolean }
}
export const products: Product[] = []
export const byId = new Map<string, Product>()
export const brand = { ...defaults }
export const settings: PublicSettings = structuredClone(defaultSettings)
/** The bundled example. Every other store belongs to a client and shows none of the sample content. */
export const demo = { on: true }
export function loadStore(data: StoreData) {
  demo.on = data.slug === 'forma'
  Object.assign(brand, data.brand)
  Object.assign(settings, data.settings)
  products.splice(0, products.length, ...data.products)
  byId.clear()
  for (const p of products) byId.set(p.id, p)
}
export function product(id: string) {
  const item = byId.get(id)
  if (!item) throw new Error('Pieza desconocida')
  return item
}
export interface Line {
  id: string
  qty: number
  variant?: string
}
export type Delivery = 'pickup' | 'shipping'
export const lineKey = (l: { id: string; variant?: string }) => l.id + '|' + (l.variant || '')
export const stockOf = (p: Product | undefined, variant?: string) => {
  if (!p) return 0
  if (!p.variants?.length) return p.stock
  return p.variants.find((v) => v.id === variant)?.stock ?? 0
}
export const maxQty = (id: string, variant?: string) => Math.min(9, stockOf(byId.get(id), variant))

/** Cost of sending to a postal code: the first matching zone, otherwise the general rate. */
export function shippingCost(
  delivery: Delivery,
  subtotal: number,
  zip = '',
  rules: Settings['shipping'] = defaultSettings.shipping,
) {
  if (delivery !== 'shipping' || (rules.freeFrom > 0 && subtotal >= rules.freeFrom)) return 0
  const code = Number(zip)
  const zone = zip ? rules.zones.find((z) => code >= z.from && code <= z.to) : undefined
  return zone ? zone.price : rules.price
}
export function totals(
  lines: Line[],
  delivery: Delivery,
  lookup = product,
  rules?: Settings['shipping'],
  zip = '',
  discount = 0,
): Quote {
  const subtotal = lines.reduce((sum, l) => sum + lookup(l.id).price * l.qty, 0)
  const shipping = shippingCost(delivery, subtotal, zip, rules)
  return { subtotal, shipping, discount, total: subtotal + shipping - discount }
}
export const money = (amount: number) => '$' + amount.toLocaleString('es-AR')
export function validLines(
  value: unknown,
  catalog: ReadonlyMap<string, Product> = byId,
): value is Line[] {
  if (!Array.isArray(value) || value.length > 50) return false
  const seen = new Set<string>()
  for (const line of value) {
    if (!line || !catalog.has(line.id)) return false
    if (!Number.isInteger(line.qty) || line.qty < 1 || line.qty > 9) return false
    if (Object.keys(line).some((k) => !['id', 'qty', 'variant'].includes(k))) return false
    const variants = catalog.get(line.id)!.variants
    const known = variants?.length
      ? variants.some((v) => v.id === line.variant)
      : line.variant === undefined
    if (!known || seen.has(lineKey(line))) return false
    seen.add(lineKey(line))
  }
  return true
}
