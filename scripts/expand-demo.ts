// Explicit import for the existing, local Forma example only. No merchant data is replaced.
import { DatabaseSync } from 'node:sqlite'
import { transaction, settingsFor } from '../server/data.ts'
import { initial } from '../server/seed.ts'
import { collection } from '../server/collection.ts'
const db = new DatabaseSync('.data/forma.sqlite', { open: true })
try {
  const added = transaction(db, () => {
    const categories = settingsFor(db, 'forma').categories
    const insert = db.prepare(
      "INSERT INTO products(store,id,data,stock) VALUES('forma',?,?,?) ON CONFLICT(store,id) DO NOTHING",
    )
    let n = 0
    for (const row of collection) {
      const { id, version, stock, ...p } = initial.find((item) => item.id === row.id)!
      if (!categories.some((c) => c.name === p.category))
        throw new Error('Falta la categoría ' + p.category)
      n += Number(insert.run(id, JSON.stringify(p), stock).changes)
    }
    return n
  })
  console.log('Productos nuevos en Forma:', added)
} finally {
  db.close()
}
