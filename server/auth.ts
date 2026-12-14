import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

export function hashKey(key: string) {
  const salt = randomBytes(16)
  return salt.toString('hex') + ':' + scryptSync(key, salt, 32).toString('hex')
}
export function verifyKey(key: string, stored: string) {
  const [salt, hash] = stored.split(':')
  return timingSafeEqual(scryptSync(key, Buffer.from(salt, 'hex'), 32), Buffer.from(hash, 'hex'))
}

const life = 8 * 60 * 60 * 1000
/** In-memory sessions: a restart signs everybody out, which is acceptable for one process. */
export function sessions() {
  const open = new Map<string, { store: string; who: string; expires: number }>()
  const valid = (token: string | undefined, store: string) => {
    const session = token ? open.get(token) : undefined
    return !!session && session.store === store && session.expires > Date.now()
  }
  return {
    maxAge: life / 1000,
    start(store: string, who = '') {
      for (const [t, s] of open) if (s.expires < Date.now()) open.delete(t)
      const token = randomBytes(32).toString('hex')
      open.set(token, { store, who, expires: Date.now() + life })
      return token
    },
    valid,
    who(token: string | undefined, store: string) {
      return valid(token, store) ? open.get(token!)!.who : null
    },
    end(token: string | undefined) {
      if (token) open.delete(token)
    },
    revoke(store: string, who?: string) {
      for (const [t, s] of open)
        if (s.store === store && (who === undefined || s.who === who)) open.delete(t)
    },
  }
}

/** Fixed window counter. */
export function limiter(max: number, windowMs: number) {
  const hits = new Map<string, { n: number; from: number }>()
  return (key: string) => {
    const now = Date.now()
    let h = hits.get(key)
    if (!h || now - h.from > windowMs) hits.set(key, (h = { n: 0, from: now }))
    return ++h.n <= max
  }
}
