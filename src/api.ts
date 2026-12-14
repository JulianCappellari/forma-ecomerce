export async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const binary = body instanceof Blob
  const response = await fetch(path, {
    method,
    headers: body && !binary ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? (binary ? body : JSON.stringify(body)) : undefined,
    signal: AbortSignal.timeout(15000),
  }).catch(() => {
    throw new ApiError(0, 'No pudimos conectar. Revisá tu conexión y volvé a intentar.')
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok)
    throw new ApiError(response.status, data.error || 'Algo salió mal. Volvé a intentar.')
  return data as T
}
export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}
