import { useState } from 'react'
import { Download, FileUp } from 'lucide-react'
import { money, type AdminData } from './catalog.ts'
import { readRows, template, type ImportRow } from './csv.ts'
import { shrink } from './photo.ts'
import { request } from './api.ts'

const key = (s: string) => s.trim().toLowerCase()

function download() {
  const url = URL.createObjectURL(new Blob([template], { type: 'text/csv' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'productos.csv'
  link.click()
  URL.revokeObjectURL(url)
}

/** Excel often saves in the Windows encoding instead of UTF-8. */
async function readText(file: File) {
  const bytes = await file.arrayBuffer()
  const text = new TextDecoder('utf-8').decode(bytes)
  return text.includes('�') ? new TextDecoder('windows-1252').decode(bytes) : text
}

export function Import({
  data,
  base,
  busy,
  save,
}: {
  data: AdminData
  base: string
  busy: boolean
  save: (rows: ImportRow[], done: string) => Promise<boolean>
}) {
  const [rows, setRows] = useState<ImportRow[]>()
  const [photos, setPhotos] = useState<File[]>([])
  const [state, setState] = useState('')
  const [working, setWorking] = useState(false)
  const known = new Set(data.products.map((p) => key(p.name)))
  const files = new Map(photos.map((f) => [key(f.name), f]))
  const fresh = rows?.filter((r) => !known.has(key(r.name))).length ?? 0
  const missing = rows?.filter((r) => r.photo && !files.has(key(r.photo))).length ?? 0

  async function choose(file?: File) {
    setRows(undefined)
    setState('')
    if (!file) return
    try {
      setRows(readRows(await readText(file)))
    } catch (e) {
      setState((e as Error).message)
    }
  }
  async function apply() {
    if (!rows) return
    setWorking(true)
    try {
      const uploaded = new Map<string, string>()
      const ready: ImportRow[] = []
      for (const row of rows) {
        const file = files.get(key(row.photo))
        if (file && !uploaded.has(key(row.photo))) {
          setState(`Subiendo ${file.name}…`)
          const sent = await request<{ image: string }>(
            base + '/admin/photo',
            'POST',
            await shrink(file),
          )
          uploaded.set(key(row.photo), sent.image)
        }
        ready.push({ ...row, image: uploaded.get(key(row.photo)) })
      }
      setState('')
      if (await save(ready, `Carga lista: ${fresh} nuevos, ${rows.length - fresh} actualizados.`))
        setRows(undefined)
    } catch (e) {
      setState((e as Error).message)
    } finally {
      setWorking(false)
    }
  }
  return (
    <div className="editor importer">
      <p className="hint">
        Una fila por producto, con las columnas nombre, categoria, precio, stock, material, medidas,
        descripcion y foto. Si el nombre ya existe, se actualizan los datos completados en la planilla.
        Un producto nuevo sin foto queda oculto hasta que le subas una.
      </p>
      <button type="button" className="link" onClick={download}>
        <Download size={17} /> Descargar planilla de ejemplo
      </button>
      <label>
        Planilla CSV
        <input type="file" accept=".csv,text/csv" onChange={(e) => choose(e.target.files?.[0])} />
      </label>
      <label>
        Fotos, con el mismo nombre que figura en la columna foto (opcional)
        <input
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => setPhotos(Array.from(e.target.files ?? []))}
        />
      </label>
      {rows && (
        <>
          <p>
            <strong>
              {fresh} nuevos y {rows.length - fresh} a actualizar.
            </strong>
            {missing > 0 && ` ${missing} filas nombran una foto que no elegiste.`}
          </p>
          <ul>
            {rows.slice(0, 5).map((r, i) => (
              <li key={i}>
                {r.name} · {money(r.price)}
              </li>
            ))}
            {rows.length > 5 && <li>y {rows.length - 5} más</li>}
          </ul>
        </>
      )}
      <p role="status">{state}</p>
      <button type="button" className="primary" disabled={!rows || busy || working} onClick={apply}>
        <FileUp size={18} /> Cargar productos
      </button>
    </div>
  )
}
