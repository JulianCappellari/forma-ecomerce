/** Spreadsheet import. Excel in Spanish saves with semicolons; other tools use commas. */
export interface ImportRow {
  name: string
  category: string
  price: number
  stock: number
  material: string
  size: string
  description: string
  photo: string
  image?: string
}

export function parseCsv(text: string): string[][] {
  const body = text.replace(/^﻿/, '')
  const head = body.split('\n', 1)[0]
  const sep = head.split(';').length > head.split(',').length ? ';' : ','
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < body.length; i++) {
    const c = body[i]
    if (quoted) {
      if (c !== '"') cell += c
      else if (body[i + 1] === '"') cell += body[++i]
      else quoted = false
    } else if (c === '"' && !cell) quoted = true
    else if (c === sep) {
      row.push(cell)
      cell = ''
    } else if (c === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else if (c !== '\r') cell += c
  }
  if (cell || row.length) rows.push([...row, cell])
  return rows.filter((r) => r.some((v) => v.trim()))
}

const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

/** Accepts "149000", "$ 149.000" and "149.000,00". Anything else is not a whole amount. */
function whole(value: string) {
  const clean = value.replace(/[$\s]/g, '').replace(/,0{1,2}$/, '')
  return /^(\d+|\d{1,3}(\.\d{3})+)$/.test(clean) ? Number(clean.replaceAll('.', '')) : NaN
}

export const columns = [
  'nombre',
  'categoria',
  'precio',
  'stock',
  'material',
  'medidas',
  'descripcion',
  'foto',
]
export const template =
  '﻿' +
  columns.join(';') +
  '\r\nMesa de apoyo;Muebles;125000;4;Roble macizo;40 × 40 × 50 cm;Mesa baja para el living.;mesa.jpg\r\n'

export function readRows(text: string): ImportRow[] {
  const [head, ...body] = parseCsv(text)
  const names = (head ?? []).map(plain)
  const missing = ['nombre', 'precio'].filter((c) => !names.includes(c))
  if (missing.length) throw new Error('Faltan columnas en la planilla: ' + missing.join(', ') + '.')
  if (!body.length) throw new Error('La planilla no tiene productos.')
  if (body.length > 500) throw new Error('Se pueden cargar hasta 500 productos por vez.')
  return body.map((cells, i) => {
    const get = (c: string) => (names.includes(c) ? (cells[names.indexOf(c)] ?? '').trim() : '')
    const price = whole(get('precio'))
    const stock = get('stock') ? whole(get('stock')) : -1
    const name = get('nombre')
    const fail = (what: string) => new Error(`Fila ${i + 2}: ${what}`)
    if (!name) throw fail('falta el nombre.')
    if (!(price >= 1)) throw fail('el precio tiene que ser un número entero en pesos.')
    if (Number.isNaN(stock)) throw fail('el stock tiene que ser un número entero.')
    return {
      name,
      category: get('categoria'),
      price,
      stock,
      material: get('material'),
      size: get('medidas'),
      description: get('descripcion'),
      photo: get('foto'),
    }
  })
}
