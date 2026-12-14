import type { DatabaseSync } from 'node:sqlite'

export type Sender = (to: string, subject: string, text: string) => Promise<void>

/** Messages are stored first, so nothing is lost while no provider is configured. */
export function queue(db: DatabaseSync, store: string, to: string, subject: string, text: string) {
  if (to)
    db.prepare('INSERT INTO outbox(store,recipient,subject,body) VALUES(?,?,?,?)').run(
      store,
      to,
      subject,
      text,
    )
}

/** Resend's HTTP API, enabled only when both variables exist. */
export function senderFromEnv(env = process.env): Sender | undefined {
  const { RESEND_API_KEY: key, MAIL_FROM: from } = env
  if (!key || !from) return
  return async (to, subject, text) => {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to, subject, text }),
      signal: AbortSignal.timeout(10000),
    })
    if (!res.ok) throw new Error('Correo rechazado: ' + res.status)
  }
}

const sending = new Set<string>()
export async function flush(db: DatabaseSync, send?: Sender) {
  if (!send || !db.isOpen) return
  const rows = db.prepare('SELECT * FROM outbox WHERE sent=0 AND tries<5 ORDER BY id LIMIT 20').all()
  for (const row of rows) {
    const id = String(row.id)
    if (sending.has(id)) continue
    sending.add(id)
    try {
      await send(String(row.recipient), String(row.subject), String(row.body))
      // Bodies can carry one-time links, so they are erased once delivered.
      db.prepare("UPDATE outbox SET sent=1,body='' WHERE id=?").run(Number(id))
    } catch (e) {
      console.error((e as Error).message)
      db.prepare('UPDATE outbox SET tries=tries+1 WHERE id=?').run(Number(id))
    } finally {
      sending.delete(id)
    }
  }
}
