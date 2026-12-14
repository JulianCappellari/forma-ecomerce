// Disposable in-memory server for browser tests, with a known key for the panel.
import { DatabaseSync } from 'node:sqlite'
import { createApp } from '../server/app.ts'
import { hashKey } from '../server/auth.ts'
import { migrate, setStoreKey } from '../server/data.ts'

const db = new DatabaseSync(':memory:')
migrate(db)
setStoreKey(db, 'forma', 'Forma', hashKey('solo-para-pruebas'))
setStoreKey(db, 'casa-sur', 'Casa Sur', hashKey('solo-para-pruebas'))
setStoreKey(db, 'vacia', 'Taller Norte', hashKey('solo-para-pruebas'), false)
createApp(db).listen(4289, '127.0.0.1')
