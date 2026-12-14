import { lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import './gallery.css'
import './mobile.css'

// Each surface is its own chunk: shoppers never download the panel or the sales page.
const Store = lazy(() => import('./Store.tsx'))
const Admin = lazy(() => import('./Admin.tsx'))
const Studio = lazy(() => import('./Studio.tsx'))

const [, area, slug] = location.pathname.split('/')

createRoot(document.getElementById('root')!).render(
  <Suspense fallback={<p className="loading">Cargando…</p>}>
    {area === 'estudio' ? (
      <Studio />
    ) : area === 'admin' ? (
      <Admin slug={slug || 'forma'} />
    ) : (
      <Store slug={area === 't' && slug ? slug : 'forma'} />
    )}
  </Suspense>,
)
