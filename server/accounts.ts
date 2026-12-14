import type { DatabaseSync } from 'node:sqlite'
import { createHash, randomBytes } from 'node:crypto'
import { hashKey, verifyKey } from './auth.ts'
import { check, textField } from './data.ts'

const digest = (token: string) => createHash('sha256').update(token).digest('hex')
export const email = (v: unknown) => {
  textField(v, 5, 120)
  const value = v.trim().toLowerCase()
  check(/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(value), 'Revisá el correo electrónico.')
  return value
}
export function password(v: unknown) {
  check(
    typeof v === 'string' && v.length >= 10 && v.length <= 100,
    'La contraseña necesita entre 10 y 100 caracteres.',
  )
  return v
}
// A fixed hash keeps unknown accounts as slow to reject as wrong passwords.
const decoy = hashKey('sin-cuenta')

export function register(db: DatabaseSync, slug: string, v: Record<string, unknown>) {
  textField(v.name, 2, 70)
  const address = email(v.email)
  const secret = hashKey(password(v.password))
  const done = db
    .prepare('INSERT OR IGNORE INTO customers(store,email,name,secret) VALUES(?,?,?,?)')
    .run(slug, address, v.name.trim(), secret)
  check(done.changes, 'No pudimos crear la cuenta. Probá ingresar o recuperar tu contraseña.', 409)
  return address
}
export function signIn(db: DatabaseSync, slug: string, v: Record<string, unknown>) {
  const address = email(v.email)
  const row = db.prepare('SELECT secret FROM customers WHERE store=? AND email=?').get(slug, address)
  const given = typeof v.password === 'string' && v.password.length <= 100 ? v.password : ''
  const ok = verifyKey(given, row ? String(row.secret) : decoy)
  check(row && ok, 'Correo o contraseña incorrectos.', 401)
  return address
}

/** Single-use link for half an hour; only its hash is stored. */
export function issueToken(db: DatabaseSync, slug: string, subject: string) {
  const token = randomBytes(24).toString('base64url')
  db.prepare('DELETE FROM tokens WHERE expires<? OR (store=? AND subject=?)').run(
    Date.now(),
    slug,
    subject,
  )
  db.prepare('INSERT INTO tokens(hash,store,subject,expires) VALUES(?,?,?,?)').run(
    digest(token),
    slug,
    subject,
    Date.now() + 30 * 60_000,
  )
  return token
}
/** Subject is `admin` for the merchant, otherwise the shopper's email. */
export function reset(db: DatabaseSync, slug: string, v: Record<string, unknown>) {
  check(typeof v.token === 'string' && v.token.length <= 100)
  const next = password(v.password)
  const row = db
    .prepare('SELECT subject FROM tokens WHERE hash=? AND store=? AND expires>?')
    .get(digest(v.token), slug, Date.now())
  check(row, 'El enlace venció o ya se usó. Pedí uno nuevo.', 410)
  const subject = String(row.subject)
  db.prepare('DELETE FROM tokens WHERE hash=?').run(digest(v.token))
  if (subject === 'admin') db.prepare('UPDATE stores SET secret=? WHERE slug=?').run(hashKey(next), slug)
  else
    db.prepare('UPDATE customers SET secret=? WHERE store=? AND email=?').run(
      hashKey(next),
      slug,
      subject,
    )
  return subject
}
