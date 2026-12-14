import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { money, payMethods, settings, type Order } from './catalog.ts'
import { request } from './api.ts'

/** A small form that posts JSON and reports what happened in place. */
function Form({
  action,
  done,
  button,
  children,
}: {
  action: (data: Record<string, string>) => Promise<unknown>
  done?: string
  button: string
  children: ReactNode
}) {
  const [state, setState] = useState({ busy: false, error: '', ok: false })
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    setState({ busy: true, error: '', ok: false })
    try {
      await action(data)
      setState({ busy: false, error: '', ok: true })
    } catch (failure) {
      setState({ busy: false, error: (failure as Error).message, ok: false })
    }
  }
  return (
    <form className="stack" onSubmit={submit}>
      {children}
      {state.error && <p role="alert">{state.error}</p>}
      {state.ok && done && <p role="status">{done}</p>}
      <button className="primary" disabled={state.busy}>
        {button}
      </button>
    </form>
  )
}
const Field = ({
  label,
  name,
  type = 'text',
  ...rest
}: {
  label: string
  name: string
  type?: string
  required?: boolean
  minLength?: number
  maxLength?: number
  autoComplete?: string
}) => (
  <label>
    {label}
    <input name={name} type={type} {...rest} />
  </label>
)

type Summary = Pick<Order, 'ref' | 'status' | 'created' | 'items' | 'total' | 'payment'>
function OrderCard({ order }: { order: Summary }) {
  return (
    <article className="orderCard">
      <h3>
        {order.ref.slice(0, 8).toUpperCase()} · {order.status}
      </h3>
      <p>
        {new Date(order.created).toLocaleDateString('es-AR', { dateStyle: 'long' })}
        <br />
        {order.items.map((i) => `${i.qty} × ${i.name}${i.option ? ` (${i.option})` : ''}`).join(', ')}
        <br />
        {money(order.total)}
        {order.payment &&
          ` · ${payMethods[order.payment.method]}: ${order.payment.paid ? 'pagado' : 'pendiente'}`}
      </p>
    </article>
  )
}

export function Track({ slug }: { slug: string }) {
  const [order, setOrder] = useState<Summary>()
  return (
    <>
      <h2>Seguí tu pedido</h2>
      <Form
        button="Ver estado"
        action={async (data) => {
          setOrder(undefined)
          setOrder(await request<Summary>(`/api/store/${slug}/track`, 'POST', data))
        }}
      >
        <Field label="Código del pedido" name="code" required minLength={8} maxLength={8} />
        <Field label="Correo con el que compraste" name="email" type="email" required />
      </Form>
      {order && <OrderCard order={order} />}
    </>
  )
}

interface Session {
  account: { email: string; name: string } | null
  orders?: Order[]
}
export function Account({ slug }: { slug: string }) {
  const base = `/api/store/${slug}/account`
  const [session, setSession] = useState<Session>()
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login')
  const load = () => request<Session>(base).then(setSession, () => setSession({ account: null }))
  useEffect(() => void load(), [])
  if (!session) return <p>Cargando…</p>
  if (session.account)
    return (
      <>
        <h2>Hola, {session.account.name}</h2>
        {!session.orders?.length && <p>Los pedidos que hagas con la sesión abierta aparecen acá.</p>}
        {session.orders?.map((o) => (
          <OrderCard key={o.ref} order={o} />
        ))}
        <button className="under" onClick={() => request(base + '/logout', 'POST').then(load)}>
          Cerrar sesión
        </button>
      </>
    )
  return (
    <>
      <h2>
        {mode === 'login' ? 'Ingresar' : mode === 'register' ? 'Crear cuenta' : 'Recuperar acceso'}
      </h2>
      <Form
        key={mode}
        button={mode === 'login' ? 'Ingresar' : mode === 'register' ? 'Crear cuenta' : 'Enviar enlace'}
        done={
          mode === 'forgot'
            ? 'Si ese correo tiene una cuenta, te enviamos un enlace que dura 30 minutos.'
            : undefined
        }
        action={async (data) => {
          await request(`${base}/${mode}`, 'POST', data)
          if (mode !== 'forgot') await load()
        }}
      >
        {mode === 'register' && (
          <Field label="Nombre" name="name" required minLength={2} maxLength={70} />
        )}
        <Field label="Correo electrónico" name="email" type="email" required autoComplete="email" />
        {mode !== 'forgot' && (
          <Field
            label="Contraseña"
            name="password"
            type="password"
            required
            minLength={10}
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
          />
        )}
      </Form>
      {mode !== 'register' && (
        <button className="under" onClick={() => setMode('register')}>
          Crear una cuenta
        </button>
      )}
      {mode !== 'login' && (
        <button className="under" onClick={() => setMode('login')}>
          Ya tengo cuenta
        </button>
      )}
      {mode === 'login' && (
        <button className="under" onClick={() => setMode('forgot')}>
          Olvidé mi contraseña
        </button>
      )}
    </>
  )
}

export function Reset({ slug, token }: { slug: string; token: string }) {
  return (
    <>
      <h2>Nueva contraseña</h2>
      <Form
        button="Guardar"
        done="Listo. Ya podés ingresar con la contraseña nueva."
        action={(data) => request(`/api/store/${slug}/reset`, 'POST', { ...data, token })}
      >
        <Field
          label="Contraseña nueva (10 caracteres o más)"
          name="password"
          type="password"
          required
          minLength={10}
          autoComplete="new-password"
        />
      </Form>
    </>
  )
}

export function Withdraw({ slug }: { slug: string }) {
  const [code, setCode] = useState('')
  return (
    <>
      <h2>Botón de arrepentimiento</h2>
      <p>
        Podés arrepentirte de una compra dentro de los 10 días corridos, sin costo y sin tener una
        cuenta.
      </p>
      {code ? (
        <p role="status">
          Recibimos tu solicitud. Tu código de gestión es <strong>{code}</strong>.
        </p>
      ) : (
        <Form
          button="Enviar solicitud"
          action={async (data) => {
            const done = await request<{ code: string }>(`/api/store/${slug}/withdraw`, 'POST', data)
            setCode(done.code)
          }}
        >
          <Field label="Nombre" name="name" required minLength={2} maxLength={70} />
          <Field label="Correo electrónico" name="email" type="email" required />
          <Field label="Código del pedido" name="order" required minLength={4} maxLength={40} />
          <label>
            Comentario (opcional)
            <textarea name="message" rows={3} maxLength={600} />
          </label>
        </Form>
      )}
    </>
  )
}

export function Legal({ title, text }: { title: string; text: keyof typeof settings.legal }) {
  return (
    <>
      <h2>{title}</h2>
      <p className="about-text">{settings.legal[text]}</p>
    </>
  )
}
