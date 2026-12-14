// Creates a client store or renews its access key: npm run store -- <identificador> "<Nombre>"
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { hashKey } from '../server/auth.ts'
import { migrate, setStoreKey } from '../server/data.ts'

const sample = process.argv.includes('--ejemplo')
const [slug, name = slug] = process.argv.slice(2).filter((a) => a !== '--ejemplo')
if (!slug) {
  console.error('Uso: npm run store -- <identificador> "<Nombre de la tienda>" [--ejemplo]')
  process.exit(1)
}
if (!process.env.DATABASE) mkdirSync('.data', { recursive: true })
const db = new DatabaseSync(process.env.DATABASE ?? '.data/forma.sqlite')
migrate(db)
const site = process.env.PUBLIC_URL ?? 'http://127.0.0.1:4173'
const key = randomBytes(12).toString('base64url')
// New stores start empty; --ejemplo fills them with the sample catalogue.
setStoreKey(db, slug, name, hashKey(key), sample)
console.log(`
Tienda:  ${site}/t/${slug}
Panel:   ${site}/admin/${slug}
Clave:   ${key}

Guardala ahora: no se vuelve a mostrar. Ejecutá de nuevo este comando para reemplazarla.`)
