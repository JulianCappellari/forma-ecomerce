import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { createApp } from './app.ts'

const testing = process.argv.includes('--test-db')
const file = process.env.DATABASE ?? '.data/forma.sqlite'
if (!testing) mkdirSync(dirname(file), { recursive: true })
const db = new DatabaseSync(testing ? ':memory:' : file)
const port = Number(process.env.PORT ?? (testing ? 4289 : 4173))
const host = process.env.HOST ?? '127.0.0.1'
createApp(db, {
  publicUrl: process.env.PUBLIC_URL,
  localSetup: host === '127.0.0.1' && !testing && !process.env.PUBLIC_URL && !process.env.DATABASE,
}).listen(port, host, () =>
  console.log('Forma · ' + (process.env.PUBLIC_URL ?? 'http://127.0.0.1:' + port)),
)
