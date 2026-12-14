// Lists the enquiries received on /estudio: npm run leads
import { DatabaseSync } from 'node:sqlite'
import { migrate } from '../server/data.ts'

const db = new DatabaseSync(process.env.DATABASE ?? '.data/forma.sqlite')
migrate(db)
const rows = db.prepare('SELECT data,created_at FROM leads ORDER BY id DESC').all()
if (!rows.length) console.log('Todavía no hay consultas.')
for (const row of rows) console.log(row.created_at, JSON.parse(String(row.data)))
