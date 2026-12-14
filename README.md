# Forma · Tiendas online con presencia

Demostración para mostrar y vender un servicio de ecommerce: una tienda de 72 productos en 10 categorías, un panel privado por cliente y una página comercial. Marca, precios y condiciones son ficticios. Funciona en un equipo local.

## Abrirlo

Node 24.14 o superior. En una copia nueva: `npm ci --ignore-scripts`. Después `npm run dev` y abrí:

| Dirección | Qué es |
| --- | --- |
| http://127.0.0.1:4173/estudio | Página comercial para captar clientes |
| http://127.0.0.1:4173 | Tienda de muestra |
| http://127.0.0.1:4173/admin/forma | Panel de la tienda de muestra |

## Qué hace

- **Tienda:** categorías, variantes con stock, varias fotos, ofertas, cupones, favoritos, enlaces por producto, envío por código postal, datos del comprador, cuentas, seguimiento, botón de arrepentimiento, páginas legales y WhatsApp.
- **Panel:** ventas de los últimos 7, 30 o 90 días, alertas de reposición, edición rápida de precios y stock, categorías, pedidos y pagos, exportación CSV, cupones, solicitudes, correos, identidad, contacto, medios de pago, envíos, textos legales y cambio o recuperación de clave.
- **Para conectar con tus cuentas:** Mercado Pago, envío de correos y publicación. Ver [cómo publicar](docs/DEPLOY.md). Sin eso, los correos quedan listados en el panel y no salen.

Si ya había un servidor corriendo, detenelo antes (Ctrl+C) para tomar los cambios.

## Claves y clientes nuevos

En el equipo local, entrá en [Administración](http://127.0.0.1:4173/admin/forma) y elegí una clave de al menos 10 caracteres. Esta opción aparece una sola vez en la tienda Forma con la configuración local por defecto. Si ya configuraste una clave, usala para iniciar sesión.

Para crear otra tienda, elegí un identificador nuevo y ejecutá el siguiente comando.

```powershell
npm run store -- casa-sur "Casa Sur"
```

La clave generada por el comando se muestra una sola vez. Cada tienda queda en `/t/casa-sur` con su panel en `/admin/casa-sur`, con el catálogo de muestra como punto de partida. Repetir el comando renueva la clave.

En bases anteriores con 48 productos, `npm run backup` y luego `node scripts/expand-demo.ts` agregan las 24 novedades solo en Forma sobre la base local predeterminada. Respeta los identificadores existentes. [Imágenes y prompts](docs/IMAGES-PANEL.md).

Las consultas del formulario de `/estudio` se leen con `npm run leads`.

## Recorrido para mostrar a un cliente

1. En `/estudio`, escribí el nombre de su negocio donde dice «tu marca». Elegí color y rubro, usá las flechas para recorrer las piezas y abrí una foto para ver su ficha. En «Cómo funciona» podés alternar las capturas de tienda, panel e identidad.
2. Abrí la [tienda](http://127.0.0.1:4173/#tienda) y filtrá las 72 piezas. Cuando veas la miniatura «Ambiente», alterná entre la foto del producto y la escena ilustrativa. Probá un pedido con datos ficticios.
3. En el panel, mostrá el pedido con los datos del comprador, registrá el pago, avanzá su estado y cambiá un precio o el stock.
4. En «Identidad», cambiá nombre y color, publicá y recargá la tienda.

## Antes de vender de verdad

Faltan las cuentas reales (Mercado Pago, correo, dominio y hosting), facturación electrónica y textos legales revisados: seguí [docs/DEPLOY.md](docs/DEPLOY.md). Sin `PUBLIC_URL` el servidor solo acepta conexiones locales. El nombre «Estudio Forma» es provisorio; cambialo en `src/Studio.tsx`.

## Verificar

- `npm test`: API, permisos, aislamiento entre tiendas y stock.
- `npm run build` y `npm run test:e2e`: recorridos en Google Chrome (puerto 4289 libre).
- `npm run shots`: regenera las capturas que muestra `/estudio`.

[Producto](docs/PRODUCT.md) · [Arquitectura](docs/ARCHITECTURE.md) · [Diseño](docs/DESIGN.md) · [Imágenes](docs/IMAGES.md) · [Verificación](docs/visual-review/review.md)

## Recortes para animación

Los productos de muestra tienen variantes WebP transparentes en `public/media/recortes`. Las fotos originales quedan disponibles si falla un recorte. Las escenas de colección y las fotos subidas por comercios se conservan. Ver [exportación y prompt de edición](docs/RECORTES.md).

- **Armá tu rincón** (`#Rincón` y portada): composición de piezas sin fondo sobre una pared, a escala según sus medidas, con compra del conjunto.

## Entregar una tienda a un cliente

```powershell
npm run store -- mi-cliente "Nombre del comercio"
```

- La tienda nace vacía, con textos neutros y sin fotos ni enlaces de la muestra. Con `--ejemplo` se carga el catálogo de muestra.
- **Carga masiva:** Panel → Productos → Cargar planilla (CSV, con fotos opcionales por nombre de archivo). Actualiza por nombre.
- **Borrado:** dentro de cada producto. Los pedidos anteriores conservan el nombre.
- **Pedidos sin pagar:** por transferencia o Mercado Pago vencen a las 72 horas y devuelven el stock. Se cambia en Ajustes (0 lo desactiva). Los pedidos anteriores a este cambio no vencen.
- **Fotos:** el navegador las reduce a 1600 px y WebP antes de subirlas.
