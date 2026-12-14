// Consistent copy of the database while the store keeps running: npm run backup
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const source = process.env.DATABASE ?? '.data/forma.sqlite'
if (!existsSync(source)) {
  console.error('No existe la base ' + source)
  process.exit(1)
}
const folder = process.env.BACKUPS ?? '.data/backups'
mkdirSync(folder, { recursive: true })
const target = join(folder, 'forma-' + new Date().toISOString().replace(/[:.]/g, '-') + '.sqlite')
const db = new DatabaseSync(source)
db.prepare('VACUUM INTO ?').run(target)
db.close()
console.log('Copia guardada en ' + target)
